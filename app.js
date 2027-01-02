/* URHCFocus : navigation sans rechargement, pages, accueil qui change, musique d'ambiance. */
import { addDoc, collection, doc, getDoc, getDocs, query, where } from './firebase.js';
import { db, $, $$, esc, icone, dire, feuille, formulaire, lire, ecrire, hasard, melanger, nombre, duree, poids, quand, whatsapp, courriel, confirmer, norm, muette, attente } from './base.js';
import { CFG, enVue, enDirect, bientot, TOUT, reglages, videos, videosDeSuite, avecChoisies, trouver, correspond, carte, compteurs, seulAudio, marqueAudio, jour, aFichier, vignette, lien, sous, historique, position } from './donnees.js';
import { agrandir, ouvrir, menu, auHasard, enLecture, estPlein, reduireVue, pause, repetition, repeter, melange } from './lecteur.js';
import { embellir, qualite } from './image.js';
import { pourVous, connait, profil } from './gouts.js';
import { bus, telecharges, dejaVues, tailleDe, enCours, annuler, retirer, place, limiter, garde, attendues, oublierAttente, guetter } from './horsligne.js';
import { MOI, compte, suivre, rang, NOMS, rattacher, noterEnvoi, carteCle, actualiser } from './soutien.js';
import { allumer, ECRAN, tele, presence } from './tele.js';

/* ------------------------------------------------------------------ Musique d'ambiance : chaque page a la sienne */
const PISTES = { index: 'son1.mp4', contact: 'son1.mp4', tv: 'son2.mp4', medias: 'son2.mp4', bibliotheque: 'son2.mp4', fondation: 'son4.mp3', soutenir: 'son4.mp3' };
const fond = new Audio(); fond.loop = true; fond.volume = .5; fond.preload = 'none';
let occupe = false, reveil = false;
const avecTele = () => !!tele()?.prete();
function bouton() { const t = avecTele() && !enLecture() ? !tele().muet() : !fond.paused; const b = $('#snd'), m = t ? 'Couper le son' : 'Activer le son'; if (b.title !== m) { b.title = m; b.setAttribute('aria-label', m); b.innerHTML = icone(t ? 'son' : 'coupe'); } }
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
const PAGES = ['index', 'tv', 'eglise', 'medias', 'fondation', 'soutenir', 'contact', 'actualites', 'bibliotheque', 'partenaires', 'apropos', 'compte'];
/* Un « j’aime » ou une vue de plus se voit aussitôt sur toutes les cartes de la page. */
addEventListener('compte', e => { const v = TOUT.find(x => x.id === e.detail); if (v) for (const c of document.querySelectorAll(`.v[data-id="${CSS.escape(v.id)}"] .cpt`)) c.innerHTML = compteurs(v); });
const nomDe = u => { const n = new URL(u, location).pathname.split('/').pop().replace('.html', ''); return n || 'index'; };
let quitter = () => {}, actuelle = location.pathname + location.search, tour = 0;
const interne = a => a && a.origin === location.origin && !a.target && !a.hasAttribute('download') && PAGES.includes(nomDe(a.href));

/* Une nouvelle ouverture, ou une page actualisée, donne un nouveau choix de vidéos. */
if (performance.getEntriesByType('navigation')[0]?.type === 'reload') delete sessionStorage.graine;
const graine = () => sessionStorage.graine ||= String(Date.now());

async function aller(url, { retour = false, y = 0 } = {}) {
  if (/telechargements\.html/.test(url)) url = 'bibliotheque.html';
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
/* Six vidéos, puis « Voir plus » : la page reste légère. */
const PAS = 6;
function mur(boite, L, rendu = v => carte(v), pas = PAS) {
  let n = pas; const suite = boite.nextElementSibling?.matches('.vp') ? boite.nextElementSibling : null;
  suite?.remove();
  boite.innerHTML = L.slice(0, n).map(rendu).join('');
  if (L.length <= n) return;
  boite.insertAdjacentHTML('afterend', '<p class="centre vp"><button class="creux">Voir plus</button></p>');
  const b = boite.nextElementSibling;
  b.firstChild.onclick = () => { boite.classList.remove('defile'); boite.insertAdjacentHTML('beforeend', L.slice(n, n += pas).map(rendu).join('')); if (L.length <= n) b.remove(); };
}
/* Un long texte se lit en entier d'un toucher. */
function replier() {
  if (innerWidth > 640) return;
  $$('main .chapo, main .long').forEach(e => {
    if (e.dataset.pli || e.textContent.length < 170) return;
    e.dataset.pli = 1; e.classList.add('pli');
    e.insertAdjacentHTML('afterend', '<button class="lien">Lire la suite</button>');
    e.nextElementSibling.onclick = x => { e.classList.remove('pli'); x.target.remove(); };
  });
}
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
  reglages().then(() => { textes(); replier(); });
  apparaitre(); ambiance();
}

