/* Le lecteur : vidéo de l'Église, audio (écran éteint compris) ou YouTube.
   Il reste ouvert en petit pendant qu'on parcourt le site. */
import { addDoc, collection } from './firebase.js';
import { db, $, $$, esc, icone, dire, feuille, lire, ecrire, nombre, duree, courriel, melanger, SITE, poids } from './base.js';
import { TOUT, aFichier, aVideo, vignette, lien, sous, pastille, ilya, propre, estFavori, favori, noter, position, compter, trouver, videosDeSuite, enVue } from './donnees.js';
import { source, garde, garderVue, proposer, exporter, retirer, enCours, annuler, bus, telecharges, dejaVues, mettreEnAttente, preparer } from './horsligne.js';


let L, mv, ma, yt = null, v = null, mode = '', suite = [], local = false, src = '', jouait = false, relais = false, gardee = '', horloge = 0, fin = 0;
export const enLecture = () => v;
export const estPlein = () => !!L && !L.hidden && L.classList.contains('plein');
const signal = () => dispatchEvent(new Event('media-joue'));
const media = () => mode === 'audio' || relais ? ma : mv;
const temps = () => mode === 'yt' ? yt?.getCurrentTime?.() || 0 : media().currentTime || 0;
const longueur = () => (mode === 'yt' ? yt?.getDuration?.() : media().duration) || v?.s || 0;
const arrete = () => mode === 'yt' ? yt?.getPlayerState?.() !== 1 : media().paused;

function batir() {
  L = document.createElement('aside');
  L.id = 'lecteur';
  L.hidden = true;
  L.setAttribute('aria-label', 'Lecteur');
  L.innerHTML = `<div class="ecran">
<div class="scene"><video playsinline controls preload="metadata"></video><div id="cadre-yt"></div>
<div class="platine"><img alt=""><span class="ondes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></div>
<img class="marque" src="logo-focus.webp" alt="" draggable="false"><p class="panne" hidden></p></div>
<button class="rond reduire" aria-label="Réduire le lecteur">${icone('reduire')}</button></div>
<div class="barre"><button class="titre-mini"></button><button class="rond jp" aria-label="Lire ou mettre en pause">${icone('pause')}</button><button class="rond stop" aria-label="Fermer le lecteur">${icone('fermer')}</button></div>
<div class="console"><input type="range" class="piste" min="0" max="1000" value="0" aria-label="Position"><div class="temps-l"><span class="t0">0:00</span><span class="t1">0:00</span></div>
<div class="touches"><button class="rond" data-c="vitesse" aria-label="Vitesse"><b>1×</b></button><button class="rond" data-c="prec" aria-label="Précédent">${icone('precedent')}</button><button class="rond" data-c="recul" aria-label="Reculer de 10 secondes">${icone('recul')}</button><button class="rond gros jp" aria-label="Lire ou mettre en pause">${icone('pause')}</button><button class="rond" data-c="avance" aria-label="Avancer de 30 secondes">${icone('avance')}</button><button class="rond" data-c="suiv" aria-label="Suivant">${icone('suivant')}</button><button class="rond" data-c="nuit" aria-label="Arrêt automatique">${icone('lune')}</button></div></div>
<div class="fiche"></div><div class="suite"></div>`;
  ma = new Audio(); ma.preload = 'auto';
  L.append(ma);
  document.body.append(L);
  mv = $('video', L);

  $('.reduire', L).onclick = reduire;
  $('.stop', L).onclick = fermer;
  $('.titre-mini', L).onclick = agrandir;
  $$('.jp', L).forEach(b => b.onclick = basculer);
  $('.piste', L).oninput = e => aller(e.target.value / 1000 * longueur());
  $('.touches', L).onclick = e => ({ recul: () => aller(temps() - 10), avance: () => aller(temps() + 30), prec: precedent, suiv: () => suivant(), vitesse: vitesse, nuit: minuterie })[e.target.closest('[data-c]')?.dataset.c]?.();

  for (const m of [mv, ma]) {
    m.addEventListener('play', () => { if (m !== media()) return; signal(); etat(); });
    m.addEventListener('pause', () => m === media() && etat());
    m.addEventListener('ended', () => m === media() && termine());
    m.addEventListener('timeupdate', () => m === media() && avance());
    m.addEventListener('loadedmetadata', () => m === media() && avance());
    m.addEventListener('error', () => m === media() && m.getAttribute('src') && secours());
  }
  /* Le logo se déplace au doigt pour ne rien cacher. */
  const w = $('.marque', L);
  w.onpointerdown = e => {
    e.preventDefault(); w.setPointerCapture(e.pointerId);
    w.onpointermove = m => { const b = $('.scene', L).getBoundingClientRect(), c = x => Math.min(88, Math.max(0, x)) + '%'; w.style.left = c((m.clientX - b.left) / b.width * 100 - 6); w.style.top = c((m.clientY - b.top) / b.height * 100 - 8); w.style.right = 'auto'; };
    w.onpointerup = () => w.onpointermove = null;
  };
  /* Écran éteint : la vidéo passe le relais à l'audio, au même endroit. */
  document.addEventListener('visibilitychange', () => {
    if (!v || mode !== 'video' || !lire('ecran', true) || document.pictureInPictureElement) return;
    if (document.hidden && jouait) {
      relais = true; ma.src = src; ma.currentTime = mv.currentTime; ma.playbackRate = mv.playbackRate;
      ma.play().then(() => mv.pause()).catch(() => { relais = false; });
    } else if (!document.hidden && relais) {
      const t = ma.currentTime, p = !ma.paused;
      relais = false; ma.pause(); mv.currentTime = t; ma.removeAttribute('src'); ma.load();
      if (p) mv.play().catch(() => {});
    }
  });
  bus.addEventListener('etat', e => v && e.detail.id === v.id && bouton(e.detail));
  setInterval(() => { if (v && mode === 'yt' && !arrete()) avance(); }, 1000);
}

