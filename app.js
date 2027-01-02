/* URHCFocus : navigation sans rechargement, pages, accueil qui change, musique d'ambiance. */
import { addDoc, collection, getDocs, query, where } from './firebase.js';
import { db, $, $$, esc, icone, dire, feuille, formulaire, lire, ecrire, hasard, melanger, nombre, duree, poids, fcfa, quand, whatsapp, courriel, confirmer, norm, muette } from './base.js';
import { CFG, TOUT, reglages, videos, videosDeSuite, avecChoisies, trouver, correspond, carte, jour, aFichier, vignette, lien, sous, historique, position } from './donnees.js';
import { ouvrir, menu, auHasard, enLecture, estPlein, reduireVue, pause } from './lecteur.js';
import { bus, telecharges, dejaVues, tailleDe, enCours, annuler, retirer, place, limiter, garde } from './horsligne.js';
import { MOI, compte, suivre, rang, NOMS, rattacher, noterEnvoi, mesEnvois, RAISON, actualiser } from './soutien.js';
import { allumer, ECRAN, tele } from './tele.js';

/* ------------------------------------------------------------------ Musique d'ambiance : chaque page a la sienne */
const PISTES = { index: 'son1.mp4', contact: 'son1.mp4', tv: 'son2.mp4', medias: 'son2.mp4', bibliotheque: 'son2.mp4', telechargements: 'son2.mp4', fondation: 'son4.mp3', soutenir: 'son4.mp3' };
const fond = new Audio(); fond.loop = true; fond.volume = .5; fond.preload = 'none';
let occupe = false, reveil = false;
const avecTele = () => !!tele()?.prete();
function bouton() { const t = avecTele() && !enLecture() ? !tele().muet() : !fond.paused; $('#snd').textContent = t ? 'Couper le son' : 'Activer le son'; }
function ambiance() {
  const p = PISTES[document.body.dataset.page] || 'son3.mp3';
  if (muette() || occupe || !reveil || !navigator.onLine || avecTele()) { fond.pause(); return bouton(); }
  if (!fond.src.endsWith(p)) fond.src = p;
  fond.play().then(bouton, bouton);
}
addEventListener('pointerdown', e => { if (!reveil) { reveil = true; if (!e.target.closest('#snd')) setTimeout(ambiance, 300); } }, { passive: true });
const canal = window.BroadcastChannel ? new BroadcastChannel('urhc') : null;
for (const n of ['media-joue', 'tv-son']) addEventListener(n, () => { occupe = true; ambiance(); canal?.postMessage(1); if (n === 'tv-son') pause(); });
addEventListener('media-fini', () => { occupe = false; ambiance(); });
addEventListener('tv-etat', () => { if (!enLecture()) ambiance(); });
if (canal) canal.onmessage = () => { occupe = true; fond.pause(); pause(); tele()?.couper(); bouton(); };
document.addEventListener('visibilitychange', () => document.hidden ? fond.pause() : ambiance());
$('#snd').onclick = () => {
  reveil = true;
  if (avecTele() && !enLecture()) { const m = tele().muet(); ecrire('off', m ? 0 : 1); return m ? tele().sonner() : tele().couper(); }
  const joue = !fond.paused; ecrire('off', joue ? 1 : 0); if (!joue) occupe = false; ambiance();
};

/* ------------------------------------------------------------------ Navigation */
const PAGES = ['index', 'tv', 'eglise', 'medias', 'fondation', 'soutenir', 'contact', 'actualites', 'bibliotheque', 'apropos', 'compte', 'telechargements'];
const nomDe = u => { const n = new URL(u, location).pathname.split('/').pop().replace('.html', ''); return n || 'index'; };
let quitter = () => {}, actuelle = location.pathname + location.search, tour = 0;
const interne = a => a && a.origin === location.origin && !a.target && !a.hasAttribute('download') && PAGES.includes(nomDe(a.href));

async function aller(url, { retour = false, y = 0 } = {}) {
  const u = new URL(url, location), n = ++tour, cle = u.pathname + u.search;
  let page;
  try {
    const r = await fetch(u.pathname + u.search);
    if (!r.ok) throw Error();
    page = new DOMParser().parseFromString(await r.text(), 'text/html');
  } catch { return dire('Cette page demande la connexion.'); }
  if (n !== tour) return;
  if (!retour) { history.replaceState({ ...history.state, y: scrollY }, ''); history.pushState({ page: cle }, '', u); }
  if (estPlein()) reduireVue();
  const changer = () => {
    quitter(); quitter = () => {};
    document.title = page.title;
    document.body.dataset.page = page.body.dataset.page;
    $('main').replaceWith(page.querySelector('main'));
    actuelle = cle;
    scrollTo(0, y);
    lancer();
    if (u.hash) viser(u.hash);
  };
  document.startViewTransition && !matchMedia('(prefers-reduced-motion:reduce)').matches ? document.startViewTransition(changer) : changer();
}
addEventListener('aller', e => aller(e.detail));
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const plus = e.target.closest('.v .plus');
  if (plus) { e.preventDefault(); const c = plus.closest('.v'); return menu(c.dataset.id, listeDe(c)); }
  const vue = e.target.closest('.v .vue');
  if (vue) { e.preventDefault(); const c = vue.closest('.v'), L = listeDe(c), x = L.find(v => v.id === c.dataset.id); return x ? ouvrir(x, { suite: aPartir(L, x) }) : trouver(c.dataset.id).then(v => ouvrir(v)); }
  const pr = e.target.closest('#programme li[data-id]');
  if (pr) return trouver(pr.dataset.id).then(v => ouvrir(v));
  const a = e.target.closest('a[href]');
  if (!a) return;
  if (a.hash && a.pathname === location.pathname && a.hash !== '#hasard') return;
  if (a.getAttribute('href') === '#hasard') { e.preventDefault(); return auHasard(); }
  if (!interne(a)) return;
  e.preventDefault();
  menuOuvert(false);
  a.closest('dialog')?.close();
  aller(a.href);
});
addEventListener('popstate', e => {
  if (e.state?.lecteur) return;
  if (estPlein()) reduireVue();
  const u = location.pathname + location.search;
  if (u !== actuelle) aller(u, { retour: true, y: e.state?.y || 0 });
});
/* Les vidéos qui suivent sont celles de la rangée où l'on a choisi. */
const listeDe = c => $$('.v', c.parentElement).map(x => TOUT.find(v => v.id === x.dataset.id) || telecharges().find(v => v.id === x.dataset.id)).filter(Boolean);
const aPartir = (L, x) => { const i = L.indexOf(x); return [...L.slice(i + 1), ...L.slice(0, i)]; };

