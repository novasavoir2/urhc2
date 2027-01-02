/* Sans connexion : téléchargements choisis, vidéos gardées après lecture, export.
   « media »     : ce que la personne a téléchargé. Reste jusqu'à ce qu'elle le retire.
   « vus-media » : ce qu'elle a regardé. Gardé tout seul, les plus anciens laissent la place. */
import { doc, getDoc } from './firebase.js';
import { db, lire, ecrire, dire, poids, feuille, icone, esc, $, $$ } from './base.js';
import { adresse, brut, aFichier, aVideo, deplier, trouver, vignette } from './donnees.js';
import { qualite } from './image.js';
import { peut, inviter, demander } from './soutien.js';

export const bus = new EventTarget();
const annoncer = (id, x) => bus.dispatchEvent(new CustomEvent('etat', { detail: { id, ...x } }));
const encours = new Map();
export const enCours = id => encours.get(id);
export const LIMITE = () => lire('limite', 500) * 1e6;

/* Anciennes versions du site : une entrée sans détail était une vidéo entière. */
const fiche = v => v && (v.dl || (v.url ? { video: { cle: v.url, taille: 0, date: 0 } } : {}));
export const garde = id => ({ ...lire('vus', {})[id]?.dl, ...fiche(lire('saved', {})[id]) });
export const telecharges = () => Object.values(lire('saved', {})).map(v => ({ ...v, dl: fiche(v) })).sort((a, b) => dateDe(b) - dateDe(a));
export const dejaVues = () => Object.values(lire('vus', {})).sort((a, b) => dateDe(b) - dateDe(a));
const dateDe = v => Math.max(0, ...Object.values(v.dl || {}).map(x => x.date || 0));

async function chercher(cle) {
  for (const c of ['media', 'vus-media']) { const r = await (await caches.open(c)).match(cle); if (r) return r; }
}

/* Où lire ce contenu ? Le fichier de l'appareil s'il existe, sinon l'adresse en ligne. */
export async function source(v, type) {
  const g = garde(v.id);
  for (const t of type === 'audio' ? ['audio', 'video'] : ['video']) {
    const x = g[t];
    if (!x) continue;
    const r = await chercher(x.cle).catch(() => null);
    if (r) return { src: URL.createObjectURL(await r.blob()), local: true };
  }
  return aFichier(v) ? { src: adresse(v, type, leger(v.id) ? 'leger' : ''), local: false } : null;
}
export const leger = id => qualite(id) === 'eco';

async function copier(url, cache, signal, suivi) {
  let r = await fetch(url, { signal });
  if (!r.ok) throw Error('introuvable');
  const total = +r.headers.get('content-length') || 0;
  let recu = 0;
  const compteur = new TransformStream({ transform(m, c) { recu += m.length; suivi?.(recu, total); c.enqueue(m); } });
  const type = r.headers.get('content-type') || 'video/mp4';
  await (await caches.open(cache)).put(url, new Response(r.body.pipeThrough(compteur), { headers: { 'content-type': type } }));
  if (total && recu < total) { await (await caches.open(cache)).delete(url); throw Error('coupure'); }
  return recu;
}

/* L'image suit le fichier, pour rester visible sans connexion. */
export const garderImage = async (v, cache) => { const u = vignette(v); if (!/^https:/.test(u)) return; try { const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) await (await caches.open(cache)).put(u, r); } catch { /* le logo la remplace */ } };
const taille = url => fetch(url, { method: 'HEAD' }).then(r => r.ok ? +r.headers.get('content-length') || 0 : 0).catch(() => 0);

