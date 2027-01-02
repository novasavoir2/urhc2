/* Ce que chacun aime, appris sur son appareil seulement : rien n'est envoyé ailleurs.
   Ce qu'on regarde, aime, garde et réécoute oriente la suite, avec toujours une part de surprise. */
import { lire, hasard, melanger, norm } from './base.js';
import { historique, enVue, aFichier, jour } from './donnees.js';

const TRAITS = { g: 3, o: 3, p: 2.2, c: 1.6, cat: 1.4 }, JOUR = 864e5;
const mots = new Map();
const motsDe = v => mots.get(v.id) || mots.set(v.id, [...new Set(norm(v.t).match(/[a-z]{5,}/g) || [])]).get(v.id);

/* Chaque vidéo déjà rencontrée pèse plus ou moins : finie, réécoutée, aimée, ou vite quittée. */
function signaux(L) {
  const S = new Map(), plus = (id, p) => S.set(id, (S.get(id) || 0) + p);
  for (const h of historique()) {
    const part = h.t ? Math.min(1, h.t / (h.d || 600)) : 1, age = (Date.now() - (h.q || 0)) / JOUR;
    plus(h.id, (part < .06 && h.t < 20 ? -.3 : .3 + part) * (1 + .3 * Math.min(5, (h.f || 1) - 1)) * .5 ** (age / 45));
  }
  for (const id of lire('fav', [])) plus(id, 1.5);
  for (const id in lire('saved', {})) plus(id, 1.5);
  for (const v of L) if (lire('l' + v.id, 0) === 1) plus(v.id, 1.5);
  return S;
}
export const connait = () => historique().length > 2;

export function profil(L) {
  const S = signaux(L), par = new Map(L.map(v => [v.id, v])), G = {}, M = {}, somme = {};
  for (const [id, p] of S) {
    const v = par.get(id); if (!v) continue;
    for (const k in TRAITS) if (v[k] && v[k] !== 'Autres') { const c = k + ':' + v[k]; G[c] = (G[c] || 0) + p; if (p > 0) somme[k] = (somme[k] || 0) + p; }
    for (const m of motsDe(v)) M[m] = (M[m] || 0) + p;
  }
  /* Un mot présent partout ne dit rien des goûts. */
  if (S.size) { const vu = {}; for (const v of L) for (const m of motsDe(v)) if (M[m]) vu[m] = (vu[m] || 0) + 1; for (const m in M) if (vu[m] > L.length * .03) delete M[m]; }
  return v => {
    let n = 0;
    for (const k in TRAITS) if (somme[k]) n += TRAITS[k] * (G[k + ':' + v[k]] || 0) / somme[k];
    for (const m of motsDe(v)) if (M[m]) n += Math.min(.5, M[m] * .25);
    return n;
  };
}

/* Les vidéos proposées, de la plus proche des goûts à la plus lointaine. */
export function pourVous(L, graine, combien = 90) {
  const r = hasard(graine), P = L.filter(v => enVue(v) && v.s > 0 && !v.indispo), gout = profil(L), H = new Map(historique().map(h => [h.id, h])), vus = new Set(lire('montres', [])), A = Date.now();
  const X = P.map(v => {
    const h = H.get(v.id), d = A - new Date(jour(v)).getTime(), a = gout(v);
    let n = a + Math.log10((v.n || 0) + 1) * .09 + (d < 60 * JOUR ? .35 : 0) + (aFichier(v) ? .15 : 0) + r() * 1.1;
    if (h) n -= (!h.t || h.t > h.d * .9) ? (A - h.q < 14 * JOUR ? 2 : .7) : .2;
    if (vus.has(v.id)) n -= .55;
    return { v, n, a };
  }).sort((a, b) => b.n - a.n);
  /* On évite d'aligner la même chaîne ou le même groupe ; une vidéo sur six est une découverte. */
  const T = [], neuf = melanger(X.filter(x => x.a < .25 && !H.has(x.v.id)).slice(0, 400), r);
  while (T.length < combien && X.length) {
    let c;
    if (T.length % 6 === 4 && neuf.length) c = neuf.pop();
    else { const fin = T.slice(-5); let m = -1e9; for (const x of X.slice(0, 40)) { const s = x.n - fin.reduce((t, y) => t + (y.c === x.v.c ? .45 : 0) + (x.v.g && y.g === x.v.g ? .25 : 0), 0); if (s > m) { m = s; c = x; } } }
    const i = X.indexOf(c); if (i < 0) continue;
    X.splice(i, 1); T.push(c.v);
  }
  return [...T, ...X.map(x => x.v)];
}