/* ---------- Ouvrir ---------- */
export async function ouvrir(x, { mode: m, suite: s, plein = true, depuis } = {}) {
  if (!x) return;
  m ??= aFichier(x) ? (aVideo(x) ? 'video' : 'audio') : 'yt';
  if (m === 'audio' && !aFichier(x)) return preparer(x, 'audio');
  if (!L) batir();
  /* Les lecteurs doivent démarrer dans le geste de la personne : on les réveille tout de suite. */
  const memoire = v && v.id === x.id ? temps() : 0;
  if (v) { retenir(); couper(); }
  v = x; mode = m; gardee = ''; relais = false;
  if (s) suite = s.filter(y => y.id !== x.id); else if (!suite.some(y => y.id === x.id)) suite = proches(x);
  L.hidden = false;
  L.dataset.mode = m;
  $('.panne', L).hidden = true;
  if (plein) montrer(); else reduireVue();
  const im = vignette(x);
  $('.platine img', L).src = im || 'logo-focus.webp';
  mv.poster = im;
  dessiner();
  signal();
  compter(x.id, 'views').catch(() => {});
  const t = depuis ?? (memoire || position(x.id));
  if (m === 'yt') return ouvrirYT(x, t);
  const o = await source(x, m);
  if (v !== x || mode !== m) return;
  src = o.src; local = o.local;
  const e = media();
  e.src = src;
  e.playbackRate = lire('vit', 1);
  if (t) e.addEventListener('loadedmetadata', () => { e.currentTime = t; }, { once: true });
  e.play().catch(() => etat());
  if (!local && !navigator.onLine) panne();
  session();
  dessiner();
}

let apiYT;
const chargerYT = () => apiYT ??= new Promise((ok, non) => {
  if (window.YT?.Player) return ok();
  const avant = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => { avant?.(); ok(); };
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => { apiYT = null; s.remove(); non(); };
  document.head.append(s);
});
export { chargerYT };
async function ouvrirYT(x, t) {
  if (!navigator.onLine) return panne();
  try { await chargerYT(); } catch { return panne(); }
  if (v !== x || mode !== 'yt') return;
  const h = $('#cadre-yt', L) || $('.scene', L).insertBefore(Object.assign(document.createElement('div'), { id: 'cadre-yt' }), $('.platine', L));
  yt = new YT.Player(h, {
    videoId: x.id, width: '100%', height: '100%',
    playerVars: { autoplay: 1, rel: 0, playsinline: 1, start: Math.floor(t || 0) },
    events: {
      onReady: e => e.target.playVideo(),
      onStateChange: e => { if (e.data === 1) signal(); if (e.data === 0) termine(); etat(); },
      onError: () => panne('Cette vidéo n’est plus lisible ici. Elle a peut-être été retirée de sa chaîne.')
    }
  });
}

