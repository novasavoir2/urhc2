/* Administration d'URHCFocus. Chaque onglet se dessine quand on l'ouvre. */
import { doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection, query, where, writeBatch } from './firebase.js';
import { db, ADMINS, $, $$, esc, icone, norm, nombre, duree, quand, poids, dire, confirmer, feuille, melanger, ecrire } from './base.js';
import { CFG, plier, deplier, plierAjout, plierClasse, citeURHC, classer, propre, reglages, videos, correspond, contient, enVue, enDirect, bientot, vignette, aFichier, retrouver } from './donnees.js';
import { MOI, compte, suivre, NOMS, RAISON, chiffres, empreinte } from './soutien.js';
import { televerser, versions } from './envoi.js';
import { lireListe } from './tableur.js';
import { autoTV, reconnaitre, brancher } from './tele.js';

const site = () => doc(db, 'settings', 'site');
const regler = async (o, ok = 'Enregistré.') => { await setDoc(site(), o, { merge: true }); await reglages(true); if (ok) dire(ok); };
const liste = async (c, ...q) => (await getDocs(q.length ? query(collection(db, c), ...q) : collection(db, c))).docs.map(d => ({ ...d.data(), _: d.id }));
const essai = f => async (...a) => { try { await f(...a); } catch (e) { dire(/permission/i.test(e.message + e.code) ? 'Refusé par Firebase. Reconnectez-vous avec le compte administrateur.' : 'Échec : ' + (e.message || 'réessayez.')); } };
const aujourdhui = () => new Date().toLocaleDateString('fr-FR');
const yt = s => (s.match(/(?:v=|youtu\.be\/|shorts\/|live\/)([\w-]{11})/) || (/^[\w-]{11}$/.test(s.trim()) ? [0, s.trim()] : [0, '']))[1];
let V = [], B = null;
const titre = id => V.find(v => v.id === id)?.t || id;
const charger = async frais => { V = await videos({ toutes: true, cachees: true, frais }); return V; };
/* Ce que le site lit pour ouvrir les téléchargements : une empreinte du numéro et un titre, jamais le numéro. */
async function publierNumeros() {
  const S = await liste('soutiens'), R = {};
  for (const x of S) if (!x.arret && chiffres(x._) === x._) R[x.h || await empreinte(x._)] = { r: x.rang === 'partenaire' ? 'partenaire' : 'soutien' };
  await setDoc(doc(db, 'settings', 'soutiens'), R);
}
async function enregistrer({ nom, tel, rang }) {
  const n = chiffres(tel); if (!n) throw Error('ce numéro est incomplet.');
  await setDoc(doc(db, 'soutiens', n), { nom, tel, h: await empreinte(n), date: Date.now(), arret: false, ...(rang && { rang }) }, { merge: true });
  return n;
}
const estSoutien = x => x.type === 'soutien' || (!!x.choix && !x.video);
const visible = v => !v.retrait;
/* Masquer, supprimer ou remettre des vidéos, une seule ou des milliers d'un coup. */
async function ranger(L, etat) {
  const r = doc(db, 'settings', 'masques'), d = (await getDoc(r)).data() || {}, E = { masquee: new Set((d.ids || '').split(' ').filter(Boolean)), supprimee: new Set((d.sup || '').split(' ').filter(Boolean)) };
  for (const v of L) { E.masquee.delete(v.id); E.supprimee.delete(v.id); E[etat]?.add(v.id); }
  await setDoc(r, { ids: [...E.masquee].join(' '), sup: [...E.supprimee].join(' ') });
  const H = etat ? [] : L.filter(v => v.hidden);
  for (let i = 0; i < H.length; i += 400) { const w = writeBatch(db); H.slice(i, i + 400).forEach(v => w.set(doc(db, 'videos', v.id), { hidden: false }, { merge: true })); await w.commit(); }
  await regler({ maj: Date.now() }, '');
  for (const v of L) { v.retrait = etat; if (!etat) v.hidden = false; }
}
const mini = v => vignette(v) ? `<img loading="lazy" width="112" height="63" src="${esc(vignette(v))}" alt="">` : '<i class="vide"></i>';
const ligne = (v, actions, plus = '') => `<div class="li" data-id="${esc(v.id)}">${mini(v)}<span><b>${esc(v.t)}</b><small>${[v.c, v.d, v.s ? duree(v.s) : ''].filter(Boolean).map(esc).join(', ')}${plus}</small></span><div class="li-a">${actions}</div></div>`;

const ONGLETS = {
  tableau: ['tableau', 'Vue d’ensemble'], soutiens: ['don', 'Soutiens'], fichiers: ['hors', 'Téléchargements'], tv: ['tv', 'Télévision et direct'], videos: ['video', 'Vidéos'], nouvelles: ['plus', 'Nouvelles vidéos'], partenaires: ['coeur', 'Partenaires'], accueil: ['accueil', 'Accueil et Médias'],
  actus: ['actus', 'Actualités'], messages: ['contact', 'Boîte de réception'], textes: ['texte', 'Textes et photos'], chaines: ['chaine', 'Chaînes et mots retirés'], guide: ['liste', 'Guide']
};

