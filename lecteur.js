/* Le lecteur : vidéo de l'Église, audio (écran éteint compris) ou YouTube.
   Il reste ouvert en petit pendant qu'on parcourt le site. */
import { addDoc, collection } from './firebase.js';
import { db, $, $$, esc, icone, dire, feuille, lire, ecrire, nombre, duree, courriel, melanger, SITE, poids, banniere, autoriserBanniere, retirerBanniere, exact, niveau, changerNiveau, volumeLibre } from './base.js';
import { TOUT, aFichier, aVideo, vignette, lien, sous, ilya, adresse, seulAudio, estFavori, favori, noter, position, compter, compteExact, trouver, videosDeSuite, enVue, relancee } from './donnees.js';
import { garderImage, source, garde, garderVue, proposer, exporter, retirer, enCours, annuler, bus, telecharges, dejaVues, mettreEnAttente, preparer } from './horsligne.js';
import { profil } from './gouts.js';
import { qualite, QUALITES, cadrer, choisirQualite, surveiller } from './image.js';


let L, mv, ma, yt = null, v = null, mode = '', suite = [], local = false, src = '', jouait = false, relais = false, gardee = '', horloge = 0, fin = 0, cadre = null;
/* La file de lecture : mode voulu, liste finie ou non, titres restants ; et le passage qui se répète. */
let choisi = '', deListe = false, reste = 0, pa = null, pb = null, tic = 0;
export const repetition = () => lire('rep', ''), melange = () => lire('alea', false);
export const enLecture = () => v;
export const estPlein = () => !!L && !L.hidden && L.classList.contains('plein');
const signal = () => dispatchEvent(new Event('media-joue'));
const media = () => mode === 'audio' || relais ? ma : mv;
/* YouTube tient l'image, sauf quand l'audio a pris le relais écran éteint. */
const surYT = () => mode === 'yt' && !relais;
const temps = () => surYT() ? yt?.getCurrentTime?.() || 0 : media().currentTime || 0;
const longueur = () => { const d = surYT() ? yt?.getDuration?.() : media().duration; return Number.isFinite(d) && d || v?.s || 0; };
const arrete = () => surYT() ? yt?.getPlayerState?.() !== 1 : media().paused;