/* Le fichier de l'Église ne répond pas : on passe par YouTube si la vidéo y est aussi. */
function secours() {
  if (mode === 'video' && navigator.onLine && /^[\w-]{11}$/.test(v.id)) { const t = temps(); couper(); mode = 'yt'; L.dataset.mode = 'yt'; dessiner(); return ouvrirYT(v, t); }
  panne();
}
function panne(texte) {
  const p = $('.panne', L), hors = !navigator.onLine, n = telecharges().length + dejaVues().length;
  p.hidden = false;
  p.innerHTML = `${icone('wifi')}<b>${texte ? 'Lecture impossible' : 'Cette vidéo a besoin de la connexion'}</b><span>${texte || (hors ? 'Vous êtes hors connexion.' : 'La connexion est trop faible ou coupée.')}</span>${n && !texte ? '<a class="btn" href="telechargements.html">Voir ce qui est sur mon appareil</a>' : '<button data-re>Réessayer</button>'}`;
  const b = $('[data-re]', p);
  if (b) b.onclick = () => ouvrir(v, { mode });
}

function couper() {
  mv.pause(); ma.pause();
  for (const m of [mv, ma]) if (m.getAttribute('src')) { m.removeAttribute('src'); m.load(); }
  if (src.startsWith('blob:')) URL.revokeObjectURL(src);
  src = '';
  if (yt) { try { yt.destroy(); } catch { /* déjà détruit */ } yt = null; }
  if (!$('#cadre-yt', L)) $('.platine', L).insertAdjacentHTML('beforebegin', '<div id="cadre-yt"></div>');
  $$('iframe', L).forEach(f => f.remove());
}

/* ---------- Commandes ---------- */
function basculer() {
  if (!v) return;
  if (mode === 'yt') return arrete() ? yt?.playVideo?.() : yt?.pauseVideo?.();
  const m = media();
  m.paused ? m.play().catch(() => panne()) : m.pause();
}
export const pause = () => { if (!v) return; mode === 'yt' ? yt?.pauseVideo?.() : media().pause(); };
function aller(t) {
  t = Math.max(0, Math.min(t, longueur() - 1));
  mode === 'yt' ? yt?.seekTo?.(t, true) : media().currentTime = t;
  avance();
}
function suivant(auto) {
  const L2 = mode === 'audio' ? suite.filter(aFichier) : navigator.onLine ? suite : suite.filter(x => Object.keys(garde(x.id)).length);
  const x = L2[0];
  if (!x) { if (!auto) dire('C’est la fin de la liste.'); return; }
  const reste = [...suite.filter(y => y.id !== x.id), v];
  suite = reste;
  ouvrir(x, { mode: mode === 'audio' ? 'audio' : undefined, suite: reste, plein: estPlein(), depuis: 0 });
}
function precedent() {
  if (temps() > 5) return aller(0);
  const x = suite.at(-1);
  if (x) ouvrir(x, { mode: mode === 'audio' ? 'audio' : undefined, suite: [v, ...suite.slice(0, -1)], plein: estPlein(), depuis: 0 });
}
function vitesse() {
  const V = [1, 1.25, 1.5, 2, .75], n = V[(V.indexOf(lire('vit', 1)) + 1) % V.length];
  ecrire('vit', n); media().playbackRate = n;
  $('[data-c=vitesse] b', L).textContent = String(n).replace('.', ',') + '×';
}
function minuterie() {
  const d = feuille(`<h2>Arrêt automatique</h2><p class="doux">La lecture s’arrête seule, pour s’endormir en écoutant.</p><div class="choix court">${[15, 30, 60, 90].map(m => `<button data-m="${m}">${m} minutes</button>`).join('')}<button data-m="0">Ne pas arrêter</button></div>`);
  $('.choix', d).onclick = e => { const m = e.target.dataset.m; if (m === undefined) return; clearTimeout(horloge); fin = 0; if (+m) { horloge = setTimeout(pause, m * 6e4); fin = 1; dire(`La lecture s’arrêtera dans ${m} minutes.`); } $('[data-c=nuit]', L).classList.toggle('actif', !!fin); d.close(); };
}
function termine() {
  noter(v, 0, longueur());
  conserver();
  if (lire('enchainer', true)) suivant(true); else etat();
}
const retenir = () => { const t = temps(); if (t > 5) noter(v, t, longueur()); };
/* Vue sur YouTube jusqu'à la moitié : on demande son fichier, il sera gardé dès qu'il existe. */
function conserver() {
  if (mode === 'yt' && enVue(v) && gardee !== v.id && lire('garder', true) && !garde(v.id).video) { gardee = v.id; mettreEnAttente(v, 'vus').catch(() => {}); return; }
  if (mode !== 'yt' && !local && gardee !== v.id) { gardee = v.id; garderVue(v, mode, src); }
}

