/* Les contenus : catalogue, réglages de l'administration, recherche, favoris, historique.
   Tout ce qui est lu en ligne est gardé sur l'appareil, pour s'afficher aussitôt et sans connexion. */
import { doc, getDoc, getDocs, setDoc, collection, increment } from './firebase.js';
import { db, lire, ecrire, norm, esc, icone, nombre, duree } from './base.js';
import CATALOGUE from './catalogue.js';

const MIN = 60e3;
export let CFG = lire('c:cfg', {}).d || {};
const attente = {};

/* Réglages du site. Rend la copie de l'appareil, puis prévient si elle a changé. */
export async function reglages(frais = false) {
  const c = lire('c:cfg', null);
  if (!frais && c && Date.now() - c.t < MIN) return CFG = c.d;
  return attente.cfg ??= getDoc(doc(db, 'settings', 'site')).then(s => {
    CFG = s.data() || {};
    ecrire('c:cfg', { t: Date.now(), d: CFG });
    return CFG;
  }).catch(() => CFG = c?.d || {}).finally(() => delete attente.cfg);
}

/* Les fichiers prêts tiennent dans une seule fiche, « vidéo|audio|légère|poids|durée » : le site reste rapide même avec des milliers de vidéos. */
const NUAGE = 'https://res.cloudinary.com/jcd371fs/video/upload/';
const court = u => String(u || '').replace(NUAGE, ''), long = u => !u || /^https?:/.test(u) ? u || '' : NUAGE + u;
export const plier = o => [court(o.url), court(o.audio), court(o.leger), +o.poids || 0, +o.s || 0].join('|');
export const deplier = t => { if (t === '!') return { indispo: 1 }; const [u, a, l, p, s] = String(t).split('|'); return { url: long(u), audio: long(a), leger: long(l), poids: +p || 0, ...(+s && { s: +s }) }; };
/* Corrections de l'administration, fichiers prêts et compteurs : relus au plus toutes les 20 minutes. */
async function complements(frais) {
  const c = lire('c:comp', null);
  if (!frais && c && c.maj === CFG.maj && Date.now() - c.t < 20 * MIN) return c;
  return attente.comp ??= (async () => {
    const l = { t: Date.now(), maj: CFG.maj, tv: c?.tv || 0, ts: c?.ts || 0, v: c?.v || {}, s: c?.s || {}, m: c?.m || {}, p: c?.p || {} };
    /* Les fiches ne sont relues que si l'administration a changé quelque chose, ou une fois par jour. */
    const tout = frais || !c || c.maj !== CFG.maj || Date.now() - l.tv > 864e5, fiche = n => getDoc(doc(db, 'settings', n)), non = Promise.reject(Error('inutile')); non.catch(() => {});
    const compteurs = async () => {
      const x = (await fiche('vues')).data();
      if (x && Date.now() - x._t < 2 * 864e5) return Object.fromEntries(Object.entries(x).filter(([k]) => k !== '_t').map(([k, y]) => { const [a, b] = String(y).split(','); return [k, { views: +a, likes: +b }]; }));
      if (Date.now() - l.ts < 864e5) return l.s;
      const r = {}; (await getDocs(collection(db, 'stats'))).forEach(d => r[d.id] = d.data()); l.ts = Date.now(); return r;
    };
    const [v, s, m, p] = await Promise.allSettled([tout ? getDocs(collection(db, 'videos')) : non, compteurs(), tout ? fiche('masques') : non, fiche('prets')]);
    if (p.status === 'fulfilled') l.p = p.value.data() || {};
    if (m.status === 'fulfilled') l.m = m.value.data() || {};
    if (v.status === 'fulfilled') { l.v = {}; l.tv = Date.now(); v.value.forEach(d => l.v[d.id] = d.data()); }
    if (s.status === 'fulfilled') l.s = s.value;
    if (p.status === 'rejected' && s.status === 'rejected') return c || l;
    ecrire('c:comp', l);
    return l;
  })().finally(() => delete attente.comp);
}

const VIDE = { cat: 'Autres', g: '', p: '', o: '', c: 'URHC', n: 0, l: 0, u: 1, d: '', s: 0, k: '' };
let complet = null;
/* Le grand catalogue (toutes les chaînes) ne se charge que si on le demande. */
function grand() {
  return complet ??= new Promise((ok, non) => {
    const s = document.createElement('script');
    s.src = 'videos.js';
    s.onload = () => ok(VIDEOS); // eslint-disable-line no-undef
    s.onerror = () => { complet = null; non(Error('catalogue')); };
    document.head.append(s);
  });
}