function batir() {
  L = document.createElement('aside');
  L.id = 'lecteur';
  L.hidden = true;
  L.setAttribute('aria-label', 'Lecteur');
  L.innerHTML = `<div class="ecran">
<div class="scene"><video playsinline preload="metadata"></video><div class="yt"><div id="cadre-yt"></div></div>
<button class="avec-son" hidden>${icone('son')} <b>Touchez pour le son</b></button>
<div class="platine"><span class="est-audio">${icone('casque')} Audio</span><img alt=""><span class="ondes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></div>
<img class="marque" src="logo-focus.webp" alt="" draggable="false"><button class="rond agr" aria-label="Plein écran">${icone('plein')}</button><p class="panne" hidden></p></div>
<button class="rond reduire" aria-label="Réduire le lecteur">${icone('reduire')}</button><button class="rond stop" aria-label="Fermer le lecteur">${icone('fermer')}</button></div>
<div class="barre"><img class="mini-im" alt="" width="52" height="52"><button class="titre-mini"></button><button class="rond jp" aria-label="Lire ou mettre en pause">${icone('pause')}</button><button class="rond sm" aria-label="Suivant">${icone('suivant')}</button><button class="rond stop" aria-label="Fermer le lecteur">${icone('fermer')}</button></div>
<div class="console"><input type="range" class="piste" min="0" max="1000" value="0" aria-label="Position"><div class="temps-l"><span class="t0">0:00</span><span class="t1">0:00</span></div>
<div class="touches"><button class="rond" data-c="prec" aria-label="Précédent">${icone('precedent')}</button><button class="rond" data-c="recul" aria-label="Reculer de 10 secondes">${icone('recul')}</button><button class="rond gros jp" aria-label="Lire ou mettre en pause">${icone('pause')}</button><button class="rond" data-c="avance" aria-label="Avancer de 30 secondes">${icone('avance')}</button><button class="rond" data-c="suiv" aria-label="Suivant">${icone('suivant')}</button></div>
<div class="volume${volumeLibre ? '' : ' fixe'}" role="group" aria-label="Volume du son"><button class="rond" data-c="muet" aria-label="Couper le son">${icone('son')}</button><button class="rond" data-c="moins" aria-label="Diminuer le son">${icone('moins')}</button><input type="range" class="piste" id="vol" min="0" max="100" aria-label="Volume du son"><button class="rond" data-c="plus" aria-label="Augmenter le son">${icone('plus')}</button><b></b></div>
<div class="outils"><button data-c="alea">${icone('hasard')}<span>Mélanger</span></button><button data-c="rep">${icone('repeter')}<span>Répéter</span></button><button data-c="pass">${icone('passage')}<span>Passage</span></button><button data-c="vitesse"><b>1×</b><span>Vitesse</span></button><button data-c="nuit">${icone('lune')}<span>Arrêt</span></button></div>
<button class="qualite" data-c="qualite">${icone('reglages')}<span>Qualité de l’image</span><b></b></button>
<div class="passage" hidden><button data-p="a">Début <b></b></button><button data-p="b">Fin <b></b></button><button class="rond" data-p="x" aria-label="Enlever le passage">${icone('fermer')}</button><p role="status"></p></div></div>
<div class="fiche"></div><div class="suite"></div>`;
  ma = new Audio(); ma.preload = 'auto';
  L.append(ma);
  document.body.append(L);
  mv = $('video', L);

  $('.reduire', L).onclick = reduire;
  $$('.stop', L).forEach(b => b.onclick = fermer);
  $('.sm', L).onclick = () => suivant();
  $('.agr', L).onclick = grand;
  mv.onclick = basculer;
  mv.addEventListener('fullscreenchange', () => mv.controls = !!document.fullscreenElement);
  $('.passage', L).onclick = passage;
  for (const i of [$('.platine img', L), $('.mini-im', L)]) i.onerror = () => { if (!i.src.endsWith('logo-focus.webp')) i.src = 'logo-focus.webp'; };
  $('.titre-mini', L).onclick = agrandir;
  $$('.jp', L).forEach(b => b.onclick = basculer);
  $('#vol', L).oninput = e => { coupe = false; changerNiveau(+e.target.value); };
  addEventListener('volume', appliquerSon);
  $('.avec-son', L).onclick = () => { coupe = false; appliquerSon(); yt?.playVideo?.(); $('.avec-son', L).hidden = true; };
  $('.piste', L).oninput = e => aller(e.target.value / 1000 * longueur());
  $('.console', L).onclick = e => ({ recul: () => aller(temps() - 10), avance: () => aller(temps() + 30), prec: precedent, suiv: () => suivant(), vitesse: vitesse, nuit: minuterie, alea: melangerListe, rep: repeter, pass: ouvrirPassage, qualite: changerQualite, muet: () => { coupe = !coupe; appliquerSon(); }, moins: () => plusFort(-10), plus: () => plusFort(10) })[e.target.closest('[data-c]')?.dataset.c]?.();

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
  addEventListener('compte', e => { if (v?.id !== e.detail) return; const b = $('[data-a=aime] span', L), n = $('.nv', L); if (b) b.textContent = exact(v.l); if (n) n.textContent = `${exact(v.n)} vue${v.n > 1 ? 's' : ''}`; });
  cadre = cadrer($('.yt', L), 'moy');
  /* Écran éteint ou application quittée : l'audio prend le relais, au même endroit.
     Sans fichier audio, un message dans la barre du téléphone permet de revenir. */
  document.addEventListener('visibilitychange', () => {
    if (!v || document.pictureInPictureElement) return;
    if (document.hidden) {
      if (!jouait || relais) return;
      if (mode === 'audio') return prevenir();
      const t = temps();
      if (!lire('ecran', true) || mode === 'yt' && !aFichier(v)) return prevenir();
      relais = true; ma.src = mode === 'yt' ? adresse(v, 'audio') : src; ma.currentTime = t; ma.playbackRate = lire('vit', 1);
      ma.play().then(() => { mv.pause(); if (mode === 'yt') yt?.pauseVideo?.(); session(); }).catch(() => { relais = false; prevenir(); });
    } else if (relais) {
      const t = ma.currentTime, p = !ma.paused;
      relais = false; ma.pause(); ma.removeAttribute('src'); ma.load();
      if (mode === 'yt') { if (!yt) return ouvrirYT(v, t); yt.seekTo?.(t, true); if (p) { appliquerSon(); yt.playVideo?.(); } return; }
      mv.currentTime = t; if (p) mv.play().catch(() => {});
    }
  });
  bus.addEventListener('etat', e => v && e.detail.id === v.id && bouton(e.detail));
  setInterval(() => { if (v && surYT() && !arrete() && (pb !== null || ++tic % 4 === 0)) avance(); }, 250);
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* réglage facultatif */ }
}