let dernier = 0;
function avance() {
  const t = temps(), d = longueur();
  if (d) { const p = $('.piste', L); p.value = t / d * 1000; p.style.setProperty('--p', t / d * 100 + '%'); L.style.setProperty('--p', t / d * 100 + '%'); }
  $('.t0', L).textContent = duree(t); $('.t1', L).textContent = duree(d);
  jouait = !arrete();
  if (Date.now() - dernier > 5000) {
    dernier = Date.now(); retenir();
    if (d && t / d > .5) conserver();
    try { navigator.mediaSession?.setPositionState?.({ duration: d, position: Math.min(t, d), playbackRate: media().playbackRate || 1 }); } catch { /* durée inconnue */ }
  }
}
function etat() {
  const p = arrete();
  if (!document.hidden) jouait = !p;
  L.classList.toggle('joue', !p);
  $$('.jp', L).forEach(b => $('use', b).setAttribute('href', 'icones.svg#' + (p ? 'lire' : 'pause')));
  if (navigator.mediaSession && mode !== 'yt') navigator.mediaSession.playbackState = p ? 'paused' : 'playing';
}
/* Écran verrouillé : titre, image et boutons du téléphone. */
function session() {
  const s = navigator.mediaSession;
  if (!s || !window.MediaMetadata) return;
  const im = vignette(v) || 'logo-focus.webp';
  s.metadata = new MediaMetadata({ title: v.t, artist: sous(v), album: 'URHCFocus', artwork: [{ src: new URL(im, location).href, sizes: '320x180' }, { src: new URL('icone-512.png', location).href, sizes: '512x512', type: 'image/png' }] });
  const a = { play: basculer, pause: basculer, seekbackward: () => aller(temps() - 10), seekforward: () => aller(temps() + 30), previoustrack: precedent, nexttrack: () => suivant(), seekto: e => aller(e.seekTime) };
  for (const [k, f] of Object.entries(a)) try { s.setActionHandler(k, f); } catch { /* non géré par ce téléphone */ }
}

/* ---------- Affichage ---------- */
function montrer() {
  L.classList.add('plein'); L.classList.remove('mini');
  document.documentElement.classList.add('fige');
  const e = { lecteur: 1, page: history.state?.page || location.pathname + location.search };
  history.state?.lecteur ? history.replaceState(e, '', lien(v)) : history.pushState(e, '', lien(v));
  L.scrollTop = 0;
}
export function reduireVue() {
  if (!L || L.hidden) return;
  L.classList.add('mini'); L.classList.remove('plein');
  document.documentElement.classList.remove('fige');
}
export function reduire() { history.state?.lecteur ? history.back() : reduireVue(); }
function agrandir() { montrer(); }
export function fermer() {
  const p = estPlein();
  retenir(); couper();
  L.hidden = true; L.classList.remove('mini', 'plein', 'joue');
  document.documentElement.classList.remove('fige');
  v = null; mode = '';
  if (navigator.mediaSession) navigator.mediaSession.playbackState = 'none';
  if (p && history.state?.lecteur) history.back();
  dispatchEvent(new Event('media-fini'));
}