/* Le choix de la qualité, avec le poids de chacune. Le même partout : télécharger ou exporter. */
function qualites(v) {
  const L = [];
  if (aVideo(v)) {
    L.push(['video', brut(v.url), v.leger ? 'Bonne qualité' : 'Vidéo', (v.h || 360) + 'p, belle image', 'video']);
    if (v.leger) L.push(['video', brut(v.leger), 'Économiser mes données', '240p, pour un petit téléphone', 'hors']);
  }
  L.push(['audio', adresse(v, 'audio'), 'Audio seulement', 'S’écoute écran éteint', 'casque']);
  return L;
}
function choisirFichier(titre, v, note, suite) {
  const L = qualites(v), g = garde(v.id), la = ([t, u]) => g[t] && brut(g[t].cle) === u;
  const d = feuille(`<h2>${titre}</h2><p class="doux">${esc(v.t)}</p><div class="choix">${L.map((x, k) => `<button data-k="${k}">${icone(x[4])}<span><b>${x[2]}</b><small>${la(x) ? 'Déjà sur votre appareil' : x[3]}</small></span><em data-p></em></button>`).join('')}</div>${note ? `<p class="doux petit">${note}</p>` : ''}`);
  L.forEach(([, u], k) => taille(u).then(o => { const e = $$('[data-p]', d)[k]; if (e) e.textContent = poids(o); }));
  $('.choix', d).onclick = e => { const b = e.target.closest('[data-k]'); if (b) { d.close(); suite(L[b.dataset.k][0], L[b.dataset.k][1]); } };
}
export function proposer(v) {
  if (!peut()) return inviter(() => proposer(v));
  if (!aFichier(v)) return preparer(v);
  choisirFichier('Télécharger', v, 'Le fichier reste dans URHCFocus, dans « Mes téléchargements », même sans connexion.', (t, u) => {
    const g = lire('saved', {})[v.id]?.dl || {};
    g[t] && brut(g[t].cle) === u ? dire('Déjà dans vos téléchargements.') : telecharger(v, t, u);
  });
}

/* ---------- Vidéos en préparation ----------
   Le fichier n'est pas encore chez nous : la demande part, l'administration ajoute le fichier,
   et le téléchargement se lance tout seul dès qu'il est prêt. */
export const attendues = () => Object.values(lire('voulues', {})).filter(x => x.type !== 'vus');
export function oublierAttente(id) { const m = lire('voulues', {}); delete m[id]; ecrire('voulues', m); annoncer(id, { fin: true }); }
export async function mettreEnAttente(v, type) {
  const m = lire('voulues', {});
  if (type === 'vus' && m[v.id]) return;
  m[v.id] = { v, type, date: Date.now() };
  /* Parmi les vidéos seulement regardées, on attend les 80 dernières. */
  for (const x of Object.values(m).filter(x => x.type === 'vus').sort((a, b) => b.date - a.date).slice(80)) delete m[x.v.id];
  ecrire('voulues', m);
  if (type !== 'vus') try { await demander(v); } catch { dire('La demande partira dès que la connexion revient.'); return; }
  annoncer(v.id, { fin: true }); guetter();
}
export function preparer(v, seul) {
  const deja = lire('voulues', {})[v.id], lancer = t => { mettreEnAttente(v, t); dire('C’est noté. Le téléchargement se lancera tout seul.', 'Voir', () => dispatchEvent(new CustomEvent('aller', { detail: 'bibliotheque.html' }))); };
  if (deja && deja.type !== 'vus') return dire('En préparation. Le téléchargement se lancera tout seul.');
  if (seul) return lancer(seul);
  const d = feuille(`<h2>Télécharger</h2><p class="doux">${esc(v.t)}</p><div class="choix"><button data-t="video">${icone('video')}<span><b>Bonne qualité</b><small>Belle image</small></span></button><button data-t="leger">${icone('hors')}<span><b>Économiser mes données</b><small>Pour un petit téléphone</small></span></button><button data-t="audio">${icone('casque')}<span><b>Audio seulement</b><small>S’écoute écran éteint</small></span></button></div><p class="doux petit">Cette vidéo passe d’abord en préparation. Elle arrivera toute seule dans « Mes téléchargements ».</p>`);
  $('.choix', d).onclick = e => { const b = e.target.closest('[data-t]'); if (b) { d.close(); lancer(b.dataset.t); } };
}
let guet, tours = 0;
export async function guetter() {
  clearTimeout(guet);
  const L = Object.values(lire('voulues', {}));
  if (!L.length) return;
  if (navigator.onLine && !document.hidden) {
    tours++;
    const P = (await getDoc(doc(db, 'settings', 'prets')).catch(() => null))?.data() || {};
    for (const { v, type } of L.sort((a, b) => (a.type === 'vus') - (b.type === 'vus') || b.date - a.date).filter(x => P[x.v.id] || x.type !== 'vus').slice(0, 12)) try {
      if (type !== 'vus' && !lire('dem', []).includes(v.id)) await demander(v);
      const x = P[v.id] ? deplier(P[v.id]) : (await trouver(v.id).catch(() => null));
      if (x?.indispo) { oublierAttente(v.id); if (type !== 'vus') dire('« ' + v.t.slice(0, 60) + ' » n’est plus disponible sur YouTube.'); continue; }
      if (!x || !aFichier(x)) continue;
      const y = { ...v, ...x, id: v.id, t: v.t, n: v.n, l: v.l }, t = type === 'audio' || !aVideo(y) ? 'audio' : 'video';
      oublierAttente(v.id);
      if (type === 'vus') await garderVue(y, t, adresse(y, t, t === 'video' && leger(v.id) ? 'leger' : '')); else if (peut()) telecharger(y, t, adresse(y, t, type === 'leger' ? 'leger' : ''));
    } catch { break; }
  }
  guet = setTimeout(guetter, tours < 20 ? 30e3 : 3e5);
}