/* ---------- Le son ---------- */
let coupe = false;
function appliquerSon() {
  const n = niveau();
  for (const m of [mv, ma]) { m.volume = n / 100; m.muted = coupe; }
  if (yt?.setVolume) { yt.setVolume(n); coupe ? yt.mute() : yt.unMute(); }
  if (!L) return;
  const z = $('.volume', L), c = coupe || !n, b = $('[data-c=muet]', z);
  $('#vol', z).value = n; $('#vol', z).style.setProperty('--p', n + '%'); z.lastElementChild.textContent = c ? 'Coupé' : n + ' %';
  $('use', b).setAttribute('href', 'icones.svg#' + (c ? 'coupe' : 'son')); b.setAttribute('aria-label', c ? 'Remettre le son' : 'Couper le son');
}
function plusFort(k) { coupe = false; changerNiveau(niveau() + k); }
/* Le téléphone peut faire démarrer YouTube sans le son : on le rallume, et s'il refuse on propose un gros bouton. */
function verifierSon(x, essais = 0) {
  if (v !== x || !surYT() || document.hidden) return;
  const e = yt?.getPlayerState?.(), muet = yt?.isMuted?.();
  if (!coupe && muet) yt.unMute();
  if (essais === 5 && e !== 1 && e !== 3 && e !== 2) { yt?.mute?.(); yt?.playVideo?.(); $('.avec-son', L).hidden = false; return; }
  if (essais >= 6) { $('.avec-son', L).hidden = coupe || !muet; return; }
  setTimeout(() => verifierSon(x, essais + 1), 500);
}
/* Le message du téléphone : on le touche, on revient dans l'application. */
function prevenir() { const x = v; if (x) illustration(x).catch(() => '').then(i => v === x && banniere(x.t, (mode === 'audio' ? 'Audio en cours. ' : 'En lecture. ') + 'Touchez pour revenir dans l’application.', i)); }