function bouton(x) {
  const b = $('[data-a=dl]', L);
  if (!b || !v) return;
  const g = lire('saved', {})[v.id], c = enCours(v.id), p = x?.part ?? c?.part;
  b.classList.toggle('actif', !!g);
  b.innerHTML = c ? `${icone('fermer')}<span>${Math.round((p || 0) * 100)} %</span>` : `${icone(g ? 'ok' : 'hors')}<span>${g ? 'Disponible hors ligne' : 'Télécharger'}</span>`;
}
function dessiner() {
  const f = aFichier(v), g = garde(v.id);
  $('.titre-mini', L).innerHTML = `<b>${esc(v.t)}</b><small>${esc(sous(v))}</small>`;
  $('.fiche', L).innerHTML = `<h2>${esc(v.t)}</h2>
${f && aVideo(v) ? `<div class="bascule" role="group" aria-label="Mode de lecture"><button data-a="video" aria-pressed="${mode === 'video'}">${icone('video')} Regarder</button><button data-a="audio" aria-pressed="${mode === 'audio'}">${icone('casque')} Version audio</button></div>` : ''}
<div class="ligne-c">${pastille(v)}<span class="nom"><b>${esc(propre(v.c))}</b><small>${esc([v.p || v.o, v.g].filter(Boolean).join(', ') || v.cat)}</small></span><div class="actions"><button data-a="aime" class="${lire('l' + v.id, 0) ? 'actif' : ''}" aria-label="J’aime">${icone('coeur')}<span>J’aime ${nombre(v.l)}</span></button><button data-a="fav" class="${estFavori(v.id) ? 'actif' : ''}">${icone('favori')}<span>Favori</span></button><button data-a="dl"></button>${f ? '' : `<button data-a="audio">${icone('casque')}<span>Version audio</span></button>`}<button data-a="part">${icone('partage')}<span>Partager</span></button><button data-a="exp">${icone('exporter')}<span>Exporter</span></button><button data-a="sig">${icone('signaler')}<span>Signaler</span></button><button data-a="fermer">${icone('fermer')}<span>Fermer</span></button></div></div>
<div class="desc"><p><b>${nombre(v.n)} vue${v.n > 1 ? 's' : ''}${v.d ? ' • ' + ilya(v.d) : ''}</b>${local || Object.keys(g).length ? ' • <b class="ici-s">Disponible sans connexion</b>' : ''}</p><p>${[v.cat !== 'Autres' && v.cat, v.g, v.p && 'Paroisse : ' + v.p, v.o, v.d && 'Publiée le ' + v.d].filter(Boolean).map(esc).join(' • ')}</p></div>`;
  bouton();
  $('[data-c=vitesse] b', L).textContent = String(lire('vit', 1)).replace('.', ',') + '×';
  $('.fiche', L).onclick = e => agir(e.target.closest('[data-a]')?.dataset.a, v);
  const S = (mode === 'audio' ? suite.filter(aFichier) : suite).slice(0, 15);
  $('.suite', L).innerHTML = S.length ? `<div class="suite-t"><h3>À suivre</h3><label class="inter"><input type="checkbox" ${lire('enchainer', true) ? 'checked' : ''}><i></i> Enchaîner</label></div>${S.map(x => `<button class="sv" data-id="${esc(x.id)}">${vignette(x) ? `<img loading="lazy" width="120" height="68" src="${esc(vignette(x))}" alt="">` : '<i class="vide"></i>'}<span><b>${esc(x.t)}</b><small>${esc(propre(x.c))}</small><small>${nombre(x.n)} vue${x.n > 1 ? 's' : ''}${x.s ? ' • ' + duree(x.s) : ''}</small></span></button>`).join('')}` : '';
  $('.suite', L).onclick = e => { const b = e.target.closest('.sv'); if (b) ouvrir(suite.find(x => x.id === b.dataset.id), { mode: mode === 'audio' ? 'audio' : undefined, suite: [...suite.filter(x => x.id !== b.dataset.id), v] }); };
  const c = $('.suite input', L);
  if (c) c.onchange = () => ecrire('enchainer', c.checked);
}

/* Les contenus voisins : même groupe, même paroisse, même type, puis un peu de surprise. */
export function proches(x) {
  const P = (TOUT.length ? TOUT : videosDeSuite()).filter(y => y.id !== x.id && enVue(y) && y.s !== 0);
  return P.map(y => [y, (x.g && y.g === x.g ? 3 : 0) + (x.p && y.p === x.p ? 2 : 0) + (x.cat !== 'Autres' && y.cat === x.cat ? 2 : 0) + (y.c === x.c ? 1 : 0) + Math.random() * 2.5])
    .sort((a, b) => b[1] - a[1]).slice(0, 25).map(a => a[0]);
}