const viser = h => { const d = document.getElementById(h.slice(1)); if (!d) return; if (d.tagName === 'DETAILS') d.open = true; d.scrollIntoView(); };
/* Les blocs montent doucement quand on les découvre. */
const oeilS = window.IntersectionObserver ? new IntersectionObserver(L => L.forEach(x => { if (x.isIntersecting) { x.target.classList.add('vu'); oeilS.unobserve(x.target); } }), { rootMargin: '0px 0px -8%' }) : null;
function apparaitre() { if (oeilS) $$('main .s, main .bloc').forEach(e => { if (!e.classList.contains('monte') && e.getBoundingClientRect().top > innerHeight) { e.classList.add('monte'); oeilS.observe(e); } }); }
function textes() {
  $$('[data-k]').forEach(e => { const v = CFG[e.dataset.k]; if (!v) return; e.tagName === 'IMG' ? e.src = v : e.textContent = v; });
}
function lancer() {
  const p = document.body.dataset.page;
  $$('#ln a, #onglets a').forEach(a => { const ici = nomDe(a.href) === p; a.classList.toggle('ici', ici); ici ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  $('#bk').hidden = p === 'index';
  occupe = occupe && !!enLecture();
  textes();
  const f = PAGE[p]?.($('main'));
  quitter = typeof f === 'function' ? f : () => {};
  reglages().then(textes);
  apparaitre(); ambiance();
}

/* ------------------------------------------------------------------ Accueil : jamais deux fois le même */
const MODELES = ['rail', 'mosaique', 'colonnes', 'rail large', 'affiche', 'grille'];
const de = p => (/^[aeiouyéèêàâîôûh]/i.test(p) ? 'd’' : 'de ') + p;
const rangee = (t, L, modele, suite = '') => {
  const n = { mosaique: 5, classement: 6, colonnes: 8, affiche: 4, grille: 12 }[modele] || 12;
  L = L.slice(0, n);
  const c = modele === 'affiche' ? carte(L[0], 'grande') + `<div class="pile">${L.slice(1).map(v => carte(v, 'rang')).join('')}</div>`
    : L.map((v, i) => modele === 'mosaique' ? carte(v, i ? '' : 'grande') : modele === 'classement' ? carte(v, 'numero', i + 1) : modele === 'colonnes' ? carte(v, 'rang') : carte(v)).join('');
  return `<section class="s bloc"><div class="bloc-t"><h2 class="t">${esc(t)}</h2>${suite ? `<a href="${esc(suite)}">Tout voir</a>` : ''}</div><div class="${modele}">${c}</div></section>`;
};
/* « Vidéos à l'affiche » : le choix de l'administration, sinon un tirage au hasard. */
let affiche = [];
function tirer(V, ids, n) { return ids?.length ? ids.map(i => V.find(v => v.id === i)).filter(Boolean) : melanger(V.filter(v => v.u && v.s > 0), hasard(sessionStorage.graine ||= String(Date.now()))).slice(0, +n || 10); }
function composer(V) {
  const graine = sessionStorage.graine ||= String(Date.now()), r = hasard(graine), vus = new Set(lire('montres', []));
  const P = V.filter(v => v.u && v.s > 0), neuf = L => { const m = melanger(L, r); return [...m.filter(v => !vus.has(v.id)), ...m.filter(v => vus.has(v.id))]; };
  const par = f => neuf(P.filter(f)), A = new Date(), mois = String(A.getMonth() + 1).padStart(2, '0');
  const paroisses = melanger(Object.entries(P.reduce((a, v) => (v.p && (a[v.p] = (a[v.p] || 0) + 1), a), {})).filter(x => x[1] > 3).map(x => x[0]), r);
  const annees = melanger([...new Set(P.map(v => v.d.slice(-4)))].filter(a => +a && +a < A.getFullYear() - 1), r);
  const pool = [
    ['Le folklore de chez nous', par(v => v.g === 'Folklore'), 'medias.html?g=Folklore'],
    ['Cantiques', par(v => v.g === 'Cantique'), 'medias.html?g=Cantique'],
    ['Nos chorales', par(v => /Chorale/.test(v.g)), 'medias.html?q=chorale'],
    ['Pour adorer', par(v => ['Adoration', 'Louange'].includes(v.cat)), 'medias.html?cat=Adoration'],
    ['La Parole', par(v => v.cat === 'Prédication'), 'medias.html?cat=Prédication'],
    ['Ils témoignent', par(v => v.cat === 'Témoignage'), 'medias.html?cat=Témoignage'],
    ['Conventions et animations', par(v => ['Convention', 'Animation'].includes(v.cat)), 'medias.html?cat=Convention'],
    ['Moins de cinq minutes', par(v => v.s > 45 && v.s < 300)],
    ['Pour une longue veillée', par(v => v.s > 2400)],
    ['Les plus regardées', melanger([...P].sort((a, b) => b.n - a.n).slice(0, 24), r).sort((a, b) => b.n - a.n)],
    ['Presque jamais vues', par(v => v.n < 150 && v.s > 90)],
    ...paroisses.slice(0, 2).map(p => ['Paroisse ' + de(p), par(v => v.p === p), 'medias.html?p=' + encodeURIComponent(p)]),
    ...annees.slice(0, 1).map(a => ['Souvenirs de ' + a, par(v => v.d.slice(-4) === a), 'medias.html?q=']),
    ['En ' + A.toLocaleDateString('fr-FR', { month: 'long' }) + ', les autres années', par(v => v.d.slice(3, 5) === mois && +v.d.slice(-4) < A.getFullYear())]
  ].filter(x => x[1].length > 4);
  const fixes = [['Arrivées récemment', P.slice(0, 14), 'medias.html']];
  const S = [...melanger(pool, r).slice(0, 5), ...fixes].sort(() => r() - .5), M = melanger(MODELES, r), pris = new Set(affiche), montre = [];
  let i = 0;
  const html = S.map(([t, L, s]) => {
    const l = L.filter(v => !pris.has(v.id)); if (l.length < 5) return '';
    const m = t === 'Les plus regardées' ? 'classement' : M[i++ % M.length]; l.slice(0, 12).forEach(v => { pris.add(v.id); montre.push(v.id); });
    return rangee(t, l, m, s === 'medias.html?q=' ? '' : s);
  }).join('');
  if (sessionStorage.montre !== graine) { sessionStorage.montre = graine; ecrire('montres', [...montre, ...vus].slice(0, 220)); }
  return html;
}
const reprendre = () => historique().filter(h => position(h.id)).map(h => TOUT.find(v => v.id === h.id)).filter(Boolean).slice(0, 10);

/* Les rendez-vous de la semaine : une ligne « Jour heure : activité » devient une case, le prochain est mis en avant. */
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
function semaine(m) {
  const H = $('#horaires', m), A = $('#prochain', m); if (!H) return;
  const L = (CFG.horaires || H.dataset.texte || (H.dataset.texte = H.textContent)).split('\n').map(x => x.trim()).filter(Boolean);
  const X = L.map(l => { const r = l.match(/^(\p{L}+)\s+(\d{1,2})\s*h\s*(\d{2})?\s*:?\s*(.+)$/iu), j = r ? JOURS.indexOf(norm(r[1])) : -1; return j < 0 ? null : { j, h: +r[2], mn: +(r[3] || 0), jour: r[1], heure: `${r[2]}h${r[3] || '00'}`, t: r[4] }; });
  if (!X.length || X.some(x => !x)) return;
  const N = new Date(), dans = x => { const d = new Date(N); d.setDate(N.getDate() + (x.j - N.getDay() + 7) % 7); d.setHours(x.h, x.mn, 0, 0); if (d < N) d.setDate(d.getDate() + 7); return d; };
  const P = [...X].sort((a, b) => dans(a) - dans(b))[0], nb = Math.round((new Date(dans(P)).setHours(0, 0, 0, 0) - new Date(N).setHours(0, 0, 0, 0)) / 864e5);
  H.classList.add('semaine');
  H.innerHTML = X.map(x => `<span class="${x === P ? 'ici' : ''}"><b>${esc(x.jour)}</b><em>${esc(x.heure)}</em>${esc(x.t)}</span>`).join('');
  A.hidden = false; A.innerHTML = `Prochain rendez-vous : <b>${esc(P.t)}</b>, ${nb === 0 ? 'aujourd’hui' : nb === 1 ? 'demain' : esc(P.jour.toLowerCase())} à ${esc(P.heure)}.`;
}

const PAGE = {
  index(m) {
    let eteindre = allumer(m), fini = false;
    const rallumer = () => { $('#tele', m).outerHTML = ECRAN; eteindre = allumer(m); };
    addEventListener('tv-change', rallumer);
    semaine(m); reglages().then(() => { if (!fini) setTimeout(() => semaine(m)); });
    const tracer = () => {
      if (fini) return;
      const R = reprendre(), T = tirer(TOUT, CFG.homeIds, CFG.homeN);
      affiche = T.map(v => v.id);
      $('#list', m).innerHTML = T.map(v => carte(v)).join('');
      $('#reprise', m).innerHTML = R.length ? rangee('Reprendre la lecture', R, 'rail', 'bibliotheque.html') : '';
      const n = telecharges().length + dejaVues().length;
      if (!navigator.onLine) $('#reprise', m).insertAdjacentHTML('afterbegin', `<div class="avis-hors">${icone('wifi')}<p><b>Vous êtes hors connexion.</b> ${n ? `${n} contenu${n > 1 ? 's' : ''} vous attend${n > 1 ? 'ent' : ''} sur cet appareil.` : 'Les vidéos que vous gardez apparaîtront dans Téléchargements.'}</p><a class="btn" href="telechargements.html">Mes téléchargements</a></div>`);
      $('#rangees', m).innerHTML = composer(TOUT);
      apparaitre();
    };
    videosDeSuite(); tracer();
    videos().then(() => avecChoisies(CFG.homeIds)).then(tracer);
    getDocs(collection(db, 'actus')).then(s => {
      const L = s.docs.map(d => d.data()).sort((a, b) => b.date - a.date).slice(0, 3);
      if (L.length && !fini) $('#nouvelles', m).innerHTML = `<section class="s bloc"><div class="bloc-t"><h2 class="t">Actualités</h2><a href="actualites.html">Toutes les actualités</a></div><div class="nouvelles">${L.map(a => `<a href="actualites.html"><small>${esc(a.quand || quand(a.date))}</small><b>${esc(a.titre)}</b><span>${esc(a.texte || '')}</span></a>`).join('')}</div></section>`;
    }).catch(() => {});
    return () => { fini = true; removeEventListener('tv-change', rallumer); eteindre(); };
  },

  tv(m) {
    let eteindre = allumer(m);
    const rallumer = () => { $('#tele', m).outerHTML = ECRAN; eteindre = allumer(m); };
    addEventListener('tv-change', rallumer);
    return () => { removeEventListener('tv-change', rallumer); eteindre(); };
  },

  medias(m) {
    const q = new URLSearchParams(location.search), F = { cat: 'Tous les types', g: 'Tous les groupes', p: 'Toutes les paroisses', o: 'Tous les prédicateurs' };
    const PAS = 24, e = { q: q.get('q') || '', f: q.get('f') || '', u: true, n: PAS, tri: q.get('tri') || '' };
    for (const k in F) e[k] = q.get(k) || '';
    let V = videosDeSuite(), L = [];
    const champ = $('#q', m), liste = $('#liste', m);
    champ.value = e.q;
    const options = () => { for (const k in F) { const s = $('#' + k, m); s.innerHTML = `<option value="">${F[k]}</option>` + [...new Set(V.filter(v => !e.u || v.u).map(v => v[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(x => `<option ${x === e[k] ? 'selected' : ''}>${esc(x)}</option>`).join(''); } };
    const tracer = () => {
      const fav = lire('fav', []), ch = e.q.trim(), S = lire('saved', {}), W = lire('vus', {}), libre = !ch && !e.f && !e.tri && e.u && Object.keys(F).every(k => !e[k]);
      const base = e.f === 'hors' ? [...V, ...telecharges().filter(x => !V.some(v => v.id === x.id))] : V;
      L = base.filter(v => (!e.u || v.u || ch || e.f === 'fav' || e.f === 'hors') && (e.f !== 'fav' || fav.includes(v.id)) && (e.f !== 'hors' || v.id in S || v.id in W) && (e.f !== 'dispo' || aFichier(v)) && (!ch || correspond(v, ch)) && Object.keys(F).every(k => !e[k] || v[k] === e[k]));
      if (e.tri === 'vues') L = [...L].sort((a, b) => b.n - a.n);
      if (e.tri === 'hasard') L = melanger(L, hasard(e.g0 ||= Math.random()));
      else if (libre) { const T = tirer(V, CFG.medIds, CFG.medN); L = [...T, ...L.filter(v => !T.includes(v))]; }
      $('#nb', m).innerHTML = `${nombre(L.length)} vidéo${L.length > 1 ? 's' : ''}${ch ? ` pour « ${esc(ch)} » <button class="effacer creux">Effacer</button>` : ''}`;
      liste.innerHTML = L.slice(0, e.n).map(v => carte(v)).join('') || `<p class="rien">${e.f === 'dispo' ? 'Les premières vidéos téléchargeables arrivent. Ouvrez une vidéo et touchez « Télécharger » pour la demander en priorité.' : e.f === 'fav' ? 'Aucun favori pour le moment. Ouvrez une vidéo, puis touchez « Favori ».' : e.f === 'hors' ? 'Rien sur cet appareil pour le moment. Les vidéos que vous téléchargez, ou que vous regardez, viendront ici.' : 'Aucune vidéo. Retirez un filtre.'}</p>`;
      $('#more', m).hidden = L.length <= e.n; $('#end', m).hidden = L.length > e.n || !L.length;
      $$('.puces button', m).forEach(b => b.setAttribute('aria-pressed', b.dataset.f !== undefined ? b.dataset.f === e.f : b.dataset.tri === e.tri));
    };
    options(); tracer();
    let t; const neuf = () => { e.n = PAS; tracer(); };
    /* Recherche au fil de la frappe ; le bouton cherche dans toutes les vidéos. */
    champ.oninput = () => { clearTimeout(t); t = setTimeout(() => { e.q = champ.value; neuf(); }, 180); };
    const toutes = async () => { if (V.complet) return; $('#nb', m).textContent = 'Chargement de toutes les vidéos…'; V = await videos({ toutes: true }); V.complet = true; options(); };
    $('#recherche', m).onsubmit = async x => { x.preventDefault(); champ.blur(); e.q = champ.value; e.f = ''; await toutes(); neuf(); };
    $('#more', m).onclick = () => { const a = e.n; e.n += PAS; liste.insertAdjacentHTML('beforeend', L.slice(a, e.n).map(v => carte(v)).join('')); $('#more', m).hidden = L.length <= e.n; $('#end', m).hidden = L.length > e.n; };
    for (const k in F) $('#' + k, m).onchange = x => { e[k] = x.target.value; neuf(); };
    $('.puces', m).onclick = x => { const b = x.target.closest('button'); if (!b) return; if (b.dataset.f !== undefined) e.f = e.f === b.dataset.f ? '' : b.dataset.f; else { e.tri = e.tri === b.dataset.tri ? '' : b.dataset.tri; e.g0 = 0; } neuf(); };
    $('#nb', m).onclick = x => { if (x.target.tagName === 'BUTTON') { champ.value = e.q = ''; neuf(); } };
    $('#u', m).onchange = async x => { e.u = x.target.checked; if (!e.u) await toutes(); options(); neuf(); };
    videos().then(() => avecChoisies(CFG.medIds)).then(x => { if (!V.complet) { V = x; options(); tracer(); } });
    if (e.q) toutes().then(tracer);
    const id = q.get('v');
    if (id && !enLecture()) { history.replaceState({ page: 'medias.html' }, '', 'medias.html'); actuelle = location.pathname; trouver(id).then(v => v ? ouvrir(v) : dire('Cette vidéo n’est plus dans le catalogue.')); }
    formulaire($('#ft', m), 'temoignages', 'Merci. Votre témoignage sera publié après validation.');
    getDocs(query(collection(db, 'temoignages'), where('approved', '==', true))).then(s => { if (s.size) $('#tm', m).innerHTML = s.docs.map(d => `<blockquote><p>${esc(d.data().texte)}</p><cite>${esc(d.data().nom)}</cite></blockquote>`).join(''); }).catch(() => {});
    return () => clearTimeout(t);
  },

  telechargements(m) {
    const tracer = async () => {
      const D = telecharges(), W = dejaVues().filter(v => !D.some(x => x.id === v.id));
      const ligne = (v, ou) => { const a = v.dl.audio && !v.dl.video; return `<article class="v rang dl" data-id="${esc(v.id)}" data-ou="${ou}"><a href="${esc(lien(v))}" class="vue"><span class="cadre${vignette(v) ? '' : ' sans'}">${vignette(v) ? `<img loading="lazy" src="${esc(vignette(v))}" alt="" width="320" height="180">` : ''}${v.s ? `<span class="temps">${duree(v.s)}</span>` : ''}</span><span class="lib"><b>${esc(v.t)}</b><small>${esc(sous(v))}</small><small>${icone(a ? 'casque' : 'video', 'mini-ic')} ${Object.keys(v.dl).map(t => t === 'audio' ? 'Audio' : 'Vidéo').join(' et ')}${tailleDe(v) ? ', ' + poids(tailleDe(v)) : ''}</small></span></a><button class="rond ec" aria-label="Écouter">${icone('casque')}</button><button class="rond points" aria-label="Options">${icone('points')}</button></article>`; };
      $('#dl', m).innerHTML = D.length ? D.map(v => ligne(v, 'saved')).join('') : `<div class="vide-p">${icone('hors')}<h3>Rien de téléchargé pour l’instant</h3><p>Ouvrez une vidéo et touchez « Télécharger ». Elle restera ici, même sans connexion.</p><div class="bar"><a class="btn" href="medias.html?f=dispo">Voir les vidéos téléchargeables</a></div></div>`;
      $('#vues', m).innerHTML = W.length ? W.map(v => ligne(v, 'vus')).join('') : '<p class="rien">Les vidéos de l’Église que vous regardez jusqu’à la moitié sont gardées ici toutes seules, pour les revoir sans connexion.</p>';
      $('#tout', m).hidden = D.length < 2;
      const p = await place();
      $('#place', m).innerHTML = `<div class="jauge"><i style="width:${Math.min(100, p.pris / (p.pris + p.vues + p.libre || 1) * 100)}%"></i><i class="b" style="width:${Math.min(100, p.vues / (p.pris + p.vues + p.libre || 1) * 100)}%"></i></div><p class="doux">Téléchargements : ${poids(p.pris) || '0 Mo'}. Gardées après lecture : ${poids(p.vues) || '0 Mo'}.${p.libre ? ` Encore ${poids(p.libre)} possibles.` : ''}</p>`;
      file();
    };
    const file = () => { const b = $('#encours', m); const L = TOUT.filter(v => enCours(v.id)); b.innerHTML = L.map(v => { const x = enCours(v.id); return `<div class="encours"><span><b>${esc(v.t)}</b><small>${x.recu ? `${poids(x.recu)} sur ${poids(x.total) || '…'}` : 'En attente'}</small></span><progress max="1" value="${x.part || 0}"></progress><button class="rond" data-stop="${esc(v.id)}" aria-label="Annuler">${icone('fermer')}</button></div>`; }).join(''); };
    const maj = e => e.detail.part === undefined ? tracer() : file();
    bus.addEventListener('etat', maj);
    m.onclick = async e => {
      const s = e.target.closest('[data-stop]'); if (s) return annuler(s.dataset.stop);
      const c = e.target.closest('.dl'); if (!c) return;
      const ou = c.dataset.ou, L = ou === 'saved' ? telecharges() : dejaVues(), v = L.find(x => x.id === c.dataset.id);
      if (e.target.closest('.ec')) return ouvrir(v, { mode: 'audio', suite: aPartir(L, v) });
      if (e.target.closest('.vue')) { e.preventDefault(); e.stopPropagation(); return ouvrir(v, { mode: v.dl.video ? undefined : 'audio', suite: aPartir(L, v) }); }
      if (e.target.closest('.points')) {
        if (ou === 'saved') return menu(v.id, L);
        const d = feuille(`<h2 class="court">${esc(v.t)}</h2><div class="choix menu"><button data-r>${icone('corbeille')}<span><b>Retirer de l’appareil</b></span></button><button data-m>${icone('points')}<span><b>Autres options</b></span></button></div>`);
        $('[data-r]', d).onclick = () => { d.close(); retirer(v.id, 'vus'); }; $('[data-m]', d).onclick = () => { d.close(); menu(v.id, L); };
      }
    };
    $('#tout', m).onclick = () => { const L = telecharges(); ouvrir(L[0], { mode: 'audio', suite: L.slice(1) }); };
    const g = $('#garder', m), l = $('#limite', m), q = $('#leger', m), ec = $('#ecran', m);
    g.checked = lire('garder', true); g.onchange = () => ecrire('garder', g.checked);
    q.checked = lire('leger', true); q.onchange = () => ecrire('leger', q.checked);
    ec.checked = lire('ecran', true); ec.onchange = () => ecrire('ecran', ec.checked);
    l.value = lire('limite', 500); l.onchange = async () => { ecrire('limite', +l.value); await limiter(); tracer(); };
    $('#vider', m).onclick = async () => { if (await confirmer('Vider les vidéos gardées ?', 'Vos téléchargements ne seront pas touchés.', 'Vider')) { for (const v of dejaVues()) await retirer(v.id, 'vus'); tracer(); } };
    videosDeSuite(); tracer();
    return () => bus.removeEventListener('etat', maj);
  },

  bibliotheque(m) {
    const tracer = () => {
      const t = id => TOUT.find(v => v.id === id), D = [...telecharges(), ...dejaVues().filter(v => !lire('saved', {})[v.id])], f = lire('fav', []).map(t).filter(Boolean), h = historique().map(x => t(x.id)).filter(Boolean);
      $('#f1', m).innerHTML = f.map(v => carte(v)).join('') || '<p class="rien">Aucun favori pour le moment.</p>';
      $('#f2', m).innerHTML = D.map(v => carte(v)).join('') || '<p class="rien">Aucun téléchargement. Les vidéos et audios publiés par l’Église peuvent être enregistrés ici.</p>';
      $('#f3', m).innerHTML = h.slice(0, 30).map(v => carte(v, 'rang')).join('') || '<p class="rien">Ce que vous regardez apparaîtra ici.</p>';
      $('#effacer', m).hidden = !h.length;
    };
    const moi = () => { $('#carte-moi', m).innerHTML = MOI ? `<span class="rg ${rang()}">${NOMS[rang()]}</span><p><b>${esc(MOI.email)}</b></p><p class="doux">${rang() === 'fidele' ? 'Soutenez l’œuvre pour ouvrir les téléchargements.' : 'Merci. Votre soutien garde l’œuvre en ligne.'}</p><a class="btn creux" href="compte.html">Mon compte</a>` : `<p>Un compte garde la trace de votre soutien et ouvre les téléchargements.</p><a class="btn creux" href="compte.html">Se connecter / S’inscrire</a>`; };
    moi(); const fin = suivre(moi), maj = () => tracer();
    videosDeSuite(); tracer(); videos().then(tracer);
    bus.addEventListener('etat', maj); addEventListener('media-fini', maj); addEventListener('favoris', maj);
    $('#effacer', m).onclick = async () => { if (await confirmer('Effacer l’historique ?', 'Vos favoris et téléchargements restent.', 'Effacer')) { ecrire('hist', []); tracer(); } };
    const g = $('#grand', m);
    g.checked = localStorage.getItem('grand') === '1'; g.onchange = () => { localStorage.setItem('grand', g.checked ? '1' : '0'); document.documentElement.classList.toggle('grand', g.checked); };
    return () => { fin(); bus.removeEventListener('etat', maj); removeEventListener('media-fini', maj); removeEventListener('favoris', maj); };
  },

  actualites(m) {
    reglages().then(() => { if (CFG.liveUrl || CFG.direct) $('#live', m).innerHTML = `<a class="btn" href="tv.html">${icone('direct')} Un direct est en cours : regarder</a>`; });
    const tracer = L => { if (L.length) $('#ac', m).innerHTML = L.map(a => `<article class="actu">${/^https:/.test(a.image || '') ? `<img loading="lazy" src="${esc(a.image)}" alt="">` : ''}<div><small>${esc(a.quand || quand(a.date))}</small><h2>${esc(a.titre)}</h2><p>${esc(a.texte)}</p>${/^https:/.test(a.lien || '') ? `<a class="btn" target="_blank" rel="noopener" href="${esc(a.lien)}">Regarder</a>` : ''}</div></article>`).join(''); };
    tracer(lire('c:actus', []));
    getDocs(collection(db, 'actus')).then(s => { const L = s.docs.map(d => d.data()).sort((a, b) => b.date - a.date); ecrire('c:actus', L); tracer(L); }).catch(() => {});
  },

  eglise(m) {
    const f = () => { if (CFG.resp) $('#rs', m).innerHTML = CFG.resp.split('\n').filter(x => x.trim()).map(l => { const [n, g] = l.split('|'); return `<div><h3>${esc(n.trim())}</h3><small>${esc((g || '').trim())}</small></div>`; }).join(''); };
    f(); reglages().then(f);
    $('#voir-comite', m).onclick = () => feuille(`<img class="grande-img" src="${esc($('#voir-comite img', m).src)}" alt="Comité de l’Église">`, { large: true });
    if (location.hash) setTimeout(() => viser(location.hash));
  },

  fondation(m) { formulaire($('#fm', m), 'membres', 'Merci. Nous vous recontacterons.'); },
  contact(m) { formulaire($('#fc', m), 'messages', 'Message envoyé. Merci.'); },

  soutenir(m) {
    const f = $('#fs', m);
    m.onclick = e => {
      const b = e.target.closest('[data-num]'), t = e.target.closest('[data-m]');
      if (b) navigator.clipboard.writeText(b.dataset.num).then(() => { b.lastChild.textContent = ' Numéro copié'; });
      if (t) { f.montant.value = t.dataset.m; $$('.montants button', m).forEach(x => x.setAttribute('aria-pressed', x === t)); }
    };
    const voir = () => {
      $('#raison', m).textContent = CFG.raison || RAISON;
      $('#seuil', m).textContent = +CFG.seuil > 0 ? `À partir de ${fcfa(CFG.seuil)} au total` : 'Montant bientôt annoncé';
      $$('.rangs > div', m).forEach(l => l.classList.toggle('mien', !!MOI && l.dataset.r === rang()));
      $('#sans', m).hidden = !!MOI; $('#avec', m).hidden = !MOI;
      if (MOI) $('#avec', m).textContent = `Ce soutien sera rattaché au compte ${MOI.email}. Dès que nous l’avons vérifié, vos téléchargements s’ouvrent.`;
      const L = mesEnvois();
      $('#envois', m).innerHTML = L.length ? `<h3>Mes envois</h3><ul class="envois">${L.map(x => `<li><b>${x.montant ? fcfa(x.montant) : esc(x.choix)}</b><span>${quand(x.date)}</span><em class="${x.confirme ? 'valide' : 'attente'}">${x.confirme ? 'Confirmé' : 'En vérification'}</em></li>`).join('')}</ul>` : '';
    };
    voir(); reglages().then(voir); const fin = suivre(voir);
    f.choix.onchange = () => { f.message.value = 'Bonjour, mon choix : ' + f.choix.value + '.'; };
    formulaire(f, 'messages', 'Merci pour votre soutien. Message envoyé.', d => rattacher({ ...d, ...(d.montant && { montant: +String(d.montant).replace(/\D/g, '') || 0 }) }), d => { noterEnvoi(d); voir(); $$('.montants button', m).forEach(x => x.setAttribute('aria-pressed', false)); });
    return fin;
  },

  compte(m) {
    const q = s => $(s, m);
    const voir = () => {
      q('#login').hidden = !!MOI; q('#app').hidden = !MOI;
      if (!MOI) return;
      q('#adm').hidden = !MOI.admin;
      q('#moi').innerHTML = `<span class="rg ${rang()}">${NOMS[rang()]}</span><p><b>${esc(MOI.email)}</b></p><p class="doux">${MOI.admin ? 'Compte administrateur.' : rang() === 'fidele' ? 'Vous regardez tout librement. Les téléchargements s’ouvrent à ceux qui soutiennent l’œuvre.' : rang() === 'soutien' ? 'Merci. Vos téléchargements sont ouverts.' : 'Merci. Téléchargement et export sont ouverts.'}</p>`;
    };
    voir(); const fin = suivre(voir);
    let api; if (MOI || navigator.onLine) compte().then(a => { api = a; voir(); }).catch(() => {});
    const ERR = { 'auth/invalid-credential': 'E-mail ou mot de passe incorrect.', 'auth/wrong-password': 'E-mail ou mot de passe incorrect.', 'auth/user-not-found': 'Aucun compte à cet e-mail.', 'auth/email-already-in-use': 'Un compte existe déjà à cet e-mail. Touchez « Se connecter ».', 'auth/weak-password': 'Choisissez un mot de passe de 6 caractères au moins.', 'auth/too-many-requests': 'Trop d’essais. Patientez quelques minutes.', 'auth/network-request-failed': 'Pas de connexion.' };
    const erreur = x => q('#err').textContent = ERR[x.code] || 'Connexion impossible pour le moment.';
    q('#login').onsubmit = async e => { e.preventDefault(); const f = e.target; q('#err').textContent = ''; try { api ??= await compte(); await api[e.submitter?.value === 'up' ? 'inscrire' : 'entrer'](f.em.value.trim(), f.pw.value); dire('Bienvenue.'); } catch (x) { erreur(x); } };
    q('#oubli').onclick = async () => { const em = q('#login').em.value.trim(); if (!em) return q('#err').textContent = 'Écrivez d’abord votre e-mail.'; try { api ??= await compte(); await api.oublier(em); q('#err').textContent = 'Un e-mail vient de partir pour changer le mot de passe.'; } catch (x) { erreur(x); } };
    q('#out').onclick = () => api?.sortir();
    const o = $$('.segments button', m); o.forEach(b => b.onclick = () => { o.forEach(x => x.setAttribute('aria-pressed', x === b)); q('#pf').hidden = b.dataset.o !== 'pf'; q('#xf').hidden = b.dataset.o !== 'xf'; });
    const proposer = d => addDoc(collection(db, 'propositions'), { ...d, uid: MOI.uid, email: MOI.email, date: Date.now(), approved: false });
    q('#xf').onsubmit = async e => { e.preventDefault(); try { await proposer(Object.fromEntries(new FormData(e.target))); e.target.reset(); dire('Merci. Votre envoi attend la validation.'); } catch { dire('Envoi impossible. Réessayez.'); } };
    q('#pf').onsubmit = async e => {
      e.preventDefault(); const f = e.target, x = q('#file').files[0], g = q('#pg'), b = q('#sb');
      if (x.size > 1e8) return dire('Fichier trop lourd : 100 Mo au maximum.');
      g.hidden = false; b.disabled = true;
      try {
        const { televerser } = await import('./envoi.js');
        const r = await televerser(x, p => { g.value = p; q('#msg').textContent = `Téléversement en cours : ${Math.round(p * 100)} %`; });
        const d = Object.fromEntries(new FormData(f)); delete d.file;
        await proposer({ ...d, ...r }); f.reset(); q('#msg').textContent = ''; dire('Merci. Votre envoi attend la validation.');
      } catch { q('#msg').textContent = 'L’envoi n’a pas abouti. Réessayez.'; }
      g.hidden = true; b.disabled = false;
    };
    return fin;
  }
};

/* Vignette absente : le logo prend la place. */
addEventListener('error', e => { const c = e.target.closest?.('.cadre'); if (c && e.target.tagName === 'IMG') { e.target.remove(); c.classList.add('sans'); } else if (e.target.closest?.('.sv')) e.target.style.visibility = 'hidden'; }, true);

/* ------------------------------------------------------------------ Entrée, installation, avis */
function ouverture() {
  const I = $('#intro');
  if (!I) return;
  const S = [['logo-focus.webp', 'Bienvenue sur URHCFocus', 'Tous les contenus de notre assemblée réunis, pour rester concentrés et unis.', 7], [CFG.logo || 'logo-urhc.webp', 'Union Renaissance d’Hommes en Christ', 'Repentance et vie éternelle', 3], [CFG.f1 || 'fondateur.webp', CFG.nom1 || 'Révérend Kossoko, fondateur', 'En 1973, une œuvre naît au Bénin.', 5], [CFG.s1 || 'successeur.webp', CFG.nom2 || 'Révérend Léonard Amoussougan', 'Il conduit aujourd’hui l’Église.', 5], [CFG.comite || 'comite.webp', 'Le comité', 'Ensemble au service de l’œuvre.', 5], ['fredy.webp', 'Frédy Amoussou et son équipe', 'Conception et développement, PDG de NovaSavoir', 5]];
  let i = 0, t;
  document.documentElement.classList.add('fige');
  const fin = () => { clearTimeout(t); sessionStorage.intro = 1; document.documentElement.classList.remove('fige'); I.classList.add('part'); setTimeout(() => { I.remove(); if (reveil && !muette()) tele()?.sonner(); ambiance(); }, 500); };
  const suite = () => {
    if (i >= S.length) return fin();
    const [f, h, p, d] = S[i++];
    $('#sl').innerHTML = `<div class="n${i}" style="animation-duration:${d}s"><img src="${esc(f)}" alt=""><h2>${esc(h)}</h2><p>${esc(p)}</p></div>`;
    if (S[i]) new Image().src = S[i][0];
    const b = $('.fil', I); b.style.transform = `scaleX(${i / S.length})`; b.style.transitionDuration = d + 's';
    t = setTimeout(suite, d * 1000);
  };
  suite(); $('#skip').onclick = fin;
}
/* Proposition d'installation, en bas de l'écran. */
function installer(invite) {
  const ios = /iphone|ipad/i.test(navigator.userAgent);
  if (sessionStorage.noinst || $('#inst') || matchMedia('(display-mode:standalone)').matches || navigator.standalone || (!invite && !ios)) return;
  const b = document.createElement('div'); b.id = 'inst';
  b.innerHTML = `<img src="logo-focus.webp" alt="" width="44" height="44"><b>${invite ? 'Installez URHCFocus sur cet appareil' : 'Installer : touchez Partager, puis « Sur l’écran d’accueil »'}</b><div class="bar">${invite ? '<button data-oui>Installer</button>' : ''}<button class="creux" data-non>Plus tard</button></div>`;
  document.body.append(b);
  $('[data-non]', b).onclick = () => { sessionStorage.noinst = 1; b.remove(); };
  if (invite) $('[data-oui]', b).onclick = () => { invite.prompt(); b.remove(); };
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer(e); });
addEventListener('appinstalled', () => $('#inst')?.remove());

function avis() {
  if (Date.now() < +lire('avis', 0)) return;
  setTimeout(function montrer() {
    if (estPlein() || $('dialog[open]') || $('#intro') || $('#inst') || document.hidden || !navigator.onLine || document.body.dataset.page === 'compte') return setTimeout(montrer, 30000);
    const b = document.createElement('div'); b.id = 'av';
    b.innerHTML = `<b>Que pensez-vous d’URHCFocus ?</b><div class="etoiles" role="group" aria-label="Votre note">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}" aria-label="${n} étoiles">${icone('etoile')}</button>`).join('')}</div><textarea rows="2" maxlength="1000" placeholder="Votre commentaire (facultatif)" aria-label="Votre commentaire"></textarea><div class="bar"><button data-ok disabled>Envoyer</button><button class="creux" data-non>Plus tard</button></div>`;
    document.body.append(b);
    let n = 0; const close = j => { ecrire('avis', Date.now() + j * 864e5); b.remove(); };
    $('.etoiles', b).onclick = e => { const x = e.target.closest('[data-n]'); if (!x) return; n = +x.dataset.n; $$('.etoiles button', b).forEach(y => y.classList.toggle('actif', +y.dataset.n <= n)); $('[data-ok]', b).disabled = false; };
    $('[data-non]', b).onclick = () => close(7);
    $('[data-ok]', b).onclick = () => { const x = { nom: 'Avis', message: `${n} étoile(s) sur 5. ${$('textarea', b).value}` }; addDoc(collection(db, 'messages'), { ...x, approved: false, date: Date.now() }).catch(() => {}); courriel(x, 'Avis').catch(() => {}); close(365); dire('Merci pour votre avis.'); };
  }, 90000);
}
function reseau() { document.documentElement.classList.toggle('hors', !navigator.onLine); ambiance(); }
addEventListener('online', () => { reseau(); dire('Connexion retrouvée.'); lancerSiUtile(); });
addEventListener('offline', () => { reseau(); dire('Hors connexion. Ce qui est sur l’appareil reste disponible.'); });
const lancerSiUtile = () => { if (['index', 'tv'].includes(document.body.dataset.page) && !enLecture()) { quitter(); const t = $('#tele'); if (t) t.outerHTML = ECRAN; lancer(); } };

history.replaceState({ page: actuelle, ...history.state, lecteur: undefined }, '');
function menuOuvert(o) { $('#ln').classList.toggle('open', o); $('#mn').setAttribute('aria-expanded', o); }
$('#mn').onclick = () => menuOuvert(!$('#ln').classList.contains('open'));
document.addEventListener('pointerdown', e => { if (!e.target.closest('#tete')) menuOuvert(false); });
$('#bk').onclick = () => history.length > 1 ? history.back() : aller('index.html');
ouverture(); lancer(); installer(); avis(); reseau();
if (MOI) actualiser().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
