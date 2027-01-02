/* Comptes et soutien. Regarder est libre pour tous.
   Le numéro WhatsApp laissé en soutenant l'œuvre, une fois validé par l'administration,
   ouvre le téléchargement et l'export. Aucun compte n'est demandé pour cela. */
import { doc, getDoc, addDoc, collection } from './firebase.js';
import { app, db, ADMINS, lire, ecrire, feuille, icone, dire, whatsapp, $, esc } from './base.js';
import { CFG } from './donnees.js';

let A = null, pret;
export let MOI = lire('moi', null);
const suivis = new Set();
export const suivre = f => { suivis.add(f); return () => suivis.delete(f); };
const prevenir = () => suivis.forEach(f => f(MOI));

/* Le module de connexion ne se charge que pour ceux qui ont un compte ou qui en ouvrent un. */
export function compte() {
  return pret ??= import('./firebase-compte.js').then(m => new Promise(ok => {
    A = m.initializeAuth(app, { persistence: [m.indexedDBLocalPersistence, m.browserLocalPersistence] });
    const api = {
      entrer: (e, p) => m.signInWithEmailAndPassword(A, e, p),
      inscrire: (e, p) => m.createUserWithEmailAndPassword(A, e, p),
      oublier: e => m.sendPasswordResetEmail(A, e),
      sortir: () => m.signOut(A),
      passe: () => A.currentUser?.refreshToken || ''
    };
    m.onAuthStateChanged(A, u => {
      MOI = u ? { uid: u.uid, email: u.email, admin: ADMINS.includes(u.uid) } : null;
      ecrire('moi', MOI); prevenir(); ok(api);
    });
  })).catch(e => { pret = null; throw e; });
}

/* ---------- Le numéro WhatsApp, clé des téléchargements ---------- */
/* Les 8 derniers chiffres : le numéro est reconnu avec ou sans +229, avec ou sans le 01. */
export const chiffres = t => { const n = String(t || '').replace(/\D/g, ''); return n.length < 8 ? '' : n.slice(-8); };
/* Le site public ne lit jamais les numéros, seulement une empreinte courte qui ne permet pas de les retrouver. */
export async function empreinte(t) {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(chiffres(t)), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('urhcfocus-soutien'), iterations: 200000 }, k, 24);
  return 'n' + [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 5);
}
const cle = () => lire('cle', null);
export const numero = () => cle()?.n || '';
export function rang() {
  if (MOI?.admin) return 'partenaire';
  return ['soutien', 'partenaire'].includes(cle()?.r) ? cle().r : 'fidele';
}
export const peut = () => rang() !== 'fidele';
export const NOMS = { fidele: 'Fidèle', soutien: 'Soutien de l’œuvre', partenaire: 'Partenaire' };
export const RAISON = 'Votre soutien nous aide à acheter une grande base de données en ligne, pour héberger et garder les chants et les prédications de notre Église, et à garder URHCFocus en ligne et à jour. En retour, vos vidéos et vos audios restent avec vous, même sans connexion.';

/* Le numéro est-il validé ? La réponse est gardée sur l'appareil, pour servir sans connexion. */
export async function reconnaitre(t) {
  const n = chiffres(t); if (!n) return 'court';
  const avant = cle(), h = avant?.n === n && avant.h || await empreinte(n);
  let L; try { L = (await getDoc(doc(db, 'settings', 'soutiens'))).data() || {}; } catch { return avant?.n === n && avant.r ? avant.r : 'reseau'; }
  const r = L[h]?.r || '';
  ecrire('cle', { n, h, r, attente: !r && avant?.n === n ? avant.attente : 0 }); prevenir();
  return r || 'inconnu';
}
/* À l'ouverture du site : on relit la validation du numéro déjà donné. */
export async function actualiser() {
  const c = cle(); if (!c || !navigator.onLine) return;
  const r = await reconnaitre(c.n);
  if (!c.r && NOMS[r]) dire('Votre soutien est validé. Les téléchargements sont ouverts.');
}
export const noterEnvoi = d => { const n = chiffres(d.tel); if (n && !(cle()?.n === n && cle().r)) { ecrire('cle', { n, h: '', r: '', attente: Date.now() }); prevenir(); } };
export const oublierNumero = () => { localStorage.removeItem('cle'); prevenir(); };
const REPONSE = { court: 'Écrivez le numéro en entier.', reseau: 'Pas de connexion. Réessayez dans un instant.', inconnu: 'Ce numéro n’est pas encore validé. Si vous venez de soutenir l’œuvre, la validation suit.' };