/* ---------- Actions communes au lecteur et aux cartes ---------- */
export async function agir(a, x, liste) {
  if (!a || !x) return;
  if (a === 'fermer') return fermer();
  const ici = v && v.id === x.id;
  if (a === 'regarder') return ouvrir(x, { suite: liste });
  if (a === 'video') return ici && mode !== 'video' ? ouvrir(x, { mode: 'video' }) : ouvrir(x, { mode: 'video', suite: liste });
  if (a === 'audio') return ouvrir(x, { mode: 'audio', suite: liste?.filter(aFichier) });
  if (a === 'dl') {
    if (enCours(x.id)) return annuler(x.id);
    if (lire('saved', {})[x.id] && !ici) return dire('Déjà téléchargé.', 'Voir', () => dispatchEvent(new CustomEvent('aller', { detail: 'telechargements.html' })));
    return proposer(x);
  }
  if (a === 'exp') return exporter(x);
  if (a === 'retirer') { await retirer(x.id); return dire('Retiré de l’appareil.'); }
  if (a === 'fav') { const o = favori(x.id); dire(o ? 'Ajouté à vos favoris.' : 'Retiré de vos favoris.'); if (ici) $('[data-a=fav]', L).classList.toggle('actif', o); return; }
  if (a === 'aime') {
    if (lire('l' + x.id, 0)) return dire('Vous aimez déjà cette vidéo.');
    ecrire('l' + x.id, 1); compter(x.id, 'likes').catch(() => {});
    if (ici) $('[data-a=aime]', L).classList.add('actif');
    return;
  }
  if (a === 'part') {
    const url = SITE + lien(x);
    if (navigator.share) return navigator.share({ title: x.t, url }).catch(() => {});
    return navigator.clipboard.writeText(url).then(() => dire('Lien copié.'));
  }
  if (a === 'sig') {
    const d = feuille(`<h2>Signaler</h2><p class="doux">${esc(x.t)}</p><div class="choix court"><button>Pas de notre Église</button><button>Pas de notre religion</button><button>Contenu choquant ou autre</button></div>`);
    $('.choix', d).onclick = async e => {
      if (e.target.tagName !== 'BUTTON') return;
      const m = { nom: 'Signalement', message: e.target.textContent + ' : ' + x.t, video: x.id };
      d.close();
      try { await addDoc(collection(db, 'messages'), { ...m, approved: false, date: Date.now() }); courriel({ ...m, lien: SITE + lien(x) }, 'signalement').catch(() => {}); dire('Merci. L’administrateur va vérifier.'); } catch { dire('Envoi impossible. Réessayez avec la connexion.'); }
    };
  }
}

/* Le menu des trois points, sur chaque carte. */
export async function menu(id, liste) {
  const x = await trouver(id);
  if (!x) return;
  const g = lire('saved', {})[x.id], f = aFichier(x), t = g ? Object.values(g.dl || {}).reduce((a, y) => a + (y.taille || 0), 0) : 0;
  const l = (a, i, n, p = '') => `<button data-a="${a}">${icone(i)}<span><b>${n}</b>${p ? `<small>${p}</small>` : ''}</span></button>`;
  const d = feuille(`<h2 class="court">${esc(x.t)}</h2><div class="choix menu">${l('regarder', 'lire', 'Regarder')}${l('audio', 'casque', 'Version audio', f ? 'Continue écran éteint' : 'À préparer')}${g ? l('retirer', 'corbeille', 'Retirer le téléchargement', poids(t)) : l('dl', 'hors', 'Télécharger', f ? 'Reste dans URHCFocus' : 'Vidéo ou audio')}${l('exp', 'exporter', 'Exporter', 'Vers ce téléphone ou cet ordinateur')}${l('fav', 'favori', estFavori(x.id) ? 'Retirer des favoris' : 'Ajouter aux favoris')}${l('part', 'partage', 'Partager')}${l('sig', 'signaler', 'Signaler')}</div>`);
  $('.choix', d).onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) { d.close(); agir(a, x, liste); } };
}
export const auHasard = () => { const P = videosDeSuite().filter(x => enVue(x) && x.s > 60); const dispo = navigator.onLine ? P : P.filter(x => Object.keys(garde(x.id)).length); const M = melanger(dispo); M.length ? ouvrir(M[0], { suite: M.slice(1, 25) }) : dire('Rien n’est encore gardé sur cet appareil.'); };