/* Titres venus de YouTube : on retire les mots-clés et les symboles décoratifs. */
export const propre = t => (String(t).replace(/#[^\s#]+/g, ' ').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\uFE0F\u200D]/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s|,.:-]+|[\s|,:-]+$/g, '') || String(t).replace(/#/g, '').trim());
/* Ce que l'administration a retiré : une vidéo, une chaîne entière, ou tous les titres qui contiennent un mot. */
const mots = t => ' ' + norm(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
export const contient = (titre, mot) => mots(titre).includes(mots(mot)) && !!mots(mot).trim();
function trieur(m = {}) {
  const ids = new Set((m.ids || '').split(' ')), sup = new Set((m.sup || '').split(' ')), C = new Set(CFG.hiddenCh || []), W = CFG.hiddenMots || [];
  return v => sup.has(v.id) ? 'supprimee' : v.hidden || ids.has(v.id) ? 'masquee' : C.has(v.c) ? 'chaine' : W.some(w => contient(v.t, w)) ? 'mot' : '';
}
/* Le tirage au hasard puise dans les vidéos qui citent l'URHC, ou dans toutes, au choix de l'administration. */
export const enVue = v => !!v.u || CFG.tirage === 'toutes';
/* Le direct est-il ouvert, ou annoncé pour plus tard ? */
export const enDirect = () => /^https:/.test(CFG.liveUrl || '') && Date.now() >= (+CFG.liveAt || 0);
export const bientot = () => /^https:/.test(CFG.liveUrl || '') && Date.now() < (+CFG.liveAt || 0);
function assembler(base, c, cachees) {
  const m = new Map(base.map(v => [v.id, { ...VIDE, ...v }]));
  for (const [id, x] of Object.entries(c.v)) m.set(id, { ...VIDE, ...m.get(id), ...x, id });
  for (const [id, t] of Object.entries(c.p || {})) { const v = m.get(id); if (v) { const x = deplier(t); if (v.s) delete x.s; Object.assign(v, x); } }
  for (const v of Object.values(lire('saved', {}))) if (!m.has(v.id)) m.set(v.id, { ...VIDE, ...v });
  for (const [id, x] of Object.entries(c.s)) { const v = m.get(id); if (v) { v.n += x.views || 0; v.l += x.likes || 0; } }
  const etat = trieur(c.m);
  return [...m.values()].filter(v => v.t && (v.retrait = etat(v), cachees || !v.retrait))
    .map(v => cachees ? v : { ...v, t: propre(v.t) })
    .sort((a, b) => jour(b).localeCompare(jour(a)) || a.id.localeCompare(b.id));
}

export let TOUT = [];
export async function videos({ toutes = false, frais = false, cachees = false } = {}) {
  await reglages(frais);
  const base = toutes || CFG.tirage === 'toutes' ? await grand().catch(() => CATALOGUE) : CATALOGUE;
  const L = assembler(base, await complements(frais), cachees);
  if (!cachees) TOUT = L;
  return L;
}
/* Première image : ce que l'appareil connaît déjà, sans attendre le réseau. */
export function videosDeSuite() { return TOUT.length ? TOUT : TOUT = assembler(CATALOGUE, lire('c:comp', { v: {}, s: {} }), false); }
/* Vidéos choisies par l'administration : celles qui ne sont pas dans la liste légère sont ajoutées. */
export async function avecChoisies(ids = []) {
  const L = await videos();
  if (ids.every(i => L.some(v => v.id === i))) return L;
  const X = (await videos({ toutes: true })).filter(v => ids.includes(v.id) && !L.some(y => y.id === v.id));
  return TOUT = [...L, ...X];
}
export async function trouver(id) {
  return TOUT.find(v => v.id === id) || (await videos()).find(v => v.id === id) || (await videos({ toutes: true })).find(v => v.id === id);
}

export const jour = v => (v.d || '').split('/').reverse().join('');
export const correspond = (v, q) => { const h = norm([v.t, v.c, v.k, v.cat, v.g, v.p, v.o].join(' ')); return norm(q).split(/\s+/).every(w => h.includes(w)); };

/* Fichiers hébergés par l'Église : eux seuls se téléchargent et s'écoutent écran éteint. */
const SON = /\.(mp3|m4a|aac|ogg|opus|wav)(\?|$)/i;
export const aFichier = v => !!(v.url || v.audio);
export const aVideo = v => !!v.url && !SON.test(v.url);
/* L'hébergeur refabrique chaque vidéo avant de la livrer, plus lourde et sans avance possible : « fl_original » demande le fichier tel quel. */
export const brut = u => String(u || '').replace(/(res\.cloudinary\.com\/[^/]+\/video\/upload\/)(?=v\d+\/)/, '$1fl_original/');
export const adresse = (v, type, q) => brut(type === 'audio' ? v.audio || v.url : q === 'leger' ? v.leger || v.url : v.url);
export const vignette = v => v.image || (v.url && /res\.cloudinary\.com/.test(v.url) && aVideo(v) ? v.url.replace(/\.\w+$/, '.jpg') : /^[\w-]{11}$/.test(v.id) ? `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg` : '');
/* Chaîne et date, comme sur une carte vidéo habituelle. */
export const pastille = v => { const n = propre(v.c), e = /urhc/i.test(n); return `<span class="rond-c${e ? ' e' : ''}" aria-hidden="true">${esc((n.replace(/^urhc\s+(?=\S)/i, '').match(/[\p{L}\p{N}]/u) || ['U'])[0].toUpperCase())}</span>`; };
export function ilya(d) {
  const [j, m, a] = (d || '').split('/').map(Number);
  if (!a) return '';
  const n = Math.max(0, Math.floor((Date.now() - new Date(a, m - 1, j)) / 864e5)), x = (k, u) => `il y a ${k} ${u}${k > 1 && u !== 'mois' ? 's' : ''}`;
  return n < 1 ? 'aujourd’hui' : n < 7 ? x(n, 'jour') : n < 31 ? x(Math.floor(n / 7), 'semaine') : n < 365 ? x(Math.floor(n / 30.5), 'mois') : x(Math.floor(n / 365), 'an');
}
export const lien = v => 'medias.html?v=' + encodeURIComponent(v.id);
export const sous = v => [v.g || (v.cat !== 'Autres' ? v.cat : ''), v.p || v.o || propre(v.c)].filter(Boolean).join(', ');

/* À quelle vidéo correspond ce fichier ? Par l'identifiant entre crochets, sinon par le titre. */
const lettres = t => norm(t).replace(/[^a-z0-9]+/g, '');
export function retrouver(nom, L) {
  const n = nom.replace(/\.\w{2,4}$/, ''), id = (n.match(/\[([\w-]{11,})\]\s*$/) || [])[1];
  if (id) return L.find(v => v.id === id);
  const parId = L.find(v => v.id.length === 11 && /[\d_-]|[a-z][A-Z]/.test(v.id) && n.includes(v.id));
  if (parId) return parId;
  const t = lettres(n); if (t.length < 8) return;
  const M = L.filter(v => { const x = lettres(v.t); return x === t || (x.length > 11 && (t.includes(x) || (t.length > 17 && x.startsWith(t)))); });
  return M.find(v => lettres(v.t) === t) || (M.length === 1 ? M[0] : undefined);
}

/* Favoris, historique et position de lecture : sur l'appareil seulement. */
export const estFavori = id => lire('fav', []).includes(id);
export function favori(id) { const f = lire('fav', []); ecrire('fav', f.includes(id) ? f.filter(x => x !== id) : [id, ...f]); dispatchEvent(new Event('favoris')); return estFavori(id); }
export const historique = () => lire('hist', []);
export function noter(v, t, d) {
  const H = historique(), h = H.filter(x => x.id !== v.id);
  h.unshift({ id: v.id, t: Math.floor(t || 0), d: Math.floor(d || v.s || 0), q: Date.now(), f: H.find(x => x.id === v.id)?.f || 1 });
  ecrire('hist', h.slice(0, 200));
}
/* Combien de fois cette vidéo a été lancée : une vidéo réécoutée est une vidéo aimée. */
export const relancee = id => { const H = historique(), h = H.find(x => x.id === id); if (h) { h.f = (h.f || 1) + 1; ecrire('hist', H); } };
export const position = id => { const h = historique().find(x => x.id === id); return h && h.d && h.t > 5 && h.t < h.d * .95 ? h.t : 0; };

export const compter = (id, champ) => setDoc(doc(db, 'stats', id), { [champ]: increment(1) }, { merge: true });

/* Une carte. Modèles : carte, grande, rang (liste), numero (classement). */
export function carte(v, modele = '', n = 0) {
  const h = historique().find(x => x.id === v.id), s = lire('saved', {})[v.id], a = h && h.d ? Math.min(100, h.t / h.d * 100) : 0;
  const im = vignette(v);
  return `<article class="v ${modele}${s || lire('vus', {})[v.id] ? '' : ' loin'}" data-id="${esc(v.id)}">
<a href="${esc(lien(v))}" class="vue"><span class="cadre${im ? '' : ' sans'}">${im ? `<img loading="lazy" decoding="async" width="320" height="180" src="${esc(im)}" alt="">` : ''}${v.s ? `<span class="temps">${duree(v.s)}</span>` : ''}${s ? `<span class="garde" title="Sur cet appareil">${icone('ok')}</span>` : aFichier(v) ? `<span class="garde dispo" title="Téléchargeable">${icone('hors')}</span>` : ''}${a > 2 ? `<i class="avance" style="--a:${a.toFixed(0)}%"></i>` : ''}</span>
${n ? `<b class="num">${n}</b>` : ''}<span class="lib"><b>${esc(v.t)}</b><small>${esc([v.cat !== 'Autres' && v.cat, v.g].filter(Boolean).join(', ') || propre(v.c))}</small><small class="cpt">${icone('oeil')} ${nombre(v.n)} <i>${icone('coeur')} ${nombre(v.l)}</i>${v.d ? ' <i>' + ilya(v.d) + '</i>' : ''}</small></span></a>
<button class="rond plus" aria-label="Options : ${esc(v.t)}">${icone('points')}</button></article>`;
}