/* Le formulaire du numéro, le même partout. */
export const CHAMP = () => `<form class="cle"><input name="n" type="tel" inputmode="tel" autocomplete="tel" maxlength="30" required placeholder="Numéro WhatsApp" aria-label="Votre numéro WhatsApp" value="${esc(numero())}"><button>Ouvrir</button><p role="status"></p></form>`;
export function brancher(o, apres) {
  const f = $('.cle', o); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('button', f), p = $('p', f); b.disabled = true; p.textContent = 'Vérification…';
    const r = await reconnaitre(f.n.value).catch(() => 'reseau'); b.disabled = false;
    if (NOMS[r]) { dire('Numéro reconnu. Les téléchargements sont ouverts.'); return apres?.(); }
    p.innerHTML = `${esc(REPONSE[r])}${r === 'inconnu' ? ` <a target="_blank" rel="noopener" href="${esc(whatsapp('Bonjour, j’ai soutenu l’œuvre. Merci de valider mon numéro : ' + f.n.value))}">Écrire à l’administration</a>` : ''}`;
  };
}
/* La carte « mon accès » : numéro reconnu, ou champ pour l'écrire. */
export function carteCle(o) {
  const c = cle(), ok = peut();
  o.innerHTML = ok ? `<span class="rg ${rang()}">${NOMS[rang()]}</span><p><b>${MOI?.admin ? esc(MOI.email) : 'Numéro finissant par ' + esc(c.n.slice(-4))}</b></p><p class="doux">Merci. Téléchargement et export sont ouverts sur cet appareil.</p>${MOI?.admin ? '' : '<button class="lien" data-oubli>Changer de numéro</button>'}`
    : `<h3>Vous avez déjà soutenu l’œuvre ?</h3><p>${c?.attente ? 'Votre message est bien parti. Dès que votre numéro est validé, tout s’ouvre ici.' : 'Écrivez le numéro WhatsApp que vous nous avez laissé.'}</p>${CHAMP()}`;
  brancher(o);
  if ($('[data-oubli]', o)) $('[data-oubli]', o).onclick = oublierNumero;
}

/* Avant le premier téléchargement : soutenir, ou donner son numéro. Ensuite la demande reprend toute seule. */
export function inviter(suite) {
  const d = feuille(`<div class="tete-f">${icone('hors')}<h2>Gardez vos vidéos avec vous</h2></div><p>${esc(CFG.raison || RAISON)}</p><p><b>Vous soutenez comme vous le souhaitez.</b></p>
<div class="bar"><a class="btn" href="soutenir.html" data-fermer>Soutenir l’œuvre</a></div><div class="deja"><h3>J’ai déjà soutenu</h3>${CHAMP()}</div>`);
  brancher(d, () => { d.close(); suite?.(); });
}

/* ---------- Fichier pas encore prêt : on le demande, il arrivera tout seul ---------- */
export async function demander(v) {
  if (lire('dem', []).includes(v.id)) return;
  await addDoc(collection(db, 'messages'), { nom: 'Demande', message: 'Vidéo demandée : ' + v.t, video: v.id, approved: false, date: Date.now() });
  ecrire('dem', [...lire('dem', []), v.id].slice(-400));
}
/* Annonce d'un soutien : elle part avec les messages, l'administrateur valide le numéro. */
export const rattacher = d => ({ ...d, type: 'soutien', ...(MOI ? { email: MOI.email } : {}) });