/* ------------------------------------------------------------------ Accueil : jamais deux fois le même */
const MODELES = () => innerWidth < 900 ? ['rail', 'rail large', 'rail'] : ['rail', 'mosaique', 'rail large', 'affiche'];
const de = p => (/^[aeiouyéèêàâîôûh]/i.test(p) ? 'd’' : 'de ') + p;
const rangee = (t, L, modele, suite = '') => {
  const n = { mosaique: 5, affiche: 4 }[modele] || 6;
  L = L.slice(0, n);
  const c = modele === 'affiche' ? carte(L[0], 'grande') + `<div class="pile">${L.slice(1).map(v => carte(v, 'rang')).join('')}</div>`
    : L.map((v, i) => modele === 'mosaique' ? carte(v, i ? '' : 'grande') : modele === 'classement' ? carte(v, 'numero', i + 1) : modele === 'colonnes' ? carte(v, 'rang') : carte(v)).join('');
  return `<section class="s bloc"><div class="bloc-t"><h2 class="t">${esc(t)}</h2>${suite ? `<a href="${esc(suite)}">Tout voir</a>` : ''}</div><div class="${modele}">${c}</div></section>`;
};
/* « À l'affiche » : le choix de l'administration. */
let affiche = [];
const choisies = (V, ids) => (ids || []).map(i => V.find(v => v.id === i)).filter(Boolean);
function composer(V) {
  const g = graine(), r = hasard(g), vus = new Set(lire('montres', [])), gout = profil(V);
  const P = V.filter(v => enVue(v) && v.s > 0), neuf = L => melanger(L, r).map(v => [v, Math.min(2, gout(v)) + r() * 2 - (vus.has(v.id) ? 1.5 : 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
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
  const aime = x => x[1].slice(0, 6).reduce((a, v) => a + Math.min(2, gout(v)), 0) / 6, S = [...pool, ...fixes].map(x => [x, r() * 2 + aime(x)]).sort((a, b) => b[1] - a[1]).map(x => x[0]), M = melanger(MODELES(), r), pris = new Set(affiche), montre = affiche.slice(0, PAS);
  let i = 0;
  const html = S.map(([t, L, s]) => {
    const l = L.filter(v => !pris.has(v.id)); if (l.length < 5) return '';
    const m = t === 'Les plus regardées' ? 'classement' : M[i++ % M.length]; l.slice(0, PAS).forEach(v => { pris.add(v.id); if (i < 3) montre.push(v.id); });
    return rangee(t, l, m, s === 'medias.html?q=' ? '' : s);
  }).filter(Boolean);
  if (sessionStorage.montre !== g) { sessionStorage.montre = g; ecrire('montres', [...montre, ...vus].slice(0, 220)); }
  return html;
}
const reprendre = () => historique().filter(h => position(h.id)).map(h => TOUT.find(v => v.id === h.id)).filter(Boolean).slice(0, PAS);
/* Tout ce qui se lit sans connexion : téléchargé, ou gardé après une lecture. La dernière regardée d'abord. */
const surAppareil = () => { const D = telecharges(), H = historique().map(h => h.id), r = v => { const i = H.indexOf(v.id); return i < 0 ? 1e6 : i; }; return [...D, ...dejaVues().filter(v => !D.some(x => x.id === v.id))].sort((a, b) => r(a) - r(b)); };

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

/* Le direct en cours, ou le prochain rendez-vous. */
const annonceDirect = () => enDirect() ? `<a class="btn" href="tv.html">${icone('direct')} En direct : ${esc(CFG.liveTitle || 'URHCFocus')}</a>`
  : bientot() ? `<p class="rdv">${icone('horloge')}<span><b>${esc(CFG.liveTitle || 'Direct')}</b><small>En direct le ${new Date(+CFG.liveAt).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</small></span></p>` : '';
const PAGE = {
  index(m) {
    let eteindre = allumer(m), fini = false;
    const rallumer = () => { $('#tele', m).outerHTML = ECRAN; eteindre = allumer(m); };
    addEventListener('tv-change', rallumer);
    semaine(m); reglages().then(() => { if (!fini) setTimeout(() => semaine(m)); });
    const tracer = () => {
      if (fini) return;
      const hors = !navigator.onLine, R = reprendre(), D = surAppareil(), A = choisies(TOUT, CFG.homeIds), P = $('#pour-vous', m), F = $('#affiche', m);
      $('#sur-appareil', m).innerHTML = hors ? `<section class="s bloc"><div class="bloc-t"><h2 class="t">Sur votre appareil</h2></div>${D.length ? '<div class="mur"></div>' : `<div class="vide-p">${icone('wifi')}<h3>Vous êtes hors connexion</h3><p>Les vidéos que vous regardez ou téléchargez viendront ici.</p></div>`}</section>` : '';
      if (hors) { if (D.length) mur($('#sur-appareil .mur', m), D); for (const x of ['#reprise', '#rangees']) $(x, m).innerHTML = ''; P.hidden = F.hidden = true; return; }
      $('#reprise', m).innerHTML = R.length ? rangee('Reprendre', R, 'rail', 'bibliotheque.html') : '';
      const T = pourVous(TOUT, graine()).filter(v => !A.slice(0, PAS).includes(v) && !R.includes(v)).slice(0, 60);
      affiche = [...A.slice(0, PAS), ...T.slice(0, PAS)].map(v => v.id);
      P.hidden = !T.length; mur($('.mur', P), T);
      F.hidden = !A.length; mur($('.mur', F), A);
      /* Dès que les goûts sont connus, « Pour vous » passe devant. */
      const [un, deux] = connait() || !A.length ? [P, F] : [F, P];
      un.after(deux); $('.mur', un).classList.remove('defile'); $('.mur', deux).classList.add('defile');
      const S = composer(TOUT), B = $('#rangees', m); let n = 2;
      B.innerHTML = S.slice(0, n).join('') + (S.length > n ? '<p class="centre vp"><button class="creux">Voir plus</button></p>' : '');
      const b = $('.vp button', B); if (b) b.onclick = () => { b.parentElement.insertAdjacentHTML('beforebegin', S.slice(n, n += 2).join('')); if (S.length <= n) b.parentElement.remove(); };
      apparaitre();
    };
    videosDeSuite(); tracer();
    reglages().then(() => { const o = $('#direct-a', m); if (o) o.innerHTML = bientot() ? annonceDirect() : ''; });
    videos().then(() => avecChoisies(CFG.homeIds)).then(tracer);
    getDocs(collection(db, 'actus')).then(s => {
      const L = s.docs.map(d => d.data()).sort((a, b) => b.date - a.date).slice(0, 3);
      if (L.length && !fini) $('#nouvelles', m).innerHTML = `<section class="s bloc"><div class="bloc-t"><h2 class="t">Actualités</h2><a href="actualites.html">Toutes les actualités</a></div><div class="nouvelles">${L.map(a => `<a href="actualites.html"><small>${esc(a.quand || quand(a.date))}</small><b>${esc(a.titre)}</b><span>${esc(a.texte || '')}</span></a>`).join('')}</div></section>`;
    }).catch(() => {});
    return () => { fini = true; removeEventListener('tv-change', rallumer); eteindre(); };
  },

  tv(m) {
    let eteindre = allumer(m);
    const dire_ = () => { $('#direct-a', m).innerHTML = bientot() ? annonceDirect() : ''; };
    reglages().then(dire_);
    const rallumer = () => { $('#tele', m).outerHTML = ECRAN; eteindre = allumer(m); reglages(true).then(dire_); };
    addEventListener('tv-change', rallumer);
    return () => { removeEventListener('tv-change', rallumer); eteindre(); };
  },

  medias(m) {
    const q = new URLSearchParams(location.search), F = { cat: 'Tous les types', g: 'Tous les groupes', p: 'Toutes les paroisses', o: 'Tous les prédicateurs' };
    const e = { q: q.get('q') || '', f: q.get('f') || (navigator.onLine || q.size ? '' : 'hors'), u: false, n: PAS, tri: q.get('tri') || '' };
    for (const k in F) e[k] = q.get(k) || '';
    let V = videosDeSuite(), L = [];
    const champ = $('#q', m), liste = $('#liste', m);
    champ.value = e.q;
    const options = () => { for (const k in F) { const s = $('#' + k, m); s.innerHTML = `<option value="">${F[k]}</option>` + [...new Set(V.filter(v => !e.u || v.u).map(v => v[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(x => `<option ${x === e[k] ? 'selected' : ''}>${esc(x)}</option>`).join(''); } };
    const tracer = () => {
      const fav = lire('fav', []), ch = e.q.trim(), S = lire('saved', {}), W = lire('vus', {}), libre = !ch && !e.f && !e.tri && Object.keys(F).every(k => !e[k]);
      const base = e.f === 'hors' ? [...V, ...telecharges().filter(x => !V.some(v => v.id === x.id))] : V;
      L = base.filter(v => (!e.u || v.u || ch || e.f === 'fav' || e.f === 'hors') && (e.f !== 'fav' || fav.includes(v.id)) && (e.f !== 'hors' || v.id in S || v.id in W) && (e.f !== 'dispo' || aFichier(v)) && (!ch || correspond(v, ch)) && Object.keys(F).every(k => !e[k] || v[k] === e[k]));
      if (e.tri === 'vues') L = [...L].sort((a, b) => b.n - a.n);
      if (e.tri === 'hasard') L = melanger(L, hasard(e.g0 ||= Math.random()));
      else if (libre) {
        /* Les vidéos choisies par l'administration, mêlées à celles que la personne aime. */
        const T = choisies(V, CFG.medIds), G = pourVous(V, graine()).filter(v => !T.includes(v)), deja = new Set(), M = [];
        if (connait()) for (let i = 0; i < T.length; i++) M.push(...G.slice(i * 2, i * 2 + 2), T[i]); else M.push(...T);
        L = [...M, ...G, ...L].filter(v => !deja.has(v.id) && deja.add(v.id));
      }
      $('#nb', m).innerHTML = `${nombre(L.length)} vidéo${L.length > 1 ? 's' : ''}${ch ? ` pour « ${esc(ch)} » <button class="effacer creux">Effacer</button>` : ''}`;
      liste.innerHTML = L.slice(0, e.n).map(v => carte(v)).join('') || `<p class="rien">${e.f === 'dispo' ? 'Les premières vidéos téléchargeables arrivent. Touchez « Télécharger » sur une vidéo pour la demander.' : e.f === 'fav' ? 'Aucun favori pour le moment.' : e.f === 'hors' ? 'Rien sur cet appareil pour le moment.' : 'Aucune vidéo. Retirez un filtre.'}</p>`;
      $('#more', m).hidden = L.length <= e.n; $('#end', m).hidden = L.length > e.n || !L.length;
      $$('.puces button', m).forEach(b => b.setAttribute('aria-pressed', b.dataset.f !== undefined ? b.dataset.f === e.f : b.dataset.tri === e.tri));
    };
    options(); tracer();
    let t; const neuf = () => { e.n = PAS; tracer(); };
    /* Recherche au fil de la frappe ; le bouton cherche dans toutes les vidéos. */
    champ.oninput = () => { clearTimeout(t); t = setTimeout(() => { e.q = champ.value; neuf(); }, 180); };
    const toutes = async () => { if (V.complet) return; V = await videos({ toutes: true }); V.complet = true; options(); tracer(); };
    $('#recherche', m).onsubmit = async x => { x.preventDefault(); champ.blur(); e.q = champ.value; e.f = ''; await toutes(); neuf(); };
    $('#more', m).onclick = () => { const a = e.n; e.n += PAS; liste.insertAdjacentHTML('beforeend', L.slice(a, e.n).map(v => carte(v)).join('')); $('#more', m).hidden = L.length <= e.n; $('#end', m).hidden = L.length > e.n; };
    for (const k in F) $('#' + k, m).onchange = x => { e[k] = x.target.value; neuf(); };
    $('.puces', m).onclick = x => { const b = x.target.closest('button'); if (!b) return; if (b.dataset.f !== undefined) e.f = e.f === b.dataset.f ? '' : b.dataset.f; else { e.tri = e.tri === b.dataset.tri ? '' : b.dataset.tri; e.g0 = 0; } neuf(); };
    $('#nb', m).onclick = x => { if (x.target.tagName === 'BUTTON') { champ.value = e.q = ''; neuf(); } };
    $('#u', m).onchange = async x => { e.u = x.target.checked; await toutes(); options(); neuf(); };
    videos().then(toutes).catch(() => {});
    const id = q.get('v');
    if (id && !enLecture()) { history.replaceState({ page: 'medias.html' }, '', 'medias.html'); actuelle = location.pathname; Promise.race([videos().catch(() => {}), new Promise(k => setTimeout(k, 2500))]).then(() => trouver(id)).then(v => v ? ouvrir(v) : dire('Cette vidéo n’est plus dans le catalogue.')); }
    formulaire($('#ft', m), 'temoignages', 'Merci. Votre témoignage sera publié après validation.');
    getDocs(query(collection(db, 'temoignages'), where('approved', '==', true))).then(s => { if (s.size) $('#tm', m).innerHTML = s.docs.map(d => `<blockquote><p>${esc(d.data().texte)}</p><cite>${esc(d.data().nom)}</cite></blockquote>`).join(''); }).catch(() => {});
    return () => clearTimeout(t);
  },

  bibliotheque(m) {
    let o = lire('biblio', '') || (telecharges().length ? 'dl' : 'vues'), L = [];
    if (!navigator.onLine && !telecharges().length) o = 'vues';
    const t = id => TOUT.find(v => v.id === id), VIDE = { dl: ['hors', 'Rien de téléchargé', 'Touchez « Télécharger » sous une vidéo.'], vues: ['historique', 'Rien pour le moment', 'Ce que vous regardez vient ici, même sans connexion.'], fav: ['favori', 'Aucun favori', 'Touchez « Favori » sous une vidéo.'] };
    const listes = {
      dl: telecharges,
      vues: () => { const W = lire('vus', {}), S = lire('saved', {}), H = historique().map(h => t(h.id) || W[h.id] || S[h.id]).filter(Boolean); return [...H, ...dejaVues().filter(v => !H.some(x => x.id === v.id))]; },
      fav: () => lire('fav', []).map(i => t(i) || lire('saved', {})[i] || lire('vus', {})[i]).filter(Boolean)
    };
    const ligne = v => { const g = garde(v.id), la = Object.keys(g), s = la.length || aFichier(v), h = historique().find(x => x.id === v.id), a = h?.d ? Math.min(100, h.t / h.d * 100) : 0, im = vignette(v); return `<article class="v rang dl${la.length ? '' : ' loin'}${s ? '' : ' seul'}" data-id="${esc(v.id)}"><a href="${esc(lien(v))}" class="vue"><span class="cadre${im ? '' : ' sans'}">${im ? `<img loading="lazy" src="${esc(im)}" alt="" width="320" height="180">` : ''}${seulAudio(v) || la.length && !g.video ? marqueAudio() : ''}${v.s ? `<span class="temps">${duree(v.s)}</span>` : ''}${a > 2 ? `<i class="avance" style="--a:${a.toFixed(0)}%"></i>` : ''}</span><span class="lib"><b>${esc(v.t)}</b>${la.length || sous(v) ? `<small>${la.length ? `${icone(g.video ? 'video' : 'casque', 'mini-ic')} ${poids(la.reduce((n, k) => n + (g[k].taille || 0), 0)) || 'Sur l’appareil'}` : esc(sous(v))}</small>` : ''}</span></a>${s ? `<button class="rond ec" aria-label="Écouter">${icone('casque')}</button>` : ''}<button class="rond points" aria-label="Options">${icone('points')}</button></article>`; };
    const tracer = async () => {
      L = listes[o]();
      $$('.onglets-b button', m).forEach(b => { b.setAttribute('aria-pressed', b.dataset.o === o); $('em', b).textContent = listes[b.dataset.o]().length || ''; });
      const B = $('#dl', m);
      mur(B, L, ligne);
      if (!L.length) { const [i, a, b] = VIDE[o]; B.innerHTML = `<div class="vide-p">${icone(i)}<h3>${a}</h3><p>${b}</p></div>`; }
      $('#lect', m).hidden = L.length < 2; $('#prep', m).hidden = $('#encours', m).hidden = o !== 'dl';
      $('#effacer', m).hidden = !historique().length; $('#vider', m).hidden = !dejaVues().length;
      touches();
      const A = attendues();
      $('#prep', m).innerHTML = A.map(({ v, type }) => `<div class="encours prep"><span><b>${esc(v.t)}</b><small>${type === 'audio' ? 'Audio' : 'Vidéo'} en préparation</small></span><button class="rond" data-plus="${esc(v.id)}" aria-label="Annuler">${icone('fermer')}</button></div>`).join('');
      file();
      const p = await place();
      $('#place', m).innerHTML = `<div class="jauge"><i style="width:${Math.min(100, p.pris / (p.pris + p.vues + p.libre || 1) * 100)}%"></i><i class="b" style="width:${Math.min(100, p.vues / (p.pris + p.vues + p.libre || 1) * 100)}%"></i></div><p class="doux">Téléchargées : ${poids(p.pris) || '0 Mo'}. Déjà vues : ${poids(p.vues) || '0 Mo'}.</p>`;
    };
    const touches = () => { const r = repetition(); $('[data-l=alea]', m).setAttribute('aria-pressed', melange()); const b = $('[data-l=rep]', m); b.setAttribute('aria-pressed', !!r); b.innerHTML = `${icone(r === 'une' ? 'repeter1' : 'repeter')} ${{ '': 'Répéter', liste: 'Répéter tout', une: 'Répéter un titre' }[r]}`; };
    const file = () => { const b = $('#encours', m), E = TOUT.filter(v => enCours(v.id)); b.innerHTML = E.map(v => { const x = enCours(v.id); return `<div class="encours"><span><b>${esc(v.t)}</b><small>${x.recu ? `${poids(x.recu)} sur ${poids(x.total) || '…'}` : 'En attente'}</small></span><progress max="1" value="${x.part || 0}"></progress><button class="rond" data-stop="${esc(v.id)}" aria-label="Annuler">${icone('fermer')}</button></div>`; }).join(''); };
    const maj = e => e?.detail?.part === undefined ? tracer() : file();
    const jouer = (v, mode) => ouvrir(v, { mode, suite: aPartir(L, v), liste: true });
    m.onclick = async e => {
      const on = e.target.closest('.onglets-b button'); if (on) { o = on.dataset.o; ecrire('biblio', o); return tracer(); }
      const s = e.target.closest('[data-stop]'); if (s) return annuler(s.dataset.stop);
      const pl = e.target.closest('[data-plus]'); if (pl) return oublierAttente(pl.dataset.plus);
      const l = e.target.closest('[data-l]')?.dataset.l;
      if (l === 'rep') { repeter(); return touches(); }
      if (l === 'alea') { ecrire('alea', !melange()); return touches(); }
      if (l) {
        const P = L.filter(v => (navigator.onLine || Object.keys(garde(v.id)).length) && (l !== 'audio' || aFichier(v)));
        if (!P.length) return dire(l === 'audio' ? 'Aucun audio dans cette liste.' : 'Cette liste demande la connexion.');
        const d = melange() ? melanger(P)[0] : P[0];
        return ouvrir(d, { mode: l === 'audio' ? 'audio' : undefined, suite: aPartir(P, d), liste: true });
      }
      const c = e.target.closest('.dl'); if (!c) return;
      const v = L.find(x => x.id === c.dataset.id);
      if (e.target.closest('.ec')) return jouer(v, 'audio');
      if (e.target.closest('.vue')) { e.preventDefault(); e.stopPropagation(); return jouer(v); }
      if (e.target.closest('.points')) {
        if (o !== 'vues') return menu(v.id, L);
        const W = v.id in lire('vus', {}), d = feuille(`<h2 class="court">${esc(v.t)}</h2><div class="choix menu"><button data-r>${icone('corbeille')}<span><b>Retirer de cette liste</b>${W ? '<small>Et de l’appareil</small>' : ''}</span></button><button data-m>${icone('points')}<span><b>Autres options</b></span></button></div>`);
        $('[data-r]', d).onclick = async () => { d.close(); ecrire('hist', historique().filter(h => h.id !== v.id)); if (W) await retirer(v.id, 'vus'); tracer(); }; $('[data-m]', d).onclick = () => { d.close(); menu(v.id, L); };
      }
    };
    const moi = () => carteCle($('#carte-moi', m));
    moi(); const fin = suivre(moi);
    const g = $('#garder', m), li = $('#limite', m), q = $('#leger', m), ec = $('#ecran', m), gr = $('#grand', m);
    g.checked = lire('garder', true); g.onchange = () => ecrire('garder', g.checked);
    q.value = qualite(); q.onchange = () => { ecrire('qual', q.value); ecrire('qv', {}); };
    const ne = $('#net', m); ne.checked = lire('net', true); ne.onchange = () => { ecrire('net', ne.checked); embellir(); };
    ec.checked = lire('ecran', true); ec.onchange = () => ecrire('ecran', ec.checked);
    gr.checked = localStorage.getItem('grand') === '1'; gr.onchange = () => { localStorage.setItem('grand', gr.checked ? '1' : '0'); document.documentElement.classList.toggle('grand', gr.checked); };
    li.value = lire('limite', 500); li.onchange = async () => { ecrire('limite', +li.value); await limiter(); tracer(); };
    $('#vider', m).onclick = async () => { if (await confirmer('Vider les vidéos gardées ?', 'Vos téléchargements ne seront pas touchés.', 'Vider')) { for (const v of dejaVues()) await retirer(v.id, 'vus'); tracer(); } };
    $('#effacer', m).onclick = async () => { if (await confirmer('Effacer l’historique ?', 'Vos favoris et téléchargements restent.', 'Effacer')) { ecrire('hist', []); tracer(); } };
    videosDeSuite(); tracer(); videos().then(tracer).catch(() => {});
    bus.addEventListener('etat', maj); addEventListener('media-fini', maj); addEventListener('favoris', maj);
    return () => { fin(); bus.removeEventListener('etat', maj); removeEventListener('media-fini', maj); removeEventListener('favoris', maj); };
  },

  /* L'ordre est celui que l'administration a donné. */
  partenaires(m) {
    const tracer = L => {
      const B = $('#lp', m), i = n => esc((n.match(/\p{L}/gu) || ['U'])[0].toUpperCase());
      if (!L.length) return B.innerHTML = '<p class="rien">Les premiers noms arrivent bientôt.</p>';
      mur(B, L, x => `<figure class="arche-p">${x.i ? `<img loading="lazy" src="${esc(x.i)}" alt="" width="300" height="360">` : `<i aria-hidden="true">${i(x.n)}</i>`}<figcaption>${esc(x.n)}</figcaption></figure>`, 12);
    };
    const c = lire('c:part', []); if (c.length) tracer(c);
    getDoc(doc(db, 'settings', 'partenaires')).then(s => { const L = s.data()?.L || []; ecrire('c:part', L); if (m.isConnected) tracer(L); }).catch(() => c.length || tracer([]));
  },

  actualites(m) {
    reglages().then(() => { $('#live', m).innerHTML = annonceDirect(); });
    const tracer = L => { if (L.length) $('#ac', m).innerHTML = L.map(a => `<article class="actu">${/^https:/.test(a.image || '') ? `<img loading="lazy" src="${esc(a.image)}" alt="">` : ''}<div><small>${esc(a.quand || quand(a.date))}</small><h2>${esc(a.titre)}</h2><p>${esc(a.texte)}</p>${/^https:/.test(a.lien || '') ? `<a class="btn" target="_blank" rel="noopener" href="${esc(a.lien)}">Regarder</a>` : ''}</div></article>`).join(''); };
    tracer(lire('c:actus', []));
    getDocs(collection(db, 'actus')).then(s => { const L = s.docs.map(d => d.data()).sort((a, b) => b.date - a.date); ecrire('c:actus', L); tracer(L); }).catch(() => {});
  },

  eglise(m) {
    const f = () => { $('#bloc-rs', m).hidden = !CFG.resp; if (CFG.resp) $('#rs', m).innerHTML = CFG.resp.split('\n').filter(x => x.trim()).map(l => { const [n, g] = l.split('|'); return `<div><h3>${esc(n.trim())}</h3><small>${esc((g || '').trim())}</small></div>`; }).join(''); };
    f(); reglages().then(f);
    $('#voir-comite', m).onclick = () => feuille(`<img class="grande-img" src="${esc($('#voir-comite img', m).src)}" alt="Comité de l’Église">`, { large: true });
    if (location.hash) setTimeout(() => viser(location.hash));
  },

  fondation(m) { formulaire($('#fm', m), 'membres', 'Merci. Nous vous recontacterons.'); },
  contact(m) { formulaire($('#fc', m), 'messages', 'Message envoyé. Merci.'); },

  soutenir(m) {
    const f = $('#fs', m);
    m.onclick = e => {
      const b = e.target.closest('[data-num]');
      if (b) navigator.clipboard.writeText(b.dataset.num).then(() => { b.lastChild.textContent = ' Numéro copié'; });
    };
    const voir = () => {
      $$('.rangs > div', m).forEach(l => l.classList.toggle('mien', l.dataset.r === rang()));
      carteCle($('#ma-cle', m));
    };
    voir(); const fin = suivre(voir);
    f.choix.onchange = () => { f.message.value = f.choix.selectedIndex ? 'Bonjour, je souhaite devenir partenaire.' : 'Bonjour, je souhaite soutenir l’œuvre.'; };
    formulaire(f, 'messages', 'Merci. Votre numéro part à la validation.', rattacher, noterEnvoi);
    return fin;
  },

  compte(m) {
    const q = s => $(s, m);
    const voir = () => {
      q('#login').hidden = !!MOI; q('#app').hidden = !MOI;
      if (!MOI) return;
      q('#adm').hidden = !MOI.admin;
      q('#moi').innerHTML = `<span class="rg ${rang()}">${MOI.admin ? 'Administration' : NOMS[rang()]}</span><p><b>${esc(MOI.email)}</b></p>`;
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
  sessionStorage.intro = 1;
  setTimeout(() => { I.classList.add('part'); setTimeout(() => I.remove(), 350); }, Math.max(0, 900 - performance.now()));
}
/* Installation. Le navigateur exige l'accord de la personne : sa fenêtre s'ouvre donc toute seule au premier toucher,
   et le bouton « Installer » reste à portée tant que ce n'est pas fait. */
let invite = null, dejaLa = false;
const ios = /iphone|ipad/i.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const installee = () => dejaLa || matchMedia('(display-mode:standalone)').matches || navigator.standalone;
async function demanderInstallation() {
  if (invite) {
    const e = invite; invite = null; attente.invite = false; $('#inst')?.remove();
    try { e.prompt(); const r = await e.userChoice; ecrire('inst-auto', Date.now() + (r.outcome === 'accepted' ? 365 : 2) * 864e5); } catch { invite = e; }
    return installer();
  }
  if (ios) feuille(`<h2>Installer URHCFocus</h2><ol class="pas"><li><b>Touchez Partager</b><span>Le carré avec une flèche, en bas de l’écran.</span></li><li><b>Sur l’écran d’accueil</b><span>Puis touchez « Ajouter ».</span></li></ol>`);
}
function installer() {
  const m = $('#ln .inst-m'), possible = !installee() && (invite || ios);
  if (!possible) { m?.remove(); return $('#inst')?.remove(); }
  if (!m) { $('#ln').insertAdjacentHTML('beforeend', `<a class="inst-m" href="#installer">${icone('hors')}<span>Installer l’application</span></a>`); $('#ln .inst-m').onclick = e => { e.preventDefault(); menuOuvert(false); demanderInstallation(); }; }
  if (sessionStorage.noinst || $('#inst')) return;
  const b = document.createElement('div'); b.id = 'inst';
  b.innerHTML = `<img src="logo-focus.webp" alt="" width="40" height="40"><b>URHCFocus</b><button data-oui>Installer</button><button class="rond" data-non aria-label="Plus tard">${icone('fermer')}</button>`;
  document.body.append(b);
  $('[data-non]', b).onclick = () => { sessionStorage.noinst = 1; b.remove(); };
  $('[data-oui]', b).onclick = demanderInstallation;
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; attente.invite = true; installer(); });
addEventListener('click', e => { if (invite && Date.now() > +lire('inst-auto', 0) && !sessionStorage.noinst && !e.target.closest('#inst,.inst-m')) demanderInstallation(); }, true);
addEventListener('appinstalled', () => { invite = null; dejaLa = true; installer(); dire('URHCFocus est installée sur votre appareil.'); });
navigator.getInstalledRelatedApps?.().then(L => { if (L.length) { dejaLa = true; installer(); } }).catch(() => {});
/* Un lien touché ailleurs ouvre l'application déjà lancée, sans couper ce qui joue. */
window.launchQueue?.setConsumer(p => { const u = p.targetURL && new URL(p.targetURL); if (!u || u.pathname + u.search === actuelle || performance.now() < 3000) return; const id = u.searchParams.get('v'); id ? trouver(id).then(v => v && ouvrir(v)) : aller(u.href); });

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
if (MOI) compte().catch(() => {});
const rafraichir = () => { actualiser().catch(() => {}); guetter(); };
rafraichir(); addEventListener('online', rafraichir);
presence();
document.addEventListener('visibilitychange', () => { if (!document.hidden) guetter(); });
/* L'administrateur retrouve son bouton dans le menu, sur toutes les pages. */
const boutonAdmin = () => {
  if (!$('#ln .adm')) $('#ln').insertAdjacentHTML('beforeend', `<a class="adm" href="admin.html">${icone('reglages')}<span>Administration</span></a>`);
  $('#ln .adm').hidden = !MOI?.admin;
};
boutonAdmin(); suivre(boutonAdmin);
if ('serviceWorker' in navigator) {
  const W = navigator.serviceWorker; let avant = !!W.controller, neuve = false;
  /* Une nouvelle version s'applique dès l'ouverture, ou quand l'application passe derrière, jamais pendant une lecture. */
  const appliquer = () => { if (neuve && !enLecture() && (document.hidden || performance.now() < 12000) && !$('dialog[open]')) location.reload(); };
  W.addEventListener('controllerchange', () => { if (!avant) return avant = true; neuve = true; appliquer(); });
  document.addEventListener('visibilitychange', () => { appliquer(); if (!document.hidden) W.getRegistration().then(r => r?.update()).catch(() => {}); });
  W.register('sw.js').catch(() => {});
  /* On revient par le message du téléphone : le lecteur s'ouvre en grand. */
  W.addEventListener('message', e => { if (e.data === 'agrandir' && enLecture() && !estPlein()) agrandir(); });
}