const file = [];
let actif = false;
export function telecharger(v, type, url = adresse(v, type)) {
  if (encours.has(v.id)) return dire('Téléchargement déjà en cours.');
  const x = { v, type, url, part: 0, ctl: new AbortController() };
  encours.set(v.id, x);
  file.push(x);
  annoncer(v.id, { part: 0 });
  dire('Téléchargement lancé.', 'Voir', () => dispatchEvent(new CustomEvent('aller', { detail: 'bibliotheque.html' })));
  navigator.storage?.persist?.().catch(() => {});
  avancer();
}
async function avancer() {
  if (actif) return;
  const x = file.shift();
  if (!x) return;
  actif = true;
  const { v, type, url } = x;
  try {
    let dernier = 0;
    const o = await copier(url, 'media', x.ctl.signal, (r, t) => {
      x.recu = r; x.total = t; x.part = t ? r / t : 0;
      if (Date.now() - dernier > 250) { dernier = Date.now(); annoncer(v.id, { part: x.part }); }
    });
    const m = lire('saved', {}), dl = { ...fiche(m[v.id]), [type]: { cle: url, taille: o, date: Date.now() } }, avant = fiche(m[v.id])?.[type];
    if (avant && avant.cle !== url) (await caches.open('media')).delete(avant.cle);
    m[v.id] = { ...v, dl };
    if (!ecrire('saved', m)) throw Error('plein');
    garderImage(v, 'media');
    dire('« ' + v.t.slice(0, 60) + ' » est sur votre appareil.');
  } catch (e) {
    if (e.name === 'AbortError') dire('Téléchargement annulé.');
    else if (/quota|plein/i.test(e.name + e.message)) dire('Plus assez de place sur l’appareil. Retirez un téléchargement.');
    else dire('Téléchargement interrompu.', 'Reprendre', () => telecharger(v, type, url));
  }
  encours.delete(v.id);
  actif = false;
  annoncer(v.id, { fin: true });
  avancer();
}
export function annuler(id) {
  const x = encours.get(id);
  if (!x) return;
  const i = file.indexOf(x);
  if (i >= 0) { file.splice(i, 1); encours.delete(id); annoncer(id, { fin: true }); } else x.ctl.abort();
}