const VUE = {
  async tableau() {
    await charger();
    const [S, Z, T, R] = await Promise.all(['stats', 'messages', 'temoignages', 'propositions'].map(c => liste(c).catch(() => []))), P = Z.filter(x => estSoutien(x) && !x.traite), D = Z.filter(x => x.nom === 'Demande'), M = Z.filter(x => !estSoutien(x) && x.nom !== 'Demande');
    if (S.length) setDoc(doc(db, 'settings', 'vues'), { _t: Date.now(), ...Object.fromEntries(S.map(x => [x._, `${x.views || 0},${x.likes || 0}`])) }).catch(() => {});
    const som = k => S.reduce((a, x) => a + (+x[k] || 0), 0), att = P.length, aVoir = M.length + R.length + T.filter(x => !x.approved).length;
    const top = S.filter(x => x.views).sort((a, b) => b.views - a.views).slice(0, 8);
    B.innerHTML = `<h1>Vue d’ensemble</h1><div class="chiffres">${[[att, 'numéro' + (att > 1 ? 's' : '') + ' à valider', 'soutiens'], [aVoir, 'message' + (aVoir > 1 ? 's' : '') + ' à traiter', 'messages'], [D.length, 'vidéos demandées', 'fichiers'], [V.filter(aFichier).length, 'vidéos téléchargeables', 'fichiers'], [som('views'), 'lectures sur le site', ''], [V.filter(visible).length, 'vidéos en ligne', 'videos']].map(([n, t, o]) => `<a ${o ? `href="#${o}"` : ''}><b>${nombre(n)}</b><span>${t}</span></a>`).join('')}</div>
<h2>Les plus lues sur le site</h2><div class="lis">${top.map(x => { const v = V.find(y => y.id === x._); return v ? ligne(v, `<b>${nombre(x.views)}</b>`) : ''; }).join('') || '<p class="rien">Pas encore de lecture.</p>'}</div>`;
  },

  async soutiens() {
    const [Z, S] = await Promise.all([liste('messages'), liste('soutiens')]), P = Z.filter(estSoutien).sort((a, b) => b.date - a.date);
    const A = P.filter(x => !x.traite), F = P.filter(x => x.traite).slice(0, 30), T = S.filter(x => chiffres(x._) === x._).sort((a, b) => (b.date || 0) - (a.date || 0));
    B.innerHTML = `<h1>Soutiens</h1><p>Le numéro WhatsApp est la clé. Dès qu’il est validé ici, la personne l’écrit sur son appareil et tout s’ouvre : téléchargement, écoute sans connexion, export.</p>
<h2>À valider (${A.length})</h2><div class="lis">${A.map(x => `<div class="li sans-i" data-p="${x._}"><span><b>${esc(x.nom)}, ${esc(x.tel || 'sans numéro')}</b><small>${[x.choix, x.reseau, quand(x.date), x.reference && 'réf. ' + x.reference].filter(Boolean).map(esc).join(', ')}</small>${x.message ? `<p>${esc(x.message)}</p>` : ''}</span><div class="li-a"><button class="plein" data-ok>Valider le numéro</button><button data-non>Pas retrouvé</button></div></div>`).join('') || '<p class="rien">Rien à valider pour le moment.</p>'}</div>
<h2>Ajouter un numéro</h2><form class="form" id="aj"><label>Nom<input name="nom" required maxlength="80"></label><label>Numéro WhatsApp<input name="tel" type="tel" required pattern="[0-9+\\(\\)\\. \\-]{8,}" title="Écrivez le numéro en chiffres" maxlength="30" placeholder="01 52 55 21 06"></label><label>Titre<select name="rang"><option value="soutien">Soutien de l’œuvre</option><option value="partenaire">Partenaire</option></select></label><button class="plein">Ajouter</button></form>
<h2>Numéros ouverts (${T.filter(x => !x.arret).length})</h2><input type="search" id="sq" placeholder="Chercher un nom ou un numéro"><div class="lis" id="nl"></div>
<details><summary>Le texte affiché avant le premier téléchargement</summary><form class="form" id="rs"><label>Votre texte<textarea name="raison" rows="4" placeholder="${esc(RAISON)}">${esc(CFG.raison || '')}</textarea></label><button class="plein">Enregistrer</button></form></details>
${F.length ? `<h2>Déjà traités</h2><div class="lis">${F.map(x => `<div class="li sans-i" data-p="${x._}"><span><b>${esc(x.nom)}</b><small>${quand(x.date)}, ${x.traite === 'valide' ? 'validé' : 'pas retrouvé'}</small></span><div class="li-a"><button class="rond" data-sup aria-label="Supprimer">${icone('corbeille')}</button></div></div>`).join('')}</div>` : ''}`;
    const tracer = () => { const q = norm($('#sq').value), c = q.replace(/\D/g, ''); $("#nl").innerHTML = T.filter(x => !q || norm(x.nom).includes(q) || c && String(x.tel).replace(/\D/g, '').includes(c)).slice(0, 100).map(x => `<div class="li sans-i" data-s="${x._}"><span><b>${esc(x.nom)}, ${esc(x.tel)}</b><small>${x.arret ? 'Accès suspendu' : NOMS[x.rang === 'partenaire' ? 'partenaire' : 'soutien']}, depuis le ${quand(x.date)}</small></span><div class="li-a"><button data-r>${x.rang === 'partenaire' ? 'Retirer le titre de partenaire' : 'Nommer partenaire'}</button><button data-st>${x.arret ? 'Rouvrir' : 'Suspendre'}</button><button class="rond" data-eff aria-label="Supprimer">${icone('corbeille')}</button></div></div>`).join('') || '<p class="rien">Aucun numéro.</p>'; };
    tracer(); $('#sq').oninput = tracer;
    $('#rs').onsubmit = essai(async e => { e.preventDefault(); await regler({ raison: e.target.raison.value.trim() }); });
    $('#aj').onsubmit = essai(async e => { e.preventDefault(); await enregistrer(Object.fromEntries(new FormData(e.target))); await publierNumeros(); dire('Numéro ajouté. Tout est ouvert pour cette personne.'); VUE.soutiens(); });
    B.onclick = essai(async e => {
      const b = e.target.closest('button'), p = b?.closest('[data-p]'), s = b?.closest('[data-s]');
      if (p) {
        const x = P.find(y => y._ === p.dataset.p), r = doc(db, 'messages', x._);
        if ('sup' in b.dataset) { if (!await confirmer('Supprimer définitivement ?', x.nom, 'Supprimer')) return; await deleteDoc(r); return VUE.soutiens(); }
        $$('button', p).forEach(y => y.disabled = true);
        try {
          if ('ok' in b.dataset) { await enregistrer({ nom: x.nom, tel: x.tel, rang: /partenaire/i.test(x.choix) ? 'partenaire' : '' }); await publierNumeros(); await updateDoc(r, { traite: 'valide' }); dire('Validé. Les téléchargements sont ouverts pour ce numéro.'); }
          else { await updateDoc(r, { traite: 'refuse' }); dire('C’est noté.'); }
        } finally { $$('button', p).forEach(y => y.disabled = false); }
        return VUE.soutiens();
      }
      if (s) {
        const x = T.find(y => y._ === s.dataset.s), r = doc(db, 'soutiens', x._);
        if ('eff' in b.dataset) { if (!await confirmer('Supprimer ce numéro ?', x.nom + ' ne pourra plus télécharger.', 'Supprimer')) return; await deleteDoc(r); }
        else await updateDoc(r, 'r' in b.dataset ? { rang: x.rang === 'partenaire' ? 'soutien' : 'partenaire' } : { arret: !x.arret });
        await publierNumeros(); VUE.soutiens();
      }
    });
  },

  async fichiers() {
    await charger(true);
    const D = (await liste('messages')).filter(x => x.nom === 'Demande'); V.forEach(v => { v.dem = 0; }); D.forEach(x => { const v = V.find(y => y.id === x.video); if (v) v.dem++; });
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    B.innerHTML = `<h1>Téléchargements</h1><section class="panneau" id="outil"><h2>Préparer les vidéos</h2><p>Un petit programme, posé une seule fois sur votre PC, prépare les vidéos YouTube l’une après l’autre, en vidéo et en audio. Ensuite les fidèles peuvent les télécharger.</p><div class="avance-o"><b id="of"></b><progress id="ob" max="1" value="0"></progress></div><p id="ot" aria-live="polite"></p><div class="rang" id="oa"></div>
<div id="og"><ol><li>${mobile ? '<b>Ouvrez cette page sur votre PC Windows</b>, puis touchez' : 'Touchez'} « Installer le programme ». Si le navigateur demande, choisissez « Conserver ».</li><li>Ouvrez le fichier reçu. Si Windows affiche un écran bleu : « Informations complémentaires », puis « Exécuter quand même ».</li><li>Attendez le message « TOUT MARCHE ». C’est fini, vous ne le referez plus.</li></ol><p class="doux">Ce fichier contient votre accès. Ne l’envoyez à personne. Il s’efface tout seul après l’installation.</p></div>
<form class="form" id="or"><label>Vidéos à préparer<select name="recupTout"><option value="">Celles qui citent l’URHC</option><option value="choix" ${CFG.recupChoix ? 'selected' : ''}>Seulement celles que je choisis, ou qu’on demande</option><option value="1" ${CFG.recupTout ? 'selected' : ''}>Toutes les vidéos du site</option></select></label><label>Espace en ligne, en Go<input name="espaceMax" type="number" min="1" max="100000" value="${+CFG.espaceMax || 15}"></label></form></section>
<details><summary>Ajouter des fichiers à la main</summary><div class="dedans"><p>Le site lit le nom de chaque fichier et le place tout seul sur la bonne vidéo.</p><label class="depot-z" id="zone">${icone('envoyer')}<b>Ajouter des vidéos</b><span>Touchez ici pour les choisir, ou glissez-les. Autant que vous voulez.</span><input type="file" id="fic" multiple accept="video/*,audio/*"></label><div id="imp"></div></div></details>
<div class="puces"><button data-f="dem" aria-pressed="true">À ajouter</button><button data-f="ok" aria-pressed="false">Déjà prêtes</button></div><div class="rang"><input type="search" id="fq" placeholder="Chercher une vidéo"><button data-cop>${icone('copier')} Copier les liens demandés</button></div><p id="fn" class="doux"></p><div class="lis" id="fl"></div>`;
    let f = 'dem';
    const tracer = () => {
      const q = $('#fq').value.trim();
      let L = V.filter(v => visible(v) && (!q || correspond(v, q)));
      if (f === 'dem') L = L.filter(v => !aFichier(v)).sort((a, b) => !!CFG.recupIds?.includes(b.id) - !!CFG.recupIds?.includes(a.id) || (b.dem || 0) - (a.dem || 0) || b.n - a.n);
      if (f === 'ok') L = L.filter(aFichier);
      $('#fn').textContent = nombre(L.length) + ' vidéos' + (f === 'dem' ? ', les plus demandées en premier' : ''); $('[data-cop]').hidden = f !== 'dem' || !L.some(v => v.dem);
      $('#fl').innerHTML = L.slice(0, 40).map(v => ligne(v, `${aFichier(v) || !/^[\w-]{11}$/.test(v.id) ? '' : CFG.recupIds?.includes(v.id) ? '<button data-prep>Annuler</button>' : '<button class="plein" data-prep>Préparer</button>'}<button data-aj>${aFichier(v) ? 'Modifier' : 'Mettre le fichier'}</button>`, `${!aFichier(v) && CFG.recupIds?.includes(v.id) ? ', <b class="marche">en attente de préparation</b>' : ''}${v.dem ? `, <b>${v.dem} demande${v.dem > 1 ? 's' : ''}</b>` : ''}${aFichier(v) ? `. Prêt : ${[v.url && 'vidéo', v.leger && 'vidéo légère', v.audio && 'audio'].filter(Boolean).join(', ')}` : ''}`)).join('');
    };
    /* Où en est le programme ? La page se met à jour toute seule. */
    const espace = () => {
      const S = V.filter(v => visible(v) && !v.indispo && /^[\w-]{11}$/.test(v.id) && (CFG.recupTout || v.u)), n = S.filter(aFichier).length, o = V.reduce((a, v) => a + (aFichier(v) ? +v.poids || 0 : 0), 0);
      const Q = (CFG.recupIds || []).map(i => S.find(v => v.id === i) || V.find(v => v.id === i)).filter(Boolean), q = Q.filter(aFichier).length, k = CFG.recupChoix;
      $('#of').textContent = k ? `${nombre(q)} sur ${nombre(Q.length)} vidéos choisies prêtes` : `${nombre(n)} sur ${nombre(S.length)} vidéos prêtes`; $('#ob').value = k ? (Q.length ? q / Q.length : 0) : S.length ? n / S.length : 0; $('#ob').title = `${poids(o) || '0 Mo'} utilisés`;
    };
    const etatOutil = async () => {
      const O = (await getDoc(doc(db, 'settings', 'outil')).catch(() => null))?.data(), P = (await getDoc(doc(db, 'settings', 'prets')).catch(() => null))?.data() || {};
      if (!$('#ot')) return false;
      for (const v of V) if (P[v.id]) { const x = deplier(P[v.id]); delete x.s; Object.assign(v, x); }
      const vivant = O && Date.now() - O.t < 20 * 6e4, arret = CFG.outilPause;
      $('#ot').innerHTML = !O ? 'Pas encore installé.' : !vivant ? `<b>Arrêté.</b> Dernière activité : ${new Date(O.t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}. Allumez le PC où il est installé, il reprendra seul.` : arret ? '<b>En pause.</b>' : `<b class="marche">En marche.</b> ${{ travail: `Il prépare « ${esc(O.titre)} ». Encore ${nombre(O.reste)}.`, pause: 'YouTube demande d’attendre un peu, il reprend seul.', plein: 'L’espace en ligne est plein. Les dernières places restent pour les vidéos demandées.', erreur: esc(O.titre) }[O.etat] || 'Il attend la prochaine vidéo.'}`;
      $('#oa').innerHTML = `${vivant ? `<button data-opause>${icone(arret ? 'lire' : 'pause')} ${arret ? 'Reprendre' : 'Mettre en pause'}</button>` : ''}${vivant ? '' : `<button class="${O ? '' : 'plein'}" data-inst ${mobile ? 'disabled' : ''}>${icone('hors')} ${O ? 'Réinstaller le programme' : 'Installer le programme'}</button>`}`;
      $('#og').hidden = !!vivant; espace(); return true;
    };
    await etatOutil(); const suivi = setInterval(async () => { if (!$('#ot') || !await etatOutil()) clearInterval(suivi); }, 20000);
    $('#or').onsubmit = e => e.preventDefault();
    $('#or').onchange = essai(async () => { const f = $('#or'); await regler({ recupTout: f.recupTout.value === '1', recupChoix: f.recupTout.value === 'choix', espaceMax: Math.max(1, +f.espaceMax.value || 15) }); espace(); tracer(); });
    espace(); tracer(); $('#fq').oninput = tracer;
    $('#fic').onchange = e => { const F = [...e.target.files]; e.target.value = ''; importer(F, () => { espace(); tracer(); }); };
    const z = $('#zone'); z.ondragover = e => { e.preventDefault(); z.classList.add('la'); }; z.ondragleave = () => z.classList.remove('la'); z.ondrop = e => { e.preventDefault(); z.classList.remove('la'); const F = [...e.dataTransfer.files].filter(x => /^(video|audio)\//.test(x.type)); F.length ? importer(F, () => { espace(); tracer(); }) : dire('Déposez une vidéo ou un audio.'); };
    B.onclick = e => {
      if (e.target.closest('[data-prep]')) return essai(async () => { const i = e.target.closest('.li').dataset.id, la = CFG.recupIds?.includes(i); await choisirPrep([i], la); espace(); tracer(); })();
      if (e.target.closest('[data-inst]')) return essai(installerOutil)();
      if (e.target.closest('[data-opause]')) return essai(async () => { await regler({ outilPause: !CFG.outilPause }, CFG.outilPause ? 'Le programme reprend.' : 'Le programme s’arrête après la vidéo en cours.'); await etatOutil(); })();
      if (e.target.closest('[data-cop]')) { const D = V.filter(v => v.dem && visible(v) && !aFichier(v) && /^[\w-]{11}$/.test(v.id)); return navigator.clipboard.writeText(D.map(v => 'https://www.youtube.com/watch?v=' + v.id).join('\n')).then(() => dire(`${D.length} lien${D.length > 1 ? 's' : ''} copié${D.length > 1 ? 's' : ''}.`)); }
      const b = e.target.closest('[data-f]');
      if (b) { f = b.dataset.f; $$('[data-f]', B).forEach(x => x.setAttribute('aria-pressed', x === b)); return tracer(); }
      if (e.target.matches('[data-aj]')) attacher(V.find(v => v.id === e.target.closest('.li').dataset.id), tracer);
    };
  },

  async tv() {
    await charger();
    let S = CFG.tvIds?.length ? [...CFG.tvIds] : autoTV(V.filter(visible), CFG.tvN).map(v => v.id);
    const mode = CFG.tvPause ? 'pause' : CFG.tvMode === 'chaine' ? 'chaine' : 'programme', bt = (m, i, t, p) => `<button data-mode="${m}" aria-pressed="${mode === m}">${icone(i)}<span><b>${t}</b><small>${p}</small></span></button>`;
    const quand_ = t => { const d = new Date(+t); return t ? new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : ''; };
    B.innerHTML = `<h1>Télévision et direct</h1><p class="etat-tv">${CFG.tvPause ? 'La TV est en pause.' : enDirect() ? 'Direct en cours : <b>' + esc(CFG.liveTitle) + '</b>.' : bientot() ? `Direct prévu le ${new Date(+CFG.liveAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })} : <b>${esc(CFG.liveTitle)}</b>.` : ''}</p>
${CFG.liveUrl ? `<div class="rang"><button class="plein" id="stop">${enDirect() ? 'Arrêter le direct' : 'Annuler le direct prévu'}</button></div>` : ''}
<h2>Ce qui passe sur URHCFocus TV</h2><div class="modes">${bt('programme', 'liste', 'Programme de vidéos', 'Les vidéos choisies plus bas')}${bt('chaine', 'tv', 'Notre chaîne de télévision', CFG.chaineUrl ? esc(CFG.chaineNom || 'Branchée') : 'À brancher plus bas')}${bt('pause', 'pause', 'Pause', 'Un écran d’attente')}</div>
<section class="panneau"><h2>Lancer un direct</h2><p>Culte, veillée, convention internationale. Il prend la place de la TV, puis le programme reprend quand vous l’arrêtez.</p><form id="lv" class="form"><label>Ce qui se passe<input name="liveTitle" maxlength="150" required placeholder="Convention internationale" value="${esc(CFG.liveTitle || '')}"></label><label>Lien du direct<input name="liveUrl" required placeholder="YouTube, Facebook ou signal de télévision" value="${esc(CFG.liveUrl || '')}"></label><p class="doux" data-mot></p><label>Jour et heure (laissez vide pour commencer tout de suite)<input name="liveAt" type="datetime-local" value="${quand_(+CFG.liveAt > Date.now() && CFG.liveAt)}"></label><div class="rang"><button type="button" data-essai>${icone('oeil')} Essayer</button><button class="plein">${icone('direct')} Lancer le direct</button></div></form></section>
<details id="chd"><summary>Brancher notre chaîne de télévision</summary><p>Demandez au technicien de la chaîne l’adresse de son signal internet. Elle finit souvent par .m3u8. Le lien de son direct YouTube ou Facebook marche aussi.</p><form id="ch" class="form"><label>Nom de la chaîne<input name="chaineNom" maxlength="80" required value="${esc(CFG.chaineNom || '')}"></label><label>Adresse du signal<input name="chaineUrl" required value="${esc(CFG.chaineUrl || '')}"></label><p class="doux" data-mot></p><div class="rang"><button type="button" data-essai>${icone('oeil')} Essayer</button><button class="plein">${icone('tv')} Brancher</button></div></form></details>
<h2>Le programme de vidéos</h2><p>Les vidéos passent dans cet ordre, en boucle.</p><div class="rang"><label class="nbr">Nombre <input id="tn" type="number" min="1" max="200" value="${+CFG.tvN || 20}"></label><button id="auto">${icone('hasard')} Choix automatique</button><button id="mel">Mélanger</button><button id="vide">Tout retirer</button><button class="plein" id="sauve">Enregistrer le programme</button></div><p id="tc" class="doux"></p><div class="lis haut" id="tp"></div>
<h2>Ajouter des vidéos</h2><input type="search" id="tq" placeholder="Titre, pasteur, paroisse, chaîne"><div class="rang"><button id="ta" hidden></button></div><div class="lis haut" id="tl"></div>
<details><summary>Entre deux vidéos</summary><form id="il" class="form"><label>Texte affiché<input name="ilT" value="${esc(CFG.ilT || '')}" placeholder="Vous êtes sur URHCFocus. Restez avec nous."></label><label>Durée, de 10 à 15 secondes<input name="ilS" type="number" min="10" max="15" value="${esc(CFG.ilS || 12)}"></label><label>Son<select name="ilA">${['son1.mp4', 'son2.mp4', 'son3.mp3', 'son4.mp3'].map(s => `<option ${s === (CFG.ilA || 'son2.mp4') ? 'selected' : ''}>${s}</option>`).join('')}</select></label><button>Enregistrer</button></form></details>`;
    let R = [];
    const tracer = () => {
      $('#tc').textContent = `${S.length} vidéos, ${duree(S.reduce((a, i) => a + (V.find(v => v.id === i)?.s || 0), 0))} de programme`;
      $('#tp').innerHTML = S.map((i, n) => { const v = V.find(x => x.id === i) || { id: i, t: i }; return ligne(v, `<input type="number" min="1" value="${n + 1}" aria-label="Position"><button class="rond" data-m="-1" aria-label="Monter">${icone('haut')}</button><button class="rond" data-m="1" aria-label="Descendre">${icone('bas')}</button><button class="rond" data-m="0" aria-label="Retirer">${icone('corbeille')}</button>`); }).join('');
      const q = $('#tq').value.trim();
      R = V.filter(v => visible(v) && /^[\w-]{11}$/.test(v.id) && v.s > 30 && !S.includes(v.id) && (q ? correspond(v, q) : enVue(v)));
      $('#ta').hidden = !q || !R.length; $('#ta').textContent = `Ajouter les ${Math.min(R.length, 200)} vidéos trouvées`;
      $('#tl').innerHTML = R.slice(0, 40).map(v => ligne(v, '<button data-add>Ajouter</button>')).join('') || '<p class="rien">Aucune vidéo trouvée.</p>';
    };
    const placer = (id, n) => { S = S.filter(x => x !== id); S.splice(Math.max(0, n), 0, id); tracer(); };
    tracer(); $('#tq').oninput = tracer; $('#ta').onclick = () => { S.push(...R.slice(0, 200).map(v => v.id)); tracer(); };
    $('#tl').onclick = e => { if (e.target.matches('[data-add]')) placer(e.target.closest('.li').dataset.id, S.length); };
    $('#tp').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; const id = b.closest('.li').dataset.id; if (b.dataset.m === '0') { S = S.filter(x => x !== id); tracer(); } else placer(id, S.indexOf(id) + +b.dataset.m); };
    $('#tp').onchange = e => placer(e.target.closest('.li').dataset.id, e.target.value - 1);
    $('#auto').onclick = () => { S = autoTV(V.filter(visible), $('#tn').value).map(v => v.id); tracer(); }; $('#mel').onclick = () => { S = melanger(S); tracer(); }; $('#vide').onclick = () => { S = []; tracer(); };
    $('#sauve').onclick = essai(() => regler({ tvIds: S, tvN: +$('#tn').value || 20 }, 'Programme enregistré. Les écrans allumés se mettent à jour.'));
    for (const f of [$('#lv'), $('#ch')]) {
      const c = f.liveUrl || f.chaineUrl, mot = $('[data-mot]', f), lire_ = () => { const r = reconnaitre(c.value); mot.textContent = c.value.trim() ? (r.type ? 'Reconnu : ' : '') + r.mot : ''; return r; };
      c.oninput = lire_; lire_();
      $('[data-essai]', f).onclick = async () => {
        if (!lire_().type) return dire(c.value.trim() ? 'Ce lien ne peut pas être branché.' : 'Collez d’abord le lien.');
        const d = feuille('<h2>Essai</h2><div class="vid essai"><div id="tv"></div></div><p class="doux" data-sig>Si l’image arrive ici, tout le monde la verra.</p>', { large: true });
        const b = await brancher($('#tv', d), c.value, t => { const p = $('[data-sig]', d); if (p) p.textContent = t || 'Le signal arrive bien.'; }); d.addEventListener('close', () => b.fin());
        if (!d.isConnected) b.fin();
      };
    }
    const lien_ = c => { const r = reconnaitre(c); if (!r.type) throw Error(r.mot); return r.url; };
    $('#lv').onsubmit = essai(async e => { e.preventDefault(); const f = e.target, t = f.liveAt.value ? +new Date(f.liveAt.value) : 0, plus = t > Date.now(); await regler({ liveTitle: f.liveTitle.value.trim(), liveUrl: lien_(f.liveUrl.value), liveAt: plus ? t : 0, direct: '', ...(plus ? {} : { tvPause: false }) }, plus ? 'Direct programmé. Il commencera tout seul.' : 'Direct lancé.'); VUE.tv(); });
    $('#ch').onsubmit = essai(async e => { e.preventDefault(); const f = e.target; await regler({ chaineNom: f.chaineNom.value.trim(), chaineUrl: lien_(f.chaineUrl.value), tvMode: 'chaine', tvPause: false }, 'Chaîne branchée. Elle passe maintenant sur URHCFocus TV.'); VUE.tv(); });
    $('.modes', B).onclick = essai(async e => { const m = e.target.closest('[data-mode]')?.dataset.mode; if (!m) return; if (m === 'chaine' && !CFG.chaineUrl) { $('#chd').open = true; $('#ch').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#ch').chaineNom.focus({ preventScroll: true }); return; } await regler(m === 'pause' ? { tvPause: true } : { tvPause: false, tvMode: m }, 'C’est fait. Les écrans allumés changent tout seuls.'); VUE.tv(); });
    $('#il').onsubmit = essai(async e => { e.preventDefault(); await regler(Object.fromEntries(new FormData(e.target))); });
    if ($('#stop')) $('#stop').onclick = essai(async () => { await regler({ liveUrl: '', liveTitle: '', liveAt: 0, direct: '' }, 'Direct retiré.'); VUE.tv(); });
  },

  async videos() {
    await charger();
    const CH = Object.entries(V.reduce((a, v) => { a[v.c] = (a[v.c] || 0) + 1; return a; }, {})).sort((a, b) => a[0].localeCompare(b[0]));
    B.innerHTML = `<h1>Vidéos</h1><p>Toutes les vidéos sont ici. Écrivez un mot : celles qui l’ont dans leur titre s’affichent. Cochez-les, ou cochez tout, puis choisissez quoi en faire.</p><details><summary>Ajouter une vidéo</summary><form id="vf" class="form"><label>Lien YouTube<input name="lien" placeholder="Laissez vide si vous envoyez un fichier"></label><label>Ou fichier de l’Église (100 Mo au maximum)<input type="file" id="vx" accept="video/*,audio/*"></label><label>Titre<input name="t" required maxlength="200"></label>${champs({})}<progress max="1" value="0" hidden></progress><p class="doux" id="vm"></p><button class="plein">Publier la vidéo</button></form></details>
<div class="puces" id="ve"></div><div class="tri"><input type="search" id="vq" placeholder="Un nom ou un groupe de mots" aria-label="Chercher"><select id="vo" aria-label="Où chercher"><option value="t">Dans le titre</option><option value="">Partout</option></select><select id="vc" aria-label="Chaîne"><option value="">Toutes les chaînes (${CH.length})</option>${CH.map(([c, n]) => `<option value="${esc(c)}">${esc(c)} (${n})</option>`).join('')}</select></div>
<div class="rang tout"><label class="coche-l"><input type="checkbox" id="vt"> <span id="vn"></span></label><button id="vmot" hidden></button></div><div class="lis" id="vl"></div><div class="choisies" id="vb" hidden></div>${listes()}`;
    const E = { '': 'En ligne', masquee: 'Masquées', supprimee: 'Supprimées' }, C = new Set(); let h = '', n = 50, L = [];
    const dans = v => !h ? !v.retrait : h === 'supprimee' ? v.retrait === h : v.retrait && v.retrait !== 'supprimee';
    const barre = () => {
      const k = C.size, t = L.length && L.every(v => C.has(v.id)); $('#vt').checked = t; $('#vt').indeterminate = k > 0 && !t;
      $('#vb').hidden = !k; B.classList.toggle('avec-barre', k > 0);
      $('#vb').innerHTML = `<b>${nombre(k)} choisie${k > 1 ? 's' : ''}</b><div>${h ? `<button class="plein" data-g="">Remettre en ligne</button>${h === 'masquee' ? '<button data-g="supprimee">Supprimer</button>' : ''}` : '<button class="plein" data-g="masquee">Masquer</button><button data-g="supprimee">Supprimer</button><button data-v="home">Mettre à l’accueil</button><button data-v="med">En tête de Médias</button><button data-v="tv">Mettre à la TV</button><button data-v="classe">Classer</button><button data-v="prep">Préparer le téléchargement</button>'}<button data-rien>Annuler</button></div>`;
    };
    const tracer = () => {
      const q = $('#vq').value.trim(), c = $('#vc').value, titre_ = $('#vo').value === 't', nq = norm(q);
      L = V.filter(v => dans(v) && (!c || v.c === c) && (!q || (titre_ ? norm(v.t).includes(nq) : correspond(v, q))));
      $('#ve').innerHTML = Object.entries(E).map(([k, t]) => `<button data-h="${k}" aria-pressed="${k === h}">${t} (${nombre(V.filter(v => k === 'masquee' ? v.retrait && v.retrait !== 'supprimee' : (v.retrait || '') === k).length)})</button>`).join('');
      $('#vn').textContent = L.length ? `Tout cocher : ${nombre(L.length)} vidéo${L.length > 1 ? 's' : ''}` : 'Aucune vidéo trouvée'; $('#vt').disabled = !L.length;
      const m = $('#vmot'); m.hidden = h !== '' || !q || !titre_ || q.length < 3 || !V.some(v => contient(v.t, q)); m.textContent = `Toujours masquer « ${q} »`;
      $('#vl').innerHTML = L.slice(0, n).map(v => ligne(v, `<button data-mod>${icone('modifier')} Modifier</button>`, { chaine: ', <b>sa chaîne est masquée</b>', mot: ', <b>masquée par un mot</b>' }[v.retrait] || '').replace('class="li"', 'class="li cochable"').replace('>', `><input type="checkbox" class="c" ${C.has(v.id) ? 'checked' : ''} aria-label="Choisir">`)).join('') + (L.length > n ? `<button data-pl>Afficher plus</button>` : '');
      barre();
    };
    const neuf = () => { n = 50; C.clear(); tracer(); };
    tracer(); $('#vq').oninput = neuf; $('#vo').onchange = neuf; $('#vc').onchange = neuf;
    $('#vt').onchange = e => { C.clear(); if (e.target.checked) L.forEach(v => C.add(v.id)); tracer(); };
    $('#vmot').onclick = essai(async () => { const q = $('#vq').value.trim(), k = V.filter(v => visible(v) && contient(v.t, q)).length; if (!await confirmer(`Toujours masquer « ${q} » ?`, `${k} vidéo${k > 1 ? 's' : ''} en ce moment, et toutes celles qui viendront avec ce mot dans leur titre.`, 'Masquer')) return; await regler({ hiddenMots: [...new Set([...(CFG.hiddenMots || []), q])], maj: Date.now() }, 'C’est masqué.'); await charger(); neuf(); });
    B.onclick = essai(async e => {
      const b = e.target.closest('[data-h]'); if (b) { h = b.dataset.h; return neuf(); }
      if (e.target.matches('[data-pl]')) { n += 100; return tracer(); }
      const l = e.target.closest('.li')?.dataset.id;
      if (l && !e.target.closest('button')) { const c = $('.c', e.target.closest('.li')); if (e.target !== c) c.checked = !c.checked; c.checked ? C.add(l) : C.delete(l); return barre(); }
      if (e.target.matches('[data-rien]')) { C.clear(); return tracer(); }
      const g = e.target.closest('[data-g]'), w = e.target.closest('[data-v]')?.dataset.v, X = V.filter(v => C.has(v.id)), k = X.length, s = k > 1 ? 's' : '';
      if (g) {
        const et = g.dataset.g;
        if (et === 'supprimee' ? !await confirmer(`Supprimer ${nombre(k)} vidéo${s} ?`, 'Elles quittent le site. Vous les retrouvez dans « Supprimées » si c’est une erreur.', 'Supprimer') : et && k > 50 && !await confirmer(`Masquer ${nombre(k)} vidéos ?`, 'Vous pourrez les remettre en ligne quand vous voulez.', 'Masquer')) return;
        $$('#vb button').forEach(x => x.disabled = true);
        const bloc = et ? 0 : X.filter(v => ['chaine', 'mot'].includes(v.retrait)).length;
        try { await ranger(X, et); } finally { if (bloc) await charger(); C.clear(); tracer(); }
        return dire(bloc ? `${nombre(k - bloc)} remise${k - bloc > 1 ? 's' : ''} en ligne. ${nombre(bloc)} restent masquées par leur chaîne ou par un mot : voyez « Chaînes et mots retirés ».` : `${nombre(k)} vidéo${s} ${{ masquee: 'masquée', supprimee: 'supprimée' }[et] || 'de nouveau en ligne'}${et ? s : ''}.`);
      }
      if (w === 'classe') {
        const d = feuille(`<h2>Classer ${nombre(k)} vidéo${s}</h2><p class="doux">Ce que vous écrivez s’affiche sous le titre. Un champ vide ne change rien.</p><form class="form">${champs({ cat: '', g: '', p: '', o: '' })}<button class="plein">Enregistrer</button></form>`, { large: true });
        $('form', d).onsubmit = essai(async x => {
          x.preventDefault(); const o = Object.fromEntries([...new FormData(x.target)].map(([a, b]) => [a, b.trim()]).filter(y => y[1])); if (!Object.keys(o).length) return dire('Écrivez au moins un champ.');
          const r = doc(db, 'settings', 'classes'), deja = (await getDoc(r)).data() || {}, N = {};
          for (const v of X) { const a = deja[v.id] ? JSON.parse(deja[v.id]) : []; N[v.id] = plierClasse({ cat: o.cat || a[0], g: o.g || a[1], p: o.p || a[2], o: o.o || a[3] }); Object.assign(v, o, { perso: true }); }
          await setDoc(r, N, { merge: true }); d.close(); await regler({ maj: Date.now() }, `${nombre(k)} vidéo${s} classée${s}.`); C.clear(); tracer();
        }); return;
      }
      if (w === 'prep') { const P = X.filter(v => !aFichier(v) && /^[\w-]{11}$/.test(v.id)); if (!P.length) return dire('Déjà prêtes.'); await choisirPrep(P.map(v => v.id)); C.clear(); return tracer(); }
      if (w) {
        const ok = w === 'tv' ? X.filter(v => /^[\w-]{11}$/.test(v.id) && v.s > 30) : X, cle = w + 'Ids', I = [...new Set([...ok.map(v => v.id), ...(CFG[cle] || [])])].slice(0, 200);
        await regler({ [cle]: I }, { home: 'Elles sont à l’affiche sur l’accueil.', med: 'Elles passent en tête de Médias.', tv: 'Elles sont au programme de la TV.' }[w]); C.clear(); return tracer();
      }
      const v = V.find(x => x.id === l); if (!v) return;
      if (e.target.closest('[data-mod]')) {
        const d = feuille(`<h2>Modifier</h2><form class="form"><label>Titre<input name="t" value="${esc(v.t)}" required></label>${champs(v)}<button class="plein">Enregistrer</button></form>`, { large: true });
        $('form', d).onsubmit = essai(async x => { x.preventDefault(); const o = Object.fromEntries(new FormData(x.target)); await setDoc(doc(db, 'videos', v.id), o, { merge: true }); if (((await getDoc(doc(db, 'settings', 'classes'))).data() || {})[v.id]) await setDoc(doc(db, 'settings', 'classes'), { [v.id]: plierClasse(o) }, { merge: true }); Object.assign(v, o); d.close(); await regler({ maj: Date.now() }); tracer(); });
      }
    });
    $('#vf').onsubmit = essai(async e => {
      e.preventDefault(); const f = e.target, { lien, ...d } = Object.fromEntries(new FormData(f)), x = $('#vx').files[0]; let id = yt(lien);
      if (!x && !id) return dire('Ajoutez un lien YouTube valide ou un fichier.');
      for (const k in d) if (d[k] === '') delete d[k];
      const b = $('button', f); b.disabled = true;
      try {
        if (x) Object.assign(d, await envoyer(x, $('progress', f), $('#vm')));
        id ||= 'c' + Date.now();
        const a = V.find(v => v.id === id);
        await setDoc(doc(db, 'videos', id), { c: 'URHC', u: 1, ...(a ? {} : { d: aujourdhui() }), ...d, hidden: false }, { merge: true });
        await ranger([a || { id }], ''); dire('Vidéo publiée.'); await charger(true); VUE.videos();
      } finally { b.disabled = false; $('#vm').textContent = ''; }
    });
  },

  /* Deux chemins : le programme du PC cherche sur YouTube, ou l'administrateur importe sa liste. */
  async nouvelles() {
    await charger(true);
    B.innerHTML = `<h1>Nouvelles vidéos</h1>
<section class="panneau"><h2>Chercher sur YouTube</h2><p>Votre PC cherche les vidéos publiées au nom de l’URHC et les ajoute au site. Il le fait aussi tout seul, une fois par jour.</p><div class="rang"><button class="plein" data-cher>${icone('chercher')} Chercher maintenant</button></div><p id="nt" aria-live="polite"></p></section>
<section class="panneau"><h2>Importer ma liste</h2><p>Votre fichier Excel, ou la page créée par votre outil de recensement. Le site garde ce qu’il a déjà et n’ajoute que le nouveau.</p><label class="depot-z">${icone('liste')}<b>Choisir le fichier</b><span>Excel (.xlsx), CSV, HTML ou texte avec des liens YouTube</span><input type="file" id="nf" accept=".xlsx,.xls,.csv,.tsv,.html,.htm,.json,.txt"></label><div id="ni" aria-live="polite"></div></section>
<h2>Ajoutées <small id="nn"></small></h2><div class="lis" id="nl"></div>`;
    let n = 20;
    const tracer = () => { const L = V.filter(v => v.ajout).sort((a, b) => (b.d || '').split('/').reverse().join('').localeCompare((a.d || '').split('/').reverse().join(''))); $('#nn').textContent = L.length ? nombre(L.length) : ''; $('#nl').innerHTML = L.slice(0, n).map(v => ligne(v, v.retrait ? '<button data-rem>Remettre</button>' : '<button data-mas>Masquer</button>')).join('') + (L.length > n ? '<button data-pl>Afficher plus</button>' : '') || '<p class="rien">Rien de nouveau pour le moment.</p>'; };
    tracer();
    let avant = 0;
    const etat = async () => {
      const O = (await getDoc(doc(db, 'settings', 'outil')).catch(() => null))?.data(), t = $('#nt'); if (!t) return false;
      const vivant = O && Date.now() - O.t < 20 * 6e4, veut = +CFG.chercheLe || 0, q = x => new Date(x).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
      t.innerHTML = !O ? 'Le programme n’est pas encore installé. Ouvrez l’onglet Téléchargements pour l’installer.' : !O.v ? 'Votre PC a encore l’ancien programme. Éteignez puis rallumez ce PC : il se met à jour tout seul.' : veut > (O.rt || 0) ? (vivant ? '<b class="marche">Recherche demandée.</b> Le PC la fait après la vidéo en cours, en quelques minutes.' : '<b>Recherche demandée.</b> Allumez le PC où le programme est installé.') : O.rt ? (O.re ? `La recherche du ${q(O.rt)} n’a pas abouti : ${esc(O.re)}` : `<b>${nombre(O.rn || 0)} nouvelle${O.rn > 1 ? 's' : ''} vidéo${O.rn > 1 ? 's' : ''}</b> à la recherche du ${q(O.rt)}.`) : 'Le PC fera sa première recherche dans un moment.';
      if (avant && O?.rt > avant) { await charger(true); if ($('#nl')) tracer(); }
      avant = O?.rt || 0; return true;
    };
    await etat(); const suivi = setInterval(async () => { if (!$('#nt') || !await etat()) clearInterval(suivi); }, 15000);
    $('#nf').onchange = essai(async e => {
      const f = e.target.files[0], Z = $('#ni'); e.target.value = ''; if (!f) return;
      Z.innerHTML = '<p>Lecture de la liste…</p>';
      let L; try { L = await lireListe(f); } catch (x) { Z.innerHTML = ''; throw x; }
      const S = new Set(V.map(v => v.id)), N = L.filter(x => !S.has(x.id)), sansTitre = N.filter(x => !x.t), T = N.filter(x => x.t).map(x => ({ ...x, u: x.oui || citeURHC([x.t, x.c, x.plus].join(' ')) ? 1 : 0 })), O = T.filter(x => x.u), A = T.filter(x => !x.u), s = k => k > 1 ? 's' : '';
      if (!L.length) { Z.innerHTML = '<p><b>Aucune vidéo YouTube dans ce fichier.</b> Il faut une colonne avec les liens ou les identifiants.</p>'; return; }
      Z.innerHTML = `<div class="chiffres"><span><b>${nombre(L.length)}</b><span>dans la liste</span></span><span><b>${nombre(L.length - N.length)}</b><span>déjà sur le site</span></span><span><b>${nombre(N.length)}</b><span>nouvelle${s(N.length)}</span></span></div>${N.length ? '' : '<p><b>Tout est déjà là.</b></p>'}${sansTitre.length ? `<p class="doux">${sansTitre.length} sans titre : elles ne peuvent pas être ajoutées.</p>` : ''}<div class="rang">${O.length ? `<button class="plein" data-aj="u">Ajouter ${O.length > 1 ? `les ${nombre(O.length)}` : 'celle'} qui cite${O.length > 1 ? 'nt' : ''} l’URHC</button>` : ''}${A.length ? `<button data-aj="a">Ajouter ${O.length ? 'aussi ' : ''}${A.length > 1 ? `les ${nombre(A.length)} autres` : 'l’autre'}</button>` : ''}</div><div class="lis">${[...O, ...A].slice(0, 12).map(x => ligne(x, x.u ? '' : '<small>ne cite pas l’URHC</small>')).join('')}</div>`;
      Z.onclick = essai(async y => {
        const b = y.target.closest('[data-aj]'); if (!b) return;
        b.disabled = true; const P = b.dataset.aj === 'u' ? O : A;
        try { await ajouter(P); } catch (x) { b.disabled = false; throw x; }
        b.remove(); dire(`${nombre(P.length)} vidéo${s(P.length)} ajoutée${s(P.length)}.`); await charger(true); if ($('#nl')) tracer();
      });
    });
    B.onclick = essai(async e => {
      if (e.target.closest('[data-cher]')) { await regler({ chercheLe: Date.now() }, 'C’est demandé à votre PC.'); return void await etat(); }
      if (e.target.matches('[data-pl]')) { n += 50; return tracer(); }
      const m = e.target.matches('[data-mas]'), v = (m || e.target.matches('[data-rem]')) && V.find(x => x.id === e.target.closest('.li').dataset.id);
      if (v) { await ranger([v], m ? 'masquee' : ''); tracer(); dire(m ? 'Masquée.' : 'De nouveau en ligne.'); }
    });
  },

  /* Le montant reste ici, dans une fiche que seul l'administrateur peut lire. Le site ne reçoit que les noms, les photos et l'ordre. */
  async partenaires() {
    const L = (await liste('partenaires')).sort((a, b) => (+b.montant || 0) - (+a.montant || 0) || a.date - b.date);
    const fc = (x = {}) => `<label>Nom<input name="nom" required maxlength="80" value="${esc(x.nom || '')}"></label><label>Photo${x.photo ? ' (laissez vide pour garder celle-ci)' : ' (facultatif)'}<input type="file" name="f" accept="image/*"></label><label>Somme donnée, en francs<input name="montant" inputmode="numeric" pattern="[0-9 .]*" title="Écrivez la somme en chiffres" maxlength="15" value="${x.montant ? nombre1(x.montant) : ''}"></label>`, nombre1 = n => (+n).toLocaleString('fr-FR').replace(/\s/g, ' ');
    const total = L.reduce((a, x) => a + (+x.montant || 0), 0);
    B.innerHTML = `<h1>Partenaires</h1><p>Ils s’affichent sur la page « Partenaires », de celui qui a le plus donné à celui qui a le moins donné. <b>Personne ne voit les sommes sur le site.</b></p><form class="form" id="pa">${fc()}<button class="plein">Ajouter ce partenaire</button></form><h2>Dans l’ordre du site (${L.length})</h2>${total ? `<p class="doux">Total : ${nombre1(total)} F</p>` : ''}<div class="lis">${L.map((x, i) => `<div class="li" data-id="${x._}">${x.photo ? `<img loading="lazy" width="63" height="63" class="tete-p" src="${esc(x.photo)}" alt="">` : '<i class="vide tete-p"></i>'}<span><b>${i + 1}. ${esc(x.nom)}</b><small>${x.montant ? nombre1(x.montant) + ' F' : 'Somme non écrite'}</small></span><div class="li-a"><button data-plus>Ajouter une somme</button><button data-mod>${icone('modifier')} Modifier</button><button class="rond" data-sup aria-label="Supprimer">${icone('corbeille')}</button></div></div>`).join('') || '<p class="rien">Aucun partenaire pour le moment.</p>'}</div>`;
    const publier = async () => { const P = (await liste('partenaires')).sort((a, b) => (+b.montant || 0) - (+a.montant || 0) || a.date - b.date); await setDoc(doc(db, 'settings', 'partenaires'), { L: P.map(x => ({ n: x.nom, i: x.photo || '' })) }); };
    const chiffre = t => +String(t).replace(/\D/g, '') || 0;
    const garder = async (f, x) => { const o = { nom: f.nom.value.trim(), montant: chiffre(f.montant.value), photo: x?.photo || '', date: x?.date || Date.now() }, i = f.f.files[0]; if (i) o.photo = (await televerser(await reduire(i))).url; x ? await updateDoc(doc(db, 'partenaires', x._), o) : await addDoc(collection(db, 'partenaires'), o); await publier(); };
    $('#pa').onsubmit = essai(async e => { e.preventDefault(); const b = $('.plein', e.target); b.disabled = true; try { await garder(e.target); dire('Partenaire ajouté.'); VUE.partenaires(); } finally { b.disabled = false; } });
    B.onclick = essai(async e => {
      const x = L.find(y => y._ === e.target.closest('.li')?.dataset.id); if (!x) return;
      if (e.target.closest('[data-sup]')) { if (!await confirmer('Retirer ce partenaire ?', x.nom, 'Retirer')) return; await deleteDoc(doc(db, 'partenaires', x._)); await publier(); return VUE.partenaires(); }
      const plus = e.target.closest('[data-plus]'); if (!plus && !e.target.closest('[data-mod]')) return;
      const d = feuille(plus ? `<h2>${esc(x.nom)}</h2><form class="form"><label>Nouvelle somme donnée, en francs<input name="montant" inputmode="numeric" required maxlength="15"></label><button class="plein">Ajouter</button></form>` : `<h2>Modifier</h2><form class="form">${fc(x)}<button class="plein">Enregistrer</button></form>`);
      $('form', d).onsubmit = essai(async y => { y.preventDefault(); const f = y.target, b = $('.plein', f); b.disabled = true; try { if (plus) { await updateDoc(doc(db, 'partenaires', x._), { montant: (+x.montant || 0) + chiffre(f.montant.value) }); await publier(); } else await garder(f, x); d.close(); dire('Enregistré.'); VUE.partenaires(); } finally { b.disabled = false; } });
    });
  },

  async accueil() {
    await charger();
    B.innerHTML = `<h1>Accueil et Médias</h1><p>Les vidéos « À l’affiche » de l’accueil, et celles mises en avant dans Médias. À côté, chaque personne reçoit « Pour vous » : des vidéos proches de ce qu’elle aime, différentes à chaque visite.</p><div class="puces"><button data-o="home" aria-pressed="true">Page d’accueil</button><button data-o="med" aria-pressed="false">Page Médias</button></div><div class="rang"><label class="nbr">Nombre <input id="hn" type="number" min="1" max="100"></label><label class="nbr">Tirer parmi <select id="ht"><option value="">celles qui citent l’URHC</option><option value="toutes">toutes les vidéos</option></select></label><button id="h">${icone('hasard')} Tirer au hasard</button><button id="z">Tout retirer</button><button class="plein" id="s">Enregistrer</button></div><p class="doux" id="n"></p><div class="lis haut" id="l"></div><h2>Ajouter une vidéo</h2><input type="search" id="q" placeholder="Chercher une vidéo à ajouter"><div class="rang"><button id="at" hidden></button></div><div class="lis haut" id="a"></div>`;
    let o = 'home', H = [], R = [];
    $('#ht').value = CFG.tirage || ''; $('#ht').onchange = essai(e => regler({ tirage: e.target.value, maj: Date.now() }, 'C’est noté, pour l’accueil, Médias et la TV.'));
    $('#at').onclick = () => { H.push(...R.slice(0, 100).map(v => v.id)); tracer(); };
    const tracer = () => { $('#n').textContent = H.length ? H.length + ' vidéos choisies' : 'Aucun choix : « Pour vous » seulement'; $('#l').innerHTML = H.map(i => ligne(V.find(v => v.id === i) || { id: i, t: i }, `<button class="rond" data-m="-1" aria-label="Monter">${icone('haut')}</button><button class="rond" data-m="1" aria-label="Descendre">${icone('bas')}</button><button class="rond" data-m="0" aria-label="Retirer">${icone('corbeille')}</button>`)).join(''); const q = $('#q').value.trim(); R = V.filter(v => visible(v) && !H.includes(v.id) && (q ? correspond(v, q) : enVue(v))); $('#at').hidden = !q || !R.length; $('#at').textContent = `Ajouter les ${Math.min(R.length, 100)} vidéos trouvées`; $('#a').innerHTML = R.slice(0, 30).map(v => ligne(v, '<button data-add>Ajouter</button>')).join(''); };
    const prendre = () => { H = [...(CFG[o + 'Ids'] || [])]; $('#hn').value = CFG[o + 'N'] || 10; tracer(); };
    prendre(); $('#q').oninput = tracer;
    B.onclick = e => {
      const b = e.target.closest('[data-o]'), i = e.target.closest('.li')?.dataset.id, m = e.target.closest('[data-m]')?.dataset.m;
      if (b) { o = b.dataset.o; $$('[data-o]', B).forEach(x => x.setAttribute('aria-pressed', x === b)); return prendre(); }
      if (m !== undefined) { const k = H.indexOf(i); H.splice(k, 1); if (m !== '0') H.splice(Math.max(0, k + +m), 0, i); tracer(); }
      if (e.target.matches('[data-add]')) { H.push(i); tracer(); }
    };
    $('#h').onclick = () => { H = melanger(V.filter(v => visible(v) && enVue(v))).slice(0, +$('#hn').value || 10).map(v => v.id); tracer(); }; $('#z').onclick = () => { H = []; tracer(); };
    $('#s').onclick = essai(() => regler({ [o + 'Ids']: H, [o + 'N']: +$('#hn').value || 10 }));
  },

  async actus() {
    const L = (await liste('actus')).sort((a, b) => b.date - a.date);
    B.innerHTML = `<h1>Actualités</h1><form id="af" class="form"><label>Titre<input name="titre" required maxlength="150"></label><label>Date ou heure de l’événement (facultatif)<input name="quand" maxlength="80"></label><label>Texte<textarea name="texte" rows="5" required></textarea></label><label>Image (facultatif)<input type="file" accept="image/*" id="ai"></label><label>Lien (facultatif)<input name="lien" type="url"></label><button class="plein">Publier</button></form><h2>Déjà publiées</h2><div class="lis">${L.map(x => `<div class="li sans-i" data-x="${x._}"><span><b>${esc(x.titre)}</b><small>${esc(x.quand || quand(x.date))}</small></span><div class="li-a"><button class="rond" data-sup aria-label="Supprimer">${icone('corbeille')}</button></div></div>`).join('') || '<p class="rien">Aucune actualité.</p>'}</div>`;
    $('#af').onsubmit = essai(async e => { e.preventDefault(); const b = $('button', e.target); b.disabled = true; try { const d = Object.fromEntries(new FormData(e.target)), i = $('#ai').files[0]; if (i) d.image = (await televerser(i)).url; await addDoc(collection(db, 'actus'), { ...d, date: Date.now() }); dire('Publié.'); VUE.actus(); } finally { b.disabled = false; } });
    B.onclick = essai(async e => { if (!e.target.closest('[data-sup]')) return; const x = e.target.closest('.li'); if (await confirmer('Supprimer cette actualité ?', $('b', x).textContent, 'Supprimer')) { await deleteDoc(doc(db, 'actus', x.dataset.x)); VUE.actus(); } });
  },

  async messages() {
    const [T, M, Z, P] = await Promise.all(['temoignages', 'membres', 'messages', 'propositions'].map(c => liste(c))), N = Z.filter(x => !estSoutien(x) && x.nom !== 'Demande');
    const bl = (c, x, t, p, a) => `<div class="li sans-i" data-c="${c}" data-x="${x._}"><span><b>${t}</b><small>${quand(x.date)}${x.email ? ', ' + esc(x.email) : ''}${x.tel ? ', ' + esc(x.tel) : ''}</small><p>${p}</p></span><div class="li-a">${a}<button class="rond" data-sup aria-label="Supprimer">${icone('corbeille')}</button></div></div>`;
    const s = (t, L) => `<h2>${t}</h2><div class="lis">${L.join('') || '<p class="rien">Rien à traiter.</p>'}</div>`, tri = L => L.sort((a, b) => b.date - a.date);
    B.innerHTML = '<h1>Boîte de réception</h1>' + s('Contenus proposés', tri(P).map(x => { const pub = !x.kind || /^(Actu|Témoignage)/.test(x.kind); return bl('propositions', x, esc(x.t || x.titre), `${esc(x.kind || 'Vidéo ou audio')}. ${esc([x.cat, x.g, x.p, x.o, x.quand, x.texte].filter(Boolean).join(', '))}${/^https:/.test(x.url || '') ? ` <a href="${esc(x.url)}" target="_blank" rel="noopener">Voir le fichier</a>` : ''}`, pub ? '<button class="plein" data-pub>Publier</button>' : ''); }))
      + s('Messages et signalements', tri(N).map(x => bl('messages', x, esc(x.nom), esc(x.message) + (x.video ? `<br><small>${esc(titre(x.video))}</small>` : ''), x.video && x.nom === 'Signalement' ? '<button data-cache>Masquer la vidéo</button>' : '')))
      + s('Témoignages', tri(T).map(x => bl('temoignages', x, esc(x.nom), esc(x.texte), x.approved ? '<small>En ligne</small>' : '<button class="plein" data-app>Publier</button>')))
      + s('Fondation', tri(M).map(x => bl('membres', x, esc(x.nom), esc(x.message), '')));
    B.onclick = essai(async e => {
      const l = e.target.closest('[data-x]'); if (!l) return; const { c, x } = l.dataset, r = doc(db, c, x);
      if (e.target.closest('[data-sup]')) { if (!await confirmer('Supprimer définitivement ?', $('b', l).textContent, 'Supprimer')) return; await deleteDoc(r); }
      else if (e.target.matches('[data-app]')) await updateDoc(r, { approved: true });
      else if (e.target.matches('[data-cache]')) { await ranger([{ id: N.find(y => y._ === x).video }], 'masquee'); return dire('Vidéo masquée.'); }
      else if (e.target.matches('[data-pub]')) {
        e.target.disabled = true; const y = P.find(z => z._ === x);
        if (y.kind === 'Témoignage') await addDoc(collection(db, 'temoignages'), { nom: y.titre, texte: y.texte, approved: true, date: Date.now() });
        else if (y.kind) await addDoc(collection(db, 'actus'), { titre: y.titre, texte: y.texte, quand: y.quand || '', lien: '', date: Date.now() });
        else { dire('Préparation des versions…'); await setDoc(doc(db, 'videos', 'c' + x), { t: y.t, cat: y.cat || 'Autres', g: y.g || '', p: y.p || '', o: y.o || '', url: y.url, s: y.s || 0, c: 'URHC', u: 1, d: aujourdhui(), ...await versions(y.url) }); await regler({ maj: Date.now() }, ''); }
        await deleteDoc(r); dire('Publié.');
      } else return;
      VUE.messages();
    });
  },

  async textes() {
    const K = { accroche: 'Phrase d’accueil', horaires: 'Rendez-vous, un par ligne', histoire: 'Histoire', nom1: 'Nom du fondateur', nom2: 'Nom du successeur', resp: 'Responsables, un par ligne : Nom | Fonction', fondation: 'Présentation de la Fondation', apropos: 'Page À propos d’URHCFocus', merci: 'Phrase de la page Partenaires', contact: 'Coordonnées', soutien: 'Phrase de la page Soutenir' }, P = { logo: 'Logo de l’Église', f1: 'Photo du fondateur', s1: 'Photo du successeur', comite: 'Photo du comité' };
    B.innerHTML = `<h1>Textes et photos</h1><p>Un champ vide garde le texte d’origine.</p><form class="form" id="tf">${Object.entries(K).map(([k, l]) => `<label>${l}<textarea name="${k}" rows="${['nom1', 'nom2', 'accroche'].includes(k) ? 2 : 5}">${esc(CFG[k] || '')}</textarea></label>`).join('')}${Object.entries(P).map(([k, l]) => `<label>${l}<input type="file" accept="image/*" data-p="${k}"></label>`).join('')}<button class="plein">Enregistrer</button></form>`;
    $('#tf').onsubmit = essai(async e => { e.preventDefault(); const b = $('.plein', e.target); b.disabled = true; try { const d = Object.fromEntries(new FormData(e.target)); for (const i of $$('[data-p]', e.target)) if (i.files[0]) d[i.dataset.p] = (await televerser(i.files[0])).url; await regler(d); } finally { b.disabled = false; } });
  },

  async chaines() {
    await charger();
    B.innerHTML = '<h1>Chaînes et mots retirés</h1><p>Ici, on retire d’un coup toute une chaîne, ou toutes les vidéos qui ont un mot dans leur titre. Tout se remet en ligne d’un toucher.</p><h2>Retirer un mot</h2><form class="form" id="mf"><label>Un nom ou un groupe de mots<input name="mot" required minlength="2" maxlength="80"></label><p class="doux" id="mn"></p><button class="plein">Masquer ces vidéos</button></form><div class="puces" id="ml"></div><h2>Retirer une chaîne</h2><input type="search" id="q" placeholder="Chercher une chaîne"><div class="lis" id="l"></div>';
    const C = Object.entries(V.reduce((a, v) => { const c = a[v.c] ??= { n: 0, u: 0 }; c.n++; c.u += v.u ? 1 : 0; return a; }, {})).sort((a, b) => b[1].n - a[1].n);
    const W = () => CFG.hiddenMots || [], ch = $('#mf').mot;
    const tracer = () => {
      const q = norm($('#q').value), H = CFG.hiddenCh || [];
      $('#ml').innerHTML = W().map(w => `<button data-w="${esc(w)}">${esc(w)} (${V.filter(v => contient(v.t, w)).length}) ${icone('fermer')}</button>`).join('') || '<p class="rien">Aucun mot retiré.</p>';
      $('#l').innerHTML = C.filter(([k]) => norm(k).includes(q)).sort((a, b) => H.includes(b[0]) - H.includes(a[0])).map(([k, c]) => `<div class="li sans-i" data-c="${esc(k)}"><span><b>${esc(k)}</b><small>${c.n} vidéo${c.n > 1 ? 's' : ''}, dont ${c.u} citant l’URHC${H.includes(k) ? ', <b>masquée</b>' : ''}</small></span><div class="li-a"><button>${H.includes(k) ? 'Rétablir' : 'Masquer'}</button></div></div>`).join('');
    };
    tracer(); $('#q').oninput = tracer;
    ch.oninput = () => { const k = ch.value.trim().length > 1 ? V.filter(v => contient(v.t, ch.value)).length : 0; $('#mn').textContent = ch.value.trim() ? `${k} vidéo${k > 1 ? 's' : ''} avec ce mot` : ''; };
    $('#mf').onsubmit = essai(async e => { e.preventDefault(); await regler({ hiddenMots: [...new Set([...W(), ch.value.trim()])], maj: Date.now() }, 'C’est masqué.'); ch.value = ''; $('#mn').textContent = ''; tracer(); });
    $('#ml').onclick = essai(async e => { const w = e.target.closest('[data-w]')?.dataset.w; if (!w) return; await regler({ hiddenMots: W().filter(x => x !== w), maj: Date.now() }, 'Ces vidéos sont de nouveau en ligne.'); tracer(); });
    $('#l').onclick = essai(async e => { if (e.target.tagName !== 'BUTTON') return; const c = e.target.closest('.li').dataset.c, H = CFG.hiddenCh || []; await regler({ hiddenCh: H.includes(c) ? H.filter(x => x !== c) : [...H, c], maj: Date.now() }); tracer(); });
  },

  async guide() {
    const G = [
      ['Ouvrir les téléchargements à quelqu’un', 'don', 'soutiens', ['La personne soutient l’œuvre et laisse son numéro WhatsApp.', 'Son numéro apparaît dans « À valider ».', 'Touchez « Valider le numéro ». C’est tout.']],
['Préparer les vidéos pour le téléchargement', 'hors', 'fichiers', ['Sur votre PC, touchez « Installer le programme ». Une seule fois.', 'Ouvrez le fichier reçu et attendez « TOUT MARCHE ».', 'Le PC travaille seul tant qu’il est allumé. Il reprend où il s’est arrêté.']],
      ['Préparer une seule vidéo', 'video', 'fichiers', ['Dans « Vidéos à préparer », choisissez « Seulement celles que je choisis ».', 'Cherchez la vidéo dans la liste et touchez « Préparer ».', 'Le PC la prépare dans la minute qui suit, si le programme est installé et le PC allumé.']],
      ['Retirer beaucoup de vidéos d’un coup', 'corbeille', 'videos', ['Écrivez un nom ou un groupe de mots.', 'Cochez « Tout cocher », ou seulement celles que vous voulez.', 'Touchez « Masquer » ou « Supprimer ».']],
      ['Retirer une chaîne entière', 'chaine', 'chaines', ['Cherchez le nom de la chaîne.', 'Touchez « Masquer ». Touchez « Rétablir » pour la remettre.']],
      ['Lancer un direct', 'direct', 'tv', ['Commencez le direct sur YouTube ou Facebook, puis copiez son lien.', 'Collez-le dans « Lancer un direct » et touchez « Essayer ».', 'Si l’image arrive, touchez « Lancer le direct ».', 'À la fin, touchez « Arrêter le direct ».']],
      ['Annoncer une convention à l’avance', 'horloge', 'tv', ['Écrivez le nom de la convention et collez le lien.', 'Choisissez le jour et l’heure.', 'Le direct est annoncé sur le site, puis il commence tout seul.']],
      ['Brancher notre chaîne de télévision', 'tv', 'tv', ['Demandez l’adresse du signal au technicien de la chaîne.', 'Collez-la dans « Brancher notre chaîne de télévision » et touchez « Essayer ».', 'Touchez « Brancher ».']],
      ['Choisir ce qui passe à la TV', 'liste', 'tv', ['Touchez « Programme de vidéos ».', 'Cherchez des vidéos et ajoutez-les, ou touchez « Choix automatique ».', 'Touchez « Enregistrer le programme ».']],
      ['Choisir les vidéos des pages', 'accueil', 'accueil', ['Choisissez « Page d’accueil » ou « Page Médias ».', 'Ajoutez vos vidéos, ou laissez vide : chacun verra alors des vidéos selon ses goûts.', 'Touchez « Enregistrer ».']],
      ['Ajouter les nouvelles vidéos', 'plus', 'nouvelles', ['Touchez « Chercher maintenant » : votre PC cherche sur YouTube.', 'Ou choisissez votre fichier Excel.', 'Le site dit combien sont nouvelles et les ajoute.']],
      ['Afficher un partenaire', 'coeur', 'partenaires', ['Écrivez son nom, ajoutez sa photo et la somme donnée.', 'La somme décide de sa place. Personne ne la voit sur le site.']],
      ['Classer des vidéos', 'liste', 'videos', ['Cherchez et cochez les vidéos.', 'Touchez « Classer », puis écrivez le type, le groupe ou la paroisse.', 'Cela s’affiche alors sous le titre.']],
      ['Publier une actualité', 'actus', 'actus', ['Écrivez le titre et le texte.', 'Ajoutez une image si vous en avez une, puis publiez.']]
    ];
    B.innerHTML = `<h1>Guide</h1><p>Touchez ce que vous voulez faire.</p><div class="guide-a">${G.map(([t, i, o, E]) => `<details><summary>${icone(i)} ${t}</summary><div><ol>${E.map(x => `<li>${x}</li>`).join('')}</ol><a class="btn plein" href="#${o}">Y aller</a></div></details>`).join('')}</div>`;
  }
};

/* Importer un dossier : chaque fichier rejoint sa vidéo, puis part en ligne, l'un après l'autre. */
let enImport = false;
addEventListener('beforeunload', e => { if (enImport) e.preventDefault(); });
async function importer(F, apres) {
  const Z = $('#imp'), SON = /\.(mp3|m4a|aac|ogg|opus|wav)$/i, M = new Map(), inconnus = [], lourds = [];
  F = F.filter(f => /\.(mp4|m4v|mov|webm|mkv|mp3|m4a|aac|ogg|opus|wav)$/i.test(f.name));
  for (const f of F) {
    if (f.size > 1e8) { lourds.push(f.name); continue; }
    const v = retrouver(f.name, V);
    if (!v) { inconnus.push(f.name); continue; }
    const x = M.get(v.id) || M.set(v.id, { v }).get(v.id); x[SON.test(f.name) ? 'audio' : 'video'] = f;
  }
  const L = [...M.values()].filter(x => (x.video && !x.v.url) || (x.audio && !x.v.audio)), deja = M.size - L.length;
  const det = (t, N) => N.length ? `<details><summary>${t} (${N.length})</summary><p>${N.map(esc).join('<br>')}</p></details>` : '';
  Z.innerHTML = `<p><b>${L.length} vidéo${L.length > 1 ? 's' : ''} à mettre en ligne</b>${deja ? `, ${deja} déjà en ligne` : ''}.</p>${det('Plus de 100 Mo : trop lourdes pour l’espace gratuit, prenez une qualité plus basse', lourds)}${det('Pas trouvées dans le catalogue : ajoutez-les dans l’onglet Vidéos', inconnus)}${L.length ? '<progress max="1" value="0"></progress><p class="doux" id="im" aria-live="polite"></p><div class="rang"><button class="plein" data-go>Mettre en ligne</button><button data-stop hidden>Arrêter</button></div>' : ''}`;
  if (!L.length) return;
  const go = $('[data-go]', Z), stop = $('[data-stop]', Z), b = $('progress', Z), mot = $('#im'); let arret = false;
  stop.onclick = () => { arret = true; mot.textContent = 'Arrêt après la vidéo en cours…'; };
  go.onclick = async () => {
    go.hidden = true; stop.hidden = false; enImport = true;
    const veille = await navigator.wakeLock?.request('screen').catch(() => null), rates = []; let faits = 0;
    for (const [i, { v, video, audio }] of L.entries()) {
      if (arret) break;
      try {
        const o = { poids: +v.poids || 0 }, envoi = async f => { let r; for (let k = 1; !r; k++) try { r = await televerser(f, p => { b.value = (i + p) / L.length; if (!arret) mot.textContent = `${i + 1} sur ${L.length} : ${v.t.slice(0, 70)}, ${Math.round(p * 100)} % de ${poids(f.size)}`; }); } catch (e) { if (k > 2 || arret) throw e; mot.textContent = 'La connexion a coupé. Nouvel essai…'; await new Promise(x => setTimeout(x, 3000 * k)); } o.poids += f.size; return r; };
        if (video && !v.url) { const r = await envoi(video); o.url = r.url; if (r.s && !v.s) o.s = r.s; }
        if (audio && !v.audio) o.audio = (await envoi(audio)).url;
        if (o.url && !o.audio && !v.audio) Object.assign(o, await versions(o.url));
        await attribuer(v, o); faits++;
      } catch (e) { rates.push(`${v.t} : ${e.message}`); }
    }
    enImport = false; veille?.release?.(); stop.hidden = true; b.value = 1;
    mot.innerHTML = `<b>${faits} vidéo${faits > 1 ? 's' : ''} en ligne.</b>${rates.length ? ' Pour les autres, choisissez-les de nouveau : l’envoi reprend où il s’est arrêté.' : ''}`;
    if (rates.length) Z.insertAdjacentHTML('beforeend', det('Pas envoyées', rates));
    apres();
  };
}
/* Les nouvelles vidéos rejoignent le catalogue dans une seule fiche : le site reste rapide. */
async function ajouter(P) {
  const r = doc(db, 'settings', 'ajouts'), deja = (await getDoc(r)).data() || {}, N = {};
  for (const x of P) { const c = classer(x.t + ' ' + x.sub), k = TYPES.find(t => norm(t) === norm(x.cat).replace(/s$/, '') || norm(t) === norm(x.cat)); N[x.id] = plierAjout({ ...c, ...(k && k !== 'Autres' && { cat: k }), t: propre(x.t).slice(0, 180), c: x.c || 'YouTube', d: x.d || aujourdhui(), s: x.s, n: x.n, l: x.l, u: x.u }); }
  if (JSON.stringify({ ...deja, ...N }).length > 9e5) throw Error('cette liste est trop longue pour être ajoutée d’un coup. Gardez seulement celles qui citent l’URHC.');
  await setDoc(r, N, { merge: true }); await regler({ maj: Date.now() }, '');
}
/* Une photo de téléphone est réduite avant l'envoi. */
async function reduire(f) {
  try { const i = await createImageBitmap(f), k = Math.min(1, 900 / Math.max(i.width, i.height)), c = Object.assign(document.createElement('canvas'), { width: i.width * k, height: i.height * k }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return new File([await new Promise(ok => c.toBlob(ok, 'image/jpeg', .86))], 'photo.jpg', { type: 'image/jpeg' }); } catch { return f; }
}
/* Les vidéos choisies à la main passent en premier dans le programme. Celles déjà prêtes quittent la liste. */
async function choisirPrep(ids, retirer) {
  const A = (CFG.recupIds || []).filter(i => !ids.includes(i)), N = retirer ? A : [...A, ...ids];
  await regler({ recupIds: N }, retirer ? 'Retirée de la liste.' : ids.length > 1 ? `${nombre(ids.length)} vidéos seront préparées en premier.` : 'Elle sera préparée en premier.');
}
/* Le fichier d'installation est préparé ici avec l'accès de l'administrateur : il n'a rien à taper. */
async function installerOutil() {
  const passe = (await compte()).passe(), r = await fetch('URHCFocus-videos.bat', { cache: 'no-store' });
  if (!r.ok) throw Error('le programme n’est pas dans le dépôt.');
  if (!/^[\w.=-]{20,4000}$/.test(passe)) throw Error('reconnectez-vous, puis recommencez.');
  const t = (await r.text()).replace(/\r?\n/g, '\r\n').replace('set "URHC_ENTREE="', () => `set "URHC_ENTREE=${passe}"`);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/octet-stream' })); a.download = 'URHCFocus-videos.bat'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  dire('Ouvrez maintenant le fichier reçu.');
}
async function attribuer(v, o) {
  const f = Object.fromEntries(['t', 'c', 'd', 's', 'cat', 'g', 'p', 'o', 'u'].filter(k => v[k] !== undefined).map(k => [k, v[k]]));
  Object.assign(v, o);
  if (/^[\w-]{11}$/.test(v.id)) await setDoc(doc(db, 'settings', 'prets'), { [v.id]: plier(v) }, { merge: true });
  else { await setDoc(doc(db, 'videos', v.id), { ...f, ...o }, { merge: true }); await regler({ maj: Date.now() }, ''); }
  if (v.dem) { for (const x of await liste('messages', where('video', '==', v.id))) if (x.nom === 'Demande') await deleteDoc(doc(db, 'messages', x._)); v.dem = 0; }
}

const TYPES = ['Adoration', 'Animation', 'Autres', 'Chants', 'Convention', 'Louange', 'Prédication', 'Témoignage'];
const champs = v => `<label>Type<input name="cat" list="dcat" value="${esc(v.cat)}"></label><label>Groupe<input name="g" list="dg" value="${esc(v.g)}"></label><label>Paroisse<input name="p" list="dp" value="${esc(v.p)}"></label><label>Prédicateur<input name="o" list="do" value="${esc(v.o)}"></label>`;
const listes = () => ['cat', 'g', 'p', 'o'].map(k => `<datalist id="d${k}">${[...new Set([...(k === 'cat' ? TYPES : []), ...V.filter(v => v.u).map(v => v[k])].filter(Boolean))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>`).join('');

async function envoyer(x, barre, mot) {
  if (x.size > 1e8) throw Error('fichier trop lourd, 100 Mo au maximum.');
  barre.hidden = false;
  try {
    const r = await televerser(x, p => { barre.value = p; mot.textContent = `Envoi : ${Math.round(p * 100)} % de ${poids(x.size)}`; });
    mot.textContent = 'Préparation de la version légère et de l’audio…';
    const d = { url: r.url, poids: x.size, ...await versions(r.url) };
    if (r.s) d.s = r.s;
    return d;
  } finally { barre.hidden = true; }
}

/* Rattacher l'enregistrement de l'Église à une vidéo déjà listée. */
function attacher(v, apres) {
  const d = feuille(`<h2>${esc(v.t)}</h2><form class="form"><label>Vidéo ou audio de l’Église (100 Mo au maximum)<input type="file" name="f" accept="video/*,audio/*"></label><label>Ou l’adresse d’un fichier déjà en ligne (MP4 ou MP3)<input name="u" type="url" placeholder="https://" value="${esc(v.url || '')}"></label><label>Adresse d’un fichier audio séparé (facultatif)<input name="a" type="url" placeholder="https://" value="${esc(v.audio || '')}"></label><p class="doux">N’ajoutez que les enregistrements de l’Église, ou ceux dont l’auteur est d’accord.</p><progress max="1" value="0" hidden></progress><p id="am" class="doux" aria-live="polite"></p><div class="rang"><button class="plein">Enregistrer</button>${aFichier(v) ? '<button type="button" data-ret>Retirer le fichier</button>' : ''}</div></form>`, { large: true });
  const f = $('form', d), fin = o => { Object.assign(v, o); d.close(); dire('Enregistré.'); apres(); };
  f.onsubmit = essai(async e => {
    e.preventDefault(); const x = f.f.files[0], b = $('.plein', f); let o;
    b.disabled = true;
    try {
      if (x) o = await envoyer(x, $('progress', f), $('#am', d));
      else {
        const u = f.u.value.trim(); if (!u && !f.a.value.trim()) return dire('Choisissez un fichier ou collez une adresse.');
        if (/youtu/.test(u)) return dire('Il faut le fichier lui-même. Un lien YouTube ne suffit pas.');
        $('#am', d).textContent = 'Vérification…'; o = { url: u, leger: '', audio: '', ...await versions(u) };
      }
      if (f.a.value.trim() && !(x && o.audio)) o.audio = f.a.value.trim();
      if (x && !o.leger) o.leger = ''; if (x && !o.audio) o.audio = '';
      if (v.s) delete o.s;
      await attribuer(v, o); fin(o);
    } finally { b.disabled = false; $('#am', d) && ($('#am', d).textContent = ''); }
  });
  if ($('[data-ret]', d)) $('[data-ret]', d).onclick = essai(async () => { const o = { url: '', leger: '', audio: '', poids: 0 }; await attribuer(v, o); fin(o); });
}

async function ouvrir() {
  const k = VUE[location.hash.slice(1)] ? location.hash.slice(1) : 'tableau';
  $$('#menu-a a').forEach(a => { const i = a.hash === '#' + k; a.classList.toggle('ici', i); if (i) a.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  const n = document.createElement('div'); n.id = 'vue'; n.innerHTML = '<p class="doux">Chargement…</p>'; B.replaceWith(n); B = n;
  scrollTo(0, 0);
  await essai(async () => { await reglages(true); await VUE[k](); })();
}

$('#menu-a').innerHTML = Object.entries(ONGLETS).map(([k, [i, n]]) => `<a href="#${k}">${icone(i)}${n}</a>`).join('');
B = $('#vue');
let api, entree = false;
addEventListener('error', e => { if (e.target.closest?.('.li')) e.target.style.visibility = 'hidden'; }, true);
const voir = () => {
  const ok = !!MOI && ADMINS.includes(MOI.uid);
  $('#entree').hidden = ok; $('#espace').hidden = !ok; $('#sortir').hidden = !MOI;
  if (MOI && !ok) $('#err').textContent = 'Ce compte n’est pas administrateur.';
  if (ok && !entree) { entree = true; ouvrir(); }
};
suivre(voir);
compte().then(a => { api = a; voir(); }).catch(() => $('#err').textContent = 'Connexion impossible. Vérifiez le réseau.');
addEventListener('hashchange', () => entree && ouvrir());
$('#login').onsubmit = async e => { e.preventDefault(); $('#err').textContent = ''; try { await api.entrer(e.target.em.value.trim(), e.target.pw.value); } catch { $('#err').textContent = 'E-mail ou mot de passe incorrect.'; } };
$('#oubli').onclick = async () => {
  const em = $('#login').em.value.trim(); if (!em) return $('#err').textContent = 'Écrivez d’abord votre e-mail, puis touchez de nouveau.';
  try { await api.oublier(em); $('#err').textContent = 'Un e-mail est parti pour changer le mot de passe. Regardez aussi dans les courriers indésirables.'; } catch { $('#err').textContent = 'Envoi impossible. Vérifiez l’e-mail et la connexion.'; }
};
$('#sortir').onclick = () => { entree = false; api.sortir(); };