/* ---------- Ouvrir ---------- */
/* Notre fichier d'abord : le son part tout de suite et continue quand on quitte. YouTube sert pour la haute qualité, ou s'il n'y a pas de fichier. */
const illisibles = new Set();
const assez = x => { const q = qualite(x.id); return q !== 'haute' || x.h >= 720; };
const mieuxSurYT = (x, g) => aVideo(x) && /^[\w-]{11}$/.test(x.id) && navigator.onLine && !illisibles.has(x.id) && !assez(x) && !(g.video && qualite(x.id) !== 'haute');
export async function ouvrir(x, { mode: m, suite: s, plein = true, depuis, liste, suivi } = {}) {
  if (!x) return;
  const meme = v && v.id === x.id, g = garde(x.id);
  if (!suivi) { choisi = m || ''; if (!meme) deListe = !!liste; }
  if (mieuxSurYT(x, g)) m ??= 'yt';
  m ??= g.video ? 'video' : g.audio ? 'audio' : undefined;
  m ??= aFichier(x) ? (aVideo(x) ? 'video' : 'audio') : 'yt';
  if (m === 'audio' && !aFichier(x)) return preparer(x, 'audio');
  if (!L) batir();
  /* Les lecteurs doivent démarrer dans le geste de la personne : on les réveille tout de suite. */
  const memoire = meme ? temps() : 0;
  if (v) { retenir(); if (!meme && temps() > 5) conserver(); couper(); }
  if (!meme) { effacerPassage(); relancee(x.id); }
  v = x; mode = m; gardee = ''; relais = false;
  if (s) { suite = s.filter(y => y.id !== x.id); if (!suivi && melange()) suite = melanger(suite); } else if (!meme) suite = suite.some(y => y.id === x.id) ? suite.filter(y => y.id !== x.id) : proches(x);
  if (!suivi && !meme) { if (!deListe && suite.length < 12) { const S = new Set(suite.map(y => y.id)); suite.push(...proches(x).filter(y => !S.has(y.id)).slice(0, 18 - suite.length)); } reste = suite.length; }
  L.hidden = false;
  L.dataset.mode = m;
  $('.panne', L).hidden = true;
  if (plein) montrer(); else reduireVue();
  const im = vignette(x);
  $('.platine img', L).src = $('.mini-im', L).src = im || 'logo-focus.webp';
  mv.poster = im;
  dessiner();
  signal();
  $('.avec-son', L).hidden = true; appliquerSon();
  garderImage(x, 'images');
  if (!suivi) autoriserBanniere();
  compteExact(x).catch(() => {}).then(() => compter(x, 'views'));
  const t = depuis ?? (memoire || position(x.id));
  if (m === 'yt') {
    /* Application quittée : la suite commence directement en audio. */
    if (document.hidden && aFichier(x) && lire('ecran', true)) { relais = true; ma.src = adresse(x, 'audio'); ma.playbackRate = lire('vit', 1); if (t) ma.currentTime = t; ma.play().catch(() => etat()); return session(); }
    return ouvrirYT(x, t);
  }
  const o = await source(x, m);
  if (v !== x || mode !== m) return;
  if (!o) return panne();
  src = o.src; local = o.local;
  /* Écran éteint, la vidéo suivante démarre directement en audio. */
  if (document.hidden && m === 'video' && lire('ecran', true)) { relais = true; mv.src = src; }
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
  const h = $('#cadre-yt', L) || $('.yt', L).appendChild(Object.assign(document.createElement('div'), { id: 'cadre-yt' }));
  cadre.regler(qualite(x.id));
  yt = new YT.Player(h, {
    videoId: x.id, width: '100%', height: '100%',
    playerVars: { autoplay: 0, controls: 0, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, start: Math.floor(t || 0) },
    events: {
      onReady: e => { if (v !== x) return; appliquerSon(); e.target.playVideo(); verifierSon(x); },
      onStateChange: e => { if (e.data === 1) { signal(); surveiller(); if (!coupe && yt?.isMuted?.()) verifierSon(x, 3); } if (e.data === 0) termine(); etat(); },
      onError: () => { illisibles.add(x.id); if (v === x && aFichier(x)) return ouvrir(x, { suivi: true }); panne('Cette vidéo n’est plus lisible ici. Elle a peut-être été retirée de YouTube.'); }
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
  p.innerHTML = `${icone('wifi')}<b>${texte ? 'Lecture impossible' : 'Cette vidéo a besoin de la connexion'}</b><span>${texte || (hors ? 'Vous êtes hors connexion.' : 'La connexion est trop faible ou coupée.')}</span>${n && !texte ? '<a class="btn" href="bibliotheque.html">Voir mes téléchargements</a>' : '<button data-re>Réessayer</button>'}`;
  const b = $('[data-re]', p);
  if (b) b.onclick = () => ouvrir(v, { mode });
}

function couper() {
  mv.pause(); ma.pause();
  for (const m of [mv, ma]) if (m.getAttribute('src')) { m.removeAttribute('src'); m.load(); }
  if (src.startsWith('blob:')) URL.revokeObjectURL(src);
  src = '';
  if (yt) { try { yt.destroy(); } catch { /* déjà détruit */ } yt = null; }
  $('.yt', L).innerHTML = '<div id="cadre-yt"></div>';
}

/* ---------- Commandes ---------- */
function basculer() {
  if (!v) return;
  if (surYT()) return arrete() ? yt?.playVideo?.() : yt?.pauseVideo?.();
  const m = media();
  m.paused ? m.play().catch(() => panne()) : m.pause();
}
export const pause = () => { if (!v) return; surYT() ? yt?.pauseVideo?.() : media().pause(); };
function aller(t) {
  t = Math.max(0, Math.min(t, longueur() - 1));
  surYT() ? yt?.seekTo?.(t, true) : media().currentTime = t;
  avance();
}
const lisible = x => navigator.onLine || Object.keys(garde(x.id)).length;
function suivant(auto) {
  const son = choisi === 'audio', bon = x => lisible(x) && (!son || aFichier(x));
  if (reste <= 0 && repetition() !== 'liste') {
    if (deListe && auto) { etat(); return dire('C’est la fin de la liste.'); }
    if (!deListe) { suite = proches(v); reste = suite.length; }
  }
  const x = document.hidden && suite.find(y => bon(y) && (aFichier(y) || garde(y.id).audio || garde(y.id).video)) || suite.find(bon);
  if (!x) { if (auto && repetition() === 'liste') { aller(0); return jouer(); } if (!auto) dire('C’est la fin de la liste.'); return etat(); }
  reste--;
  ouvrir(x, { mode: son ? 'audio' : undefined, suite: [...suite.filter(y => y.id !== x.id), v], plein: estPlein(), depuis: 0, suivi: true });
}
function precedent() {
  if (temps() > 5) return aller(0);
  const son = choisi === 'audio', x = suite.findLast(y => lisible(y) && (!son || aFichier(y)));
  if (!x) return aller(0);
  reste++;
  ouvrir(x, { mode: son ? 'audio' : undefined, suite: [v, ...suite.filter(y => y.id !== x.id)], plein: estPlein(), depuis: 0, suivi: true });
}
const jouer = () => surYT() ? yt?.playVideo?.() : media().play().catch(() => etat());
/* Plein écran : l'image seule pour nos fichiers, l'écran entier du lecteur pour YouTube. */
function grand() {
  const e = mode === 'yt' ? $('.scene', L) : mv;
  if (document.fullscreenElement) return document.exitFullscreen();
  if (e.requestFullscreen) return e.requestFullscreen().then(() => (mode === 'yt' || mv.videoWidth > mv.videoHeight) && screen.orientation?.lock?.('landscape')).catch(() => {});
  if (mode === 'yt') return e.classList.toggle('couche');
  mv.webkitEnterFullscreen?.();
}
/* La personne choisit la finesse de l'image ; la vidéo reprend au même endroit. */
function changerQualite() { const x = v; choisirQualite(x.id, () => { if (v !== x) return; if (mode === 'audio') return dessiner(); const t = temps(); retenir(); const s = suite; couper(); v = null; ouvrir(x, { suite: s, suivi: true, depuis: t, plein: estPlein() }); }); }
/* Répéter : non, toute la liste, ou ce titre seulement. */
export function repeter() { const n = { '': 'liste', liste: 'une', une: '' }[repetition()]; ecrire('rep', n); outils(); }
function melangerListe() { const o = !melange(); ecrire('alea', o); if (o) { suite = melanger(suite); dessiner(); } outils(); }
function outils() {
  if (!L) return;
  const r = repetition(), b = $('[data-c=rep]', L);
  b.innerHTML = `${icone(r === 'une' ? 'repeter1' : 'repeter')}<span>${{ '': 'Répéter', liste: 'Tout', une: 'Ce titre' }[r]}</span>`;
  b.setAttribute('aria-pressed', !!r); $('[data-c=alea]', L).setAttribute('aria-pressed', melange()); $('[data-c=pass]', L).setAttribute('aria-pressed', pb !== null);
}
/* Un passage : du début choisi à la fin choisie, il se répète jusqu'à ce qu'on l'enlève. */
function ouvrirPassage() { const P = $('.passage', L); if (!P.hidden) return effacerPassage(); P.hidden = false; montrerPassage(); }
function effacerPassage() { pa = pb = null; if (!L) return; $('.passage', L).hidden = true; montrerPassage(); }
function passage(e) {
  const a = e.target.closest('[data-p]')?.dataset.p, t = temps();
  if (!a) return;
  if (a === 'x') return effacerPassage();
  if (a === 'a') { pa = t; if (pb !== null && pb <= pa + 1) pb = null; }
  if (a === 'b') { if (t <= (pa || 0) + 1) return dire('La fin doit venir après le début.'); pa ??= 0; pb = t; aller(pa); jouer(); }
  montrerPassage();
}
function montrerPassage() {
  const P = $('.passage', L), d = longueur() || 1, p = $('.piste', L);
  $('[data-p=a] b', P).textContent = pa === null ? '' : duree(pa); $('[data-p=b] b', P).textContent = pb === null ? '' : duree(pb);
  $('p', P).textContent = pb !== null ? 'Ce passage se répète.' : pa === null ? 'Touchez « Début » quand le passage commence.' : 'Touchez « Fin » quand il se termine.';
  p.classList.toggle('borne', pb !== null); p.style.setProperty('--a', (pa || 0) / d * 100 + '%'); p.style.setProperty('--b', (pb ?? d) / d * 100 + '%');
  outils();
}
function vitesse() {
  const V = [1, 1.25, 1.5, 2, .75], n = V[(V.indexOf(lire('vit', 1)) + 1) % V.length];
  ecrire('vit', n); mode === 'yt' ? yt?.setPlaybackRate?.(n) : media().playbackRate = n;
  $('[data-c=vitesse] b', L).textContent = String(n).replace('.', ',') + '×';
}
function minuterie() {
  const d = feuille(`<h2>Arrêt automatique</h2><p class="doux">La lecture s’arrête seule, pour s’endormir en écoutant.</p><div class="choix court">${[15, 30, 60, 90].map(m => `<button data-m="${m}">${m} minutes</button>`).join('')}<button data-m="0">Ne pas arrêter</button></div>`);
  $('.choix', d).onclick = e => { const m = e.target.dataset.m; if (m === undefined) return; clearTimeout(horloge); fin = 0; if (+m) { horloge = setTimeout(pause, m * 6e4); fin = 1; dire(`La lecture s’arrêtera dans ${m} minutes.`); } $('[data-c=nuit]', L).classList.toggle('actif', !!fin); d.close(); };
}
function termine() {
  noter(v, 0, longueur());
  conserver();
  if (pb !== null || repetition() === 'une') { aller(pb !== null ? pa : 0); return jouer(); }
  if (lire('enchainer', true) || deListe || repetition() === 'liste') suivant(true); else etat();
}
const retenir = () => { const t = temps(); if (t > 5) noter(v, t, longueur()); };
/* Combien de secondes d'avance a déjà le lecteur : on ne garde la vidéo que si cela ne gêne pas la lecture. */
const reserve = () => { const m = media(), b = m.buffered; for (let i = 0; i < b.length; i++) if (b.start(i) <= m.currentTime && b.end(i) >= m.currentTime) return b.end(i) - m.currentTime; return 0; };
/* Une vidéo commencée est gardée. Sur YouTube, elle le sera dès que son fichier existe. */
function conserver() {
  if (mode === 'yt' && enVue(v) && gardee !== v.id && lire('garder', true) && !garde(v.id).video) { gardee = v.id; mettreEnAttente(v, 'vus').catch(() => {}); return; }
  if (mode !== 'yt' && !local && gardee !== v.id) { gardee = v.id; garderVue(v, mode, src); }
}

let dernier = 0;
function avance() {
  const t = temps(), d = longueur();
  if (pb !== null && t >= pb) return aller(pa);
  if (d) { const p = $('.piste', L); p.value = t / d * 1000; p.style.setProperty('--p', t / d * 100 + '%'); L.style.setProperty('--p', t / d * 100 + '%'); }
  $('.t0', L).textContent = duree(t); $('.t1', L).textContent = duree(d);
  if (!document.hidden) jouait = !arrete();
  if (Date.now() - dernier > 5000) {
    dernier = Date.now(); retenir();
    if (d && (t / d > .3 || t > 8 && (mode === 'yt' || reserve() > Math.min(25, d - t - 1)))) conserver();
    try { navigator.mediaSession?.setPositionState?.({ duration: d, position: Math.min(t, d), playbackRate: media().playbackRate || 1 }); } catch { /* durée inconnue */ }
  }
}
/* La vidéo en cours est signalée partout où sa carte apparaît. */
function marquer(p) {
  const s = $('#en-cours') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'en-cours' })), c = v && `.v[data-id="${CSS.escape(v.id)}"]`;
  s.textContent = v ? `${c}{border-color:var(--or)}${c}:after{content:"${p ? 'En pause' : 'En lecture'}";position:absolute;inset:8px auto auto 8px;background:var(--or);color:var(--f2);font-weight:600;font-size:.76rem;line-height:1;padding:7px 9px;z-index:2;pointer-events:none}` : '';
}
function etat() {
  const p = arrete();
  if (!document.hidden) jouait = !p;
  if (!p && mode === 'video') surveiller();
  L.classList.toggle('joue', !p);
  marquer(p);
  $$('.jp', L).forEach(b => $('use', b).setAttribute('href', 'icones.svg#' + (p ? 'lire' : 'pause')));
  if (navigator.mediaSession && !surYT()) navigator.mediaSession.playbackState = p ? 'paused' : 'playing';
}
/* Barre de notification et écran verrouillé : titre, image et boutons du téléphone.
   L'image est fabriquée sur l'appareil, pour s'afficher aussi sans connexion ; à défaut, le logo. */