export async function retirer(id, ou = 'saved') {
  const m = lire(ou, {}), dl = fiche(m[id]) || {}, im = m[id] && vignette(m[id]);
  delete m[id];
  ecrire(ou, m);
  const c = await caches.open(ou === 'saved' ? 'media' : 'vus-media');
  for (const x of Object.values(dl)) await c.delete(x.cle);
  if (im) await c.delete(im);
  annoncer(id, { fin: true });
}

/* Après une lecture : on garde la vidéo, sans rien demander, pour la revoir sans connexion. */
const garderEnCours = new Set();
export async function garderVue(v, type, src) {
  if (!lire('garder', true) || !/^https?:/.test(src) || garde(v.id)[type] || garderEnCours.has(v.id) || encours.has(v.id)) return;
  if (navigator.connection?.saveData) return;
  garderEnCours.add(v.id);
  try {
    const prevu = await taille(src);
    if (prevu > LIMITE()) return;
    await faireDeLaPlace(prevu);
    const o = await copier(src, 'vus-media');
    const m = lire('vus', {});
    m[v.id] = { ...v, dl: { ...m[v.id]?.dl, [type]: { cle: src, taille: o, date: Date.now() } } };
    ecrire('vus', m);
    garderImage(v, 'vus-media');
    annoncer(v.id, { vue: true });
  } catch { /* la lecture continue, on réessaiera à la prochaine */ } finally { garderEnCours.delete(v.id); }
}
async function faireDeLaPlace(besoin) {
  const L = dejaVues();
  let total = L.reduce((a, v) => a + tailleDe(v), 0);
  while (L.length && total + besoin > LIMITE()) { const v = L.pop(); total -= tailleDe(v); await retirer(v.id, 'vus'); }
}
export const tailleDe = v => Object.values(v.dl || {}).reduce((a, x) => a + (x.taille || 0), 0);
export const limiter = () => faireDeLaPlace(0);

/* Export : le fichier quitte la plateforme pour le téléphone ou l'ordinateur. */
export async function exporter(v, type, url) {
  if (!peut()) return inviter(() => exporter(v, type, url));
  if (!aFichier(v)) return preparer(v);
  if (!type && aVideo(v)) return choisirFichier('Exporter vers l’appareil', v, '', (t, u) => exporter(v, t, u));
  type ??= 'audio'; url ??= adresse(v, type);
  dire('Préparation du fichier…');
  try {
    const g = garde(v.id)[type], x = g && (!navigator.onLine || brut(g.cle) === url) ? g : null, local = x && await chercher(x.cle);
    const r = local || await fetch(url);
    if (!r.ok) throw Error();
    const b = await r.blob(), ext = ((x?.cle || url).match(/\.(\w{2,4})(?:\?|$)/) || [0, type === 'audio' ? 'mp3' : 'mp4'])[1];
    const nom = v.t.replace(/[\\/:*?"<>|#\n]+/g, ' ').trim().slice(0, 80) + ' - URHCFocus.' + ext;
    const f = new File([b], nom, { type: b.type || (type === 'audio' ? 'audio/mpeg' : 'video/mp4') });
    /* iPhone ne sait pas enregistrer un lien : on passe par la feuille de partage. */
    if (/iphone|ipad/i.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) return void await navigator.share({ files: [f] });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = nom; a.hidden = true; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
    dire('Fichier envoyé dans les téléchargements de l’appareil.');
  } catch (e) { if (e.name !== 'AbortError') dire('Export impossible. Vérifiez la connexion.'); }
}

export async function place() {
  const e = await navigator.storage?.estimate?.().catch(() => null);
  return { pris: telecharges().reduce((a, v) => a + tailleDe(v), 0), vues: dejaVues().reduce((a, v) => a + tailleDe(v), 0), libre: e ? e.quota - e.usage : 0 };
}
