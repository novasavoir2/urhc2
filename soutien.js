/* Comptes et soutien : qui est connecté, quel est son rang, ce que ce rang ouvre.
   fidèle     : tout regarder, revoir sans connexion ce qu'il a déjà vu
   soutien    : télécharger dans la plateforme (montant libre)
   partenaire : exporter vers son appareil (montant fixé dans l'administration) */
import { doc, getDoc, addDoc, collection } from './firebase.js';
import { app, db, ADMINS, lire, ecrire, feuille, icone, fcfa, dire, courriel, whatsapp, SITE, $, esc } from './base.js';
import { CFG, lien, reglages } from './donnees.js';

/* Les rangs ouverts par l'administration : un numéro de compte et son rang, rien d'autre. */
const RANGS = () => doc(db, 'settings', 'soutiens');
let A = null, pret;
export let MOI = lire('moi', null);
const suivis = new Set();
export const suivre = f => { suivis.add(f); return () => suivis.delete(f); };

/* Le module de connexion ne se charge que pour ceux qui ont un compte ou qui en ouvrent un. */
export function compte() {
  return pret ??= import('./firebase-compte.js').then(m => new Promise(ok => {
    A = m.initializeAuth(app, { persistence: [m.indexedDBLocalPersistence, m.browserLocalPersistence] });
    const api = {
      entrer: (e, p) => m.signInWithEmailAndPassword(A, e, p),
      inscrire: (e, p) => m.createUserWithEmailAndPassword(A, e, p),
      oublier: e => m.sendPasswordResetEmail(A, e),
      sortir: () => m.signOut(A)
    };
    m.onAuthStateChanged(A, async u => {
      if (!u) MOI = null;
      else {
        MOI = { uid: u.uid, email: u.email, admin: ADMINS.includes(u.uid), soutien: MOI?.uid === u.uid ? MOI.soutien : null };
        await getDoc(RANGS()).then(s => MOI.soutien = s.data()?.[u.uid] || null).catch(() => {});
      }
      ecrire('moi', MOI);
      suivis.forEach(f => f(MOI));
      ok(api);
    });
  })).catch(e => { pret = null; throw e; });
}
export const actualiser = async () => {
  if (!MOI) return;
  await compte();
  const s = await getDoc(RANGS()).catch(() => null);
  if (s) { MOI.soutien = s.data()?.[MOI.uid] || null; ecrire('moi', MOI); suivis.forEach(f => f(MOI)); }
};

export function rang(s = MOI?.soutien, admin = MOI?.admin) {
  if (admin) return 'partenaire';
  return ['soutien', 'partenaire'].includes(s?.r) ? s.r : 'fidele';
}
export const peut = quoi => quoi === 'exporter' ? rang() === 'partenaire' : rang() !== 'fidele';
export const NOMS = { fidele: 'Fidèle', soutien: 'Soutien de l’œuvre', partenaire: 'Partenaire' };

export const RAISON = 'Garder les vidéos en ligne demande un grand espace payant, et chaque téléchargement se paie aussi. Regarder restera toujours gratuit. Ceux qui soutiennent l’œuvre paient cet espace pour tous, et reçoivent en retour le téléchargement.';

/* Invitation à soutenir, selon ce que la personne voulait faire. */
export function inviter(quoi) {
  const export_ = quoi === 'exporter', seuil = +CFG.seuil;
  const d = feuille(`<div class="tete-f">${icone(export_ ? 'etoile' : 'hors')}<h2>${export_ ? 'L’export est réservé aux partenaires' : 'Téléchargez en soutenant l’œuvre'}</h2></div>
<p>${export_ ? `Exporter place le fichier dans votre téléphone, en dehors de la plateforme. ${seuil ? `Vous devenez partenaire à partir de <b>${fcfa(seuil)}</b> de soutien au total.` : 'Le montant pour devenir partenaire sera annoncé bientôt. Écrivez-nous si vous voulez l’être dès maintenant.'}` : esc(CFG.raison || RAISON)}</p>
${export_ ? '' : '<p>Le montant est libre. Dès que votre soutien est confirmé, le téléchargement s’ouvre sur votre compte.</p>'}
<div class="bar"><a class="btn" href="soutenir.html" data-fermer>Soutenir l’œuvre</a>${MOI ? '<button class="creux" data-verif>J’ai déjà soutenu</button>' : '<a class="btn creux" href="compte.html" data-fermer>J’ai déjà un compte</a>'}</div>`);
  const b = $('[data-verif]', d);
  if (b) b.onclick = async () => { b.disabled = true; await reglages(true); await actualiser(); d.close(); dire(peut(quoi) ? 'C’est ouvert. Relancez votre demande.' : 'Votre soutien n’est pas encore confirmé. Nous vérifions chaque envoi à la main.'); };
}

/* Fichier pas encore en ligne : on prend la demande, les plus demandées passent en premier. */
export function pasEncore(v, quoi) {
  const deja = lire('dem', []).includes(v.id);
  const d = feuille(`<div class="tete-f">${icone(quoi === 'audio' ? 'casque' : 'hors')}<h2>${quoi === 'audio' ? 'L’audio arrive bientôt' : 'Téléchargement bientôt prêt'}</h2></div>
<p>« ${esc(v.t)} » n’est pas encore dans notre espace. Demandez-la : les vidéos les plus demandées passent en premier.</p>
<div class="bar"><button data-dem ${deja ? 'disabled' : ''}>${deja ? 'Déjà demandée' : 'Demander cette vidéo'}</button><a class="btn wa" target="_blank" rel="noopener" href="${esc(whatsapp('Bonjour, je voudrais recevoir la vidéo : ' + v.t + ' ' + SITE + lien(v)))}">Commander sur WhatsApp</a></div>
<p class="doux">Pour héberger beaucoup de vidéos, il nous faut un grand espace en ligne, et votre soutien nous aide à le payer.</p><div class="bar"><a class="btn creux" href="soutenir.html" data-fermer>Soutenir</a><a class="btn creux" href="medias.html?f=dispo" data-fermer>Voir celles qui sont prêtes</a></div>`);
  $('[data-dem]', d).onclick = async e => {
    e.target.disabled = true;
    try {
      await addDoc(collection(db, 'messages'), { nom: 'Demande', message: 'Vidéo demandée : ' + v.t, video: v.id, approved: false, date: Date.now() });
      ecrire('dem', [...lire('dem', []), v.id]);
      d.close(); dire('Demande enregistrée. Merci.');
    } catch { e.target.disabled = false; dire('Demande impossible sans connexion.'); }
  };
}

/* Annonce d'un soutien : elle part avec les messages, rattachée au compte s'il y en a un.
   L'administrateur confirme, puis le rang du compte s'ouvre. */
export const rattacher = d => ({ ...d, type: 'soutien', ...(MOI ? { uid: MOI.uid, email: MOI.email } : {}) });
export const noterEnvoi = d => MOI && ecrire('envois', [{ uid: MOI.uid, montant: d.montant || '', choix: d.choix, date: Date.now() }, ...lire('envois', [])].slice(0, 20));
export const mesEnvois = () => MOI ? lire('envois', []).filter(x => x.uid === MOI.uid).map(x => ({ ...x, confirme: (MOI.soutien?.t || 0) > x.date })) : [];