const IMAGES = new Map();
export async function illustration(x, audio = seulAudio(x) || v === x && mode === 'audio') {
  const cle = x.id + (audio ? '-a' : '');
  if (IMAGES.has(cle)) return IMAGES.get(cle);
  /* L'image déjà gardée sur l'appareil d'abord : elle reste visible sans connexion. */
  const lire1 = async u => createImageBitmap(await (await caches.match(u).catch(() => null) || await fetch(u, { mode: 'cors', credentials: 'omit' })).blob());
  let perdue = false; const logo = () => { perdue = !!u; return lire1('icone-512.png'); }, u = vignette(x), i = u ? await lire1(u).catch(logo) : await logo();
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), g = c.getContext('2d'), k = Math.max(512 / i.width, 512 / i.height), l = Math.min(512 / i.width, 512 / i.height);
  g.drawImage(i, (512 - i.width * k) / 2, (512 - i.height * k) / 2, i.width * k, i.height * k);
  if (i.width !== i.height) { g.fillStyle = '#1a0000cc'; g.fillRect(0, 0, 512, 512); g.drawImage(i, (512 - i.width * l) / 2, (512 - i.height * l) / 2, i.width * l, i.height * l); }
  if (audio) { g.fillStyle = '#d4af5a'; g.fillRect(0, 412, 512, 100); g.fillStyle = '#1a0000'; g.font = '700 64px Montserrat, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AUDIO', 256, 464); }
  const d = c.toDataURL('image/jpeg', .85);
  if (IMAGES.size > 20) IMAGES.clear();
  if (!perdue) IMAGES.set(cle, d);
  return d;
}
function session() {
  const s = navigator.mediaSession, x = v, audio = mode === 'audio';
  if (document.hidden) prevenir();
  if (!s || !window.MediaMetadata) return;
  const poser = (src, type) => { s.metadata = new MediaMetadata({ title: x.t, artist: (audio ? 'Audio • ' : '') + (sous(x) || 'URHCFocus'), album: 'URHCFocus', artwork: [{ src, ...(type && { sizes: '512x512', type }) }] }); };
  vignette(x) && navigator.onLine ? poser(vignette(x)) : poser(new URL('icone-512.png', location).href, 'image/png');
  illustration(x).then(u => v === x && poser(u, 'image/jpeg')).catch(() => {});
  const a = { play: basculer, pause: basculer, seekbackward: () => aller(temps() - 10), seekforward: () => aller(temps() + 30), previoustrack: precedent, nexttrack: () => suivant(), seekto: e => aller(e.seekTime), stop: fermer };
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
export function agrandir() { montrer(); }
export function fermer() {
  const p = estPlein();
  retirerBanniere().catch(() => {});
  retenir(); couper();
  L.hidden = true; L.classList.remove('mini', 'plein', 'joue');
  document.documentElement.classList.remove('fige');
  v = null; mode = '';
  if (navigator.mediaSession) { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.metadata = null; }
  marquer();
  if (p && history.state?.lecteur) history.back();
  dispatchEvent(new Event('media-fini'));
}

function bouton(x) {
  const b = $('[data-a=dl]', L);
  if (!b || !v) return;
  const g = lire('saved', {})[v.id], c = enCours(v.id), p = x?.part ?? c?.part;
  b.classList.toggle('actif', !!g);
  b.innerHTML = c ? `${icone('fermer')}<span>${Math.round((p || 0) * 100)} %</span>` : `${icone(g ? 'ok' : 'hors')}<span>${g ? 'Téléchargé' : 'Télécharger'}</span>`;
}
function dessiner() {
  const f = aFichier(v), g = garde(v.id);
  $('.titre-mini', L).innerHTML = `<b>${esc(v.t)}</b>${mode === 'audio' ? `<small>${icone('casque', 'mini-ic')} Audio</small>` : sous(v) ? `<small>${esc(sous(v))}</small>` : ''}`;
  $('.fiche', L).innerHTML = `<h2>${esc(v.t)}</h2>
${f && aVideo(v) ? `<div class="bascule" role="group" aria-label="Mode de lecture"><button data-a="video" aria-pressed="${mode !== 'audio'}">${icone('video')} Regarder</button><button data-a="audio" aria-pressed="${mode === 'audio'}">${icone('casque')} Version audio</button></div>` : ''}
${sous(v) ? `<p class="range">${esc(sous(v))}</p>` : ''}<div class="ligne-c"><div class="actions"><button data-a="aime" class="${lire('l' + v.id, 0) ? 'actif' : ''}" aria-label="J’aime">${icone('coeur')}<span>${exact(v.l)}</span></button><button data-a="fav" class="${estFavori(v.id) ? 'actif' : ''}">${icone('favori')}<span>Favori</span></button><button data-a="dl"></button><button data-a="part">${icone('partage')}<span>Partager</span></button><button data-a="autres">${icone('points')}<span>Plus</span></button></div></div>
<details class="desc"><summary><span class="nv">${exact(v.n)} vue${v.n > 1 ? 's' : ''}</span>${v.d ? ' • ' + ilya(v.d) : ''}${local || Object.keys(g).length ? ' • <b class="ici-s">Disponible sans connexion</b>' : ''}</summary><p>${v.d ? 'Publiée le ' + esc(v.d) : ''}</p></details>`;
  bouton();
  $('[data-c=vitesse] b', L).textContent = String(lire('vit', 1)).replace('.', ',') + '×';
  $('.qualite b', L).textContent = QUALITES[qualite(v.id)];
  $('.fiche', L).onclick = e => agir(e.target.closest('[data-a]')?.dataset.a, v);
  outils();
  const S = (choisi === 'audio' ? suite.filter(aFichier) : suite).filter(lisible).slice(0, 18);
  $('.suite', L).innerHTML = S.length ? `<div class="suite-t"><h3>À suivre</h3><label class="inter"><input type="checkbox" ${lire('enchainer', true) ? 'checked' : ''}><i></i> Enchaîner</label></div>${S.map((x, i) => `<button class="sv"${i > 5 ? ' hidden' : ''} data-id="${esc(x.id)}">${vignette(x) ? `<img loading="lazy" width="120" height="68" src="${esc(vignette(x))}" alt="">` : '<i class="vide"></i>'}<span><b>${esc(x.t)}</b><small>${nombre(x.n)} vue${x.n > 1 ? 's' : ''}${x.s ? ' • ' + duree(x.s) : ''}</small></span></button>`).join('')}${S.length > 6 ? '<p class="centre"><button class="creux" data-vp>Voir plus</button></p>' : ''}` : '';
  $('.suite', L).onclick = e => { if (e.target.closest('[data-vp]')) { $$('.sv[hidden]', L).forEach(x => x.hidden = false); return e.target.parentElement.remove(); } const b = e.target.closest('.sv'); if (b) ouvrir(suite.find(x => x.id === b.dataset.id), { suivi: true, mode: choisi === 'audio' ? 'audio' : undefined, suite: [...suite.filter(x => x.id !== b.dataset.id), v] }); };
  const c = $('.suite input', L);
  if (c) c.onchange = () => ecrire('enchainer', c.checked);
}

/* Les contenus voisins : même groupe, même paroisse, même type, puis un peu de surprise. */
export function proches(x) {
  const P = (TOUT.length ? TOUT : videosDeSuite()).filter(y => y.id !== x.id && enVue(y) && y.s !== 0);
  const gout = profil(P);
  return P.map(y => [y, Math.min(3, gout(y)) + (x.g && y.g === x.g ? 3 : 0) + (x.p && y.p === x.p ? 2 : 0) + (x.cat !== 'Autres' && y.cat === x.cat ? 2 : 0) + (y.c === x.c ? 1 : 0) + Math.random() * 2.5])
    .sort((a, b) => b[1] - a[1]).slice(0, 25).map(a => a[0]);
}

/* ---------- Actions communes au lecteur et aux cartes ---------- */
export async function agir(a, x, liste) {
  if (!a || !x) return;
  if (a === 'fermer') return fermer();
  const ici = v && v.id === x.id;
  if (a === 'regarder') return ouvrir(x, { suite: liste });
  if (a === 'video') return ici && mode !== 'audio' ? undefined : ouvrir(x, { suite: liste });
  if (a === 'audio') return ouvrir(x, { mode: 'audio', suite: liste?.filter(aFichier) });
  if (a === 'dl') {
    if (enCours(x.id)) return annuler(x.id);
    if (lire('saved', {})[x.id] && !ici) return dire('Déjà téléchargé.', 'Voir', () => dispatchEvent(new CustomEvent('aller', { detail: 'bibliotheque.html' })));
    return proposer(x);
  }
  if (a === 'autres') return menu(x.id);
  if (a === 'exp') return exporter(x);
  if (a === 'retirer') { await retirer(x.id); return dire('Retiré de l’appareil.'); }
  if (a === 'fav') { const o = favori(x.id); dire(o ? 'Ajouté à vos favoris.' : 'Retiré de vos favoris.'); if (ici) $('[data-a=fav]', L).classList.toggle('actif', o); return; }
  if (a === 'aime') {
    if (lire('l' + x.id, 0)) return dire('Vous aimez déjà cette vidéo.');
    ecrire('l' + x.id, 1); compter(x, 'likes');
    if (ici) $('[data-a=aime]', L).classList.add('actif');
    dire('Merci ! Votre j’aime est compté.');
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
