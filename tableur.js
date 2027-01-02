/* Lit une liste de vidéos : Excel (.xlsx), CSV, la page d'export du recensement, ou un simple texte avec des liens YouTube. */
const sans = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/* Un fichier Excel est une archive : on en sort les textes et la première feuille. */
async function classeur(b) {
  const v = new DataView(b), o = new Uint8Array(b), T = new TextDecoder(); let p = b.byteLength - 22;
  while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw Error('ce fichier Excel est illisible.');
  const F = new Map(); let q = v.getUint32(p + 16, true);
  for (let n = v.getUint16(p + 10, true); n--;) {
    const nom = T.decode(o.subarray(q + 46, q + 46 + v.getUint16(q + 28, true)));
    F.set(nom, { mode: v.getUint16(q + 10, true), taille: v.getUint32(q + 20, true), ou: v.getUint32(q + 42, true) });
    q += 46 + v.getUint16(q + 28, true) + v.getUint16(q + 30, true) + v.getUint16(q + 32, true);
  }
  const xml = async nom => {
    const f = F.get(nom); if (!f) return null;
    const d = f.ou + 30 + v.getUint16(f.ou + 26, true) + v.getUint16(f.ou + 28, true), z = new Blob([o.subarray(d, d + f.taille)]);
    return new DOMParser().parseFromString(await (f.mode ? new Response(z.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : new Response(z)).text(), 'text/xml');
  };
  const dans = (e, n) => [...e.getElementsByTagNameNS('*', n)], texte = e => dans(e, 't').map(t => t.textContent).join('');
  const S = await xml('xl/sharedStrings.xml'), mots = S ? dans(S, 'si').map(texte) : [];
  const col = r => [...r.replace(/\d/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
  let meilleur = [];
  for (const nom of [...F.keys()].filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n))) {
    const D = await xml(nom), R = dans(D, 'row').map(r => { const l = []; dans(r, 'c').forEach((c, i) => { const t = c.getAttribute('t'), x = dans(c, 'v')[0]?.textContent ?? ''; l[c.getAttribute('r') ? col(c.getAttribute('r')) : i] = t === 's' ? mots[+x] : t === 'inlineStr' ? texte(c) : x; }); return l; });
    if (R.length > meilleur.length) meilleur = R;
  }
  return meilleur;
}
function csv(t) {
  const tete = t.slice(0, t.indexOf('\n') + 1 || 2000), s = [';', '\t', ','].sort((a, b) => tete.split(b).length - tete.split(a).length)[0], R = []; let l = [], c = '', g = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (g) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else g = false; } else c += x; }
    else if (x === '"' && !c) g = true; else if (x === s) { l.push(c); c = ''; } else if (x === '\n') { l.push(c.replace(/\r$/, '')); R.push(l); l = []; c = ''; } else c += x;
  }
  if (c || l.length) R.push([...l, c]);
  return R;
}

export const idYT = t => (String(t ?? '').match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/|\/vi\/)([\w-]{11})(?![\w-])/) || [])[1] || (/^[\w-]{11}$/.test(String(t ?? '').trim()) ? String(t).trim() : '');
const secondes = t => { t = String(t ?? '').trim(); if (!t) return 0; if (/^\d+:\d/.test(t)) return t.split(':').reduce((a, x) => a * 60 + +x, 0); const p = t.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); if (p) return (+p[1] || 0) * 3600 + (+p[2] || 0) * 60 + (+p[3] || 0); const n = +t.replace(',', '.'); return !n ? 0 : Math.round(n < 1 ? n * 86400 : n); };
const jourDe = t => { t = String(t ?? '').trim(); const f = d => [d.getUTCDate(), d.getUTCMonth() + 1].map(x => String(x).padStart(2, '0')).join('/') + '/' + d.getUTCFullYear(); let m = t.match(/^(\d{4})-?(\d\d)-?(\d\d)/); if (m && +m[2] < 13) return `${m[3]}/${m[2]}/${m[1]}`; m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/); if (m) return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`; return +t > 20000 && +t < 80000 ? f(new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5)) : ''; };
const entier = t => +String(t ?? '').replace(/[^\d]/g, '') || 0;

const COLONNES = { id: /^(video.?id|id|identifiant)$/, url: /(^|[^a-z])(url|lien|link|adresse)/, t: /^(title|titre|nom de la video|video)/, c: /^(channel.?title|channel.?name|channel|chaine)(?!.*id)/, d: /(publi|upload|^date)/, s: /(duration|duree)/, n: /(view|^vue)/, l: /(like|aime)/, desc: /^desc/, tags: /^(tag|mots|keyword)/, cat: /^(categor|type)/, sub: /^(subcat|sous)/, u: /^(relevance|pertinen|mention|cite)/ };
function fiches(R) {
  const e = R.findIndex(l => l.some(x => COLONNES.id.test(sans(x)) || COLONNES.t.test(sans(x)) || COLONNES.url.test(sans(x)))), T = e < 0 ? [] : R[e].map(sans), C = {};
  for (const [k, r] of Object.entries(COLONNES)) { const i = T.findIndex((x, n) => x && r.test(x) && !Object.values(C).includes(n) && !(k === 'url' && /thumb|image|miniature|vignette/.test(x))); if (i >= 0) C[k] = i; }
  return R.slice(e + 1).map(l => {
    const o = {}; for (const k in C) o[k] = l[C[k]];
    o.id = idYT(o.id) || idYT(o.url) || l.map(x => /youtu/.test(x) ? idYT(x) : '').find(Boolean) || '';
    return o;
  });
}

/* Rend les vidéos de la liste, chacune une seule fois. */
export async function lireListe(f) {
  const nom = f.name.toLowerCase(); let L;
  if (/\.xls$/.test(nom)) throw Error('cet ancien format n’est pas lu. Dans Excel, choisissez « Enregistrer sous », puis « Classeur Excel (.xlsx) ».');
  if (/\.xlsx$/.test(nom)) L = fiches(await classeur(await f.arrayBuffer()));
  else {
    const t = await f.text(), j = t.trim().startsWith('[') || t.trim().startsWith('{') ? t : t.match(/<script[^>]+type="application\/json"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    if (j) { const J = JSON.parse(j), X = Array.isArray(J) ? J : Object.values(J).find(Array.isArray) || []; const K = [...new Set(X.flatMap(x => Object.keys(x)))]; L = fiches([K, ...X.map(x => K.map(k => x[k]))]); }
    else if (/\.(csv|tsv)$/.test(nom)) L = fiches(csv(t.replace(/^\uFEFF/, '')));
    else L = [...t.matchAll(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/live\/)([\w-]{11})(?![\w-])/g)].map(m => ({ id: m[1] }));
  }
  const M = new Map();
  for (const o of L) if (o.id && !M.has(o.id)) M.set(o.id, { id: o.id, t: String(o.t ?? '').trim(), c: String(o.c ?? '').trim(), d: jourDe(o.d), s: secondes(o.s), n: entier(o.n), l: entier(o.l), cat: String(o.cat ?? ''), sub: String(o.sub ?? ''), oui: /^(oui|yes|true|vrai|1)$/i.test(String(o.u ?? '').trim()), plus: [o.desc, o.tags].filter(Boolean).join(' ') });
  return [...M.values()];
}
