/* URHCFocus TV : le programme choisi, la chaîne de télévision de l'Église, ou un direct. */
import { doc, setDoc, getCount, collection, query, where, serverTimestamp, Timestamp } from './firebase.js';
import { app, db, $, esc, icone, lire, ecrire, dire, muette, banniere, autoriserBanniere, niveau, changerNiveau, volumeLibre } from './base.js';
import { CFG, reglages, videos, favori, estFavori, enVue, enDirect, adresse } from './donnees.js';
import { chargerYT, illustration } from './lecteur.js';
import { cadrer, qualite, choisirQualite, surveiller } from './image.js';

const touche = (t, i, n) => `<button data-t="${t}">${icone(i)} <span>${n}</span></button>`;
export const ECRAN = `<div class="tele" id="tele"><div class="vid"><div class="yt"><div id="tv"></div></div><div class="attente"><img src="logo-focus.webp" alt=""><p>La télévision s’allume…</p></div><span class="vw" title="Personnes présentes en ce moment">${icone('oeil')} <b>1</b> <span>en direct</span></span><img class="bug" src="logo-focus.webp" alt=""><div class="inter-ecran" hidden><img src="logo-focus.webp" alt=""><b>URHCFocus</b><p></p></div><button class="allumer" data-t="on"><img src="logo-focus.webp" alt="" width="84" height="84"><b>${icone('lire')} Allumer la TV</b><small></small></button></div>
<div class="bandeau"><b class="nom">URHCFocus TV</b><b class="dt"></b><div><span class="tk">Bienvenue sur URHCFocus.</span></div></div>
<div class="ctl">${touche('pp', 'pause', 'Pause')}${touche('vm', 'moins', 'Moins fort')}${touche('son', 'coupe', 'Son')}${touche('vp', 'plus', 'Plus fort')}${touche('qual', 'reglages', 'Qualité')}${touche('fav', 'favori', 'Favori')}${touche('plein', 'plein', 'Grand écran')}${touche('off', 'fermer', 'Éteindre')}</div></div>`;
/* La télévision affichée en ce moment : le bouton « Couper le son » agit sur elle. */
let ACTIVE = null;
export const tele = () => ACTIVE;

let decal = lire('decal', 0), cale = false;
/* Heure commune : on lit l'heure du serveur pour que tous les écrans soient ensemble. */
async function heure() {
  if (cale) return;
  let avant;
  for (let i = 0; i < 12; i++) {
    const a = Date.now(), d = (await fetch('manifest.webmanifest?t=' + a, { method: 'HEAD', cache: 'no-store' })).headers.get('date'), b = Date.now();
    if (!d) return;
    const x = +new Date(d);
    decal = x + 500 - (a + b) / 2;
    if (avant && x > avant) { decal = x - (a + b) / 2; break; }
    avant = x;
    await new Promise(r => setTimeout(r, 120));
  }
  cale = true; ecrire('decal', decal);
}

/* La télévision lit depuis YouTube : il lui faut un identifiant YouTube. */
const surYT = v => /^[\w-]{11}$/.test(v.id);
/* Programme automatique, si l'administration n'a rien choisi. */
export function autoTV(L, n) {
  n = +n || 20;
  const u = L.filter(v => enVue(v) && surYT(v) && v.s > 30), f = u.filter(v => /avotrou|avrotou|akpakpa|aquapa/i.test(v.t)).slice(0, Math.min(8, n));
  return [...f, ...u.filter(v => !f.includes(v) && ['Adoration', 'Prédication', 'Convention'].includes(v.cat)).slice(0, n - f.length)];
}
const CLE = c => JSON.stringify([c?.tvIds, c?.tvN, c?.direct, c?.hiddenCh, c?.ilS, c?.ilT, c?.ilA, c?.tvPause, c?.liveUrl, c?.liveTitle, c?.liveAt, c?.tvMode, c?.chaineUrl, c?.chaineNom, c?.tirage]);

/* Branche un signal : YouTube, Facebook, flux de télévision (.m3u8), fichier vidéo, ou lecteur d'une autre télévision.
   Rend les commandes du lecteur quand il en a, et dit ce qui a été reconnu. */
export function reconnaitre(t) {
  const u = (String(t).match(/<iframe[^>]+src=["']([^"']+)/i) || [0, String(t)])[1].trim().replace(/^\/\//, 'https://');
  if (!/^https:\/\//i.test(u)) return { type: '', url: u, mot: /^http:/i.test(u) ? 'Il faut une adresse qui commence par https.' : 'Collez un lien complet.' };
  const y = u.match(/(?:[?&]v=|youtu\.be\/|\/live\/|\/shorts\/|\/embed\/(?!live_stream))([\w-]{11})(?![\w-])/), c = u.match(/(?:\/channel\/|[?&]channel=)(UC[\w-]{22})/);
  if (/youtu/.test(u)) return y ? { type: 'yt', url: u, src: 'https://www.youtube.com/embed/' + y[1] + '?', mot: 'Vidéo ou direct YouTube' } : c ? { type: 'yt', url: u, src: `https://www.youtube.com/embed/live_stream?channel=${c[1]}&`, mot: 'Direct de la chaîne YouTube' } : { type: '', url: u, mot: 'Ouvrez le direct sur YouTube, touchez Partager, puis collez ce lien-là.' };
  if (/facebook\.com|fb\.watch/.test(u)) return { type: 'page', url: u, src: /plugins\/video/.test(u) ? u : 'https://www.facebook.com/plugins/video.php?autoplay=true&href=' + encodeURIComponent(u), mot: 'Direct Facebook' };
  if (/\.m3u8(\?|$)/i.test(u)) return { type: 'flux', url: u, mot: 'Signal de télévision' };
  if (/\.(mp4|webm|mp3|aac)(\?|$)/i.test(u)) return { type: 'video', url: u, mot: 'Fichier en ligne' };
  const d = u.match(/dailymotion\.com\/(?:embed\/)?video\/(\w+)/), w = u.match(/vimeo\.com\/(?:event\/)?(\d+)/);
  if (d) return { type: 'page', url: u, src: `https://www.dailymotion.com/embed/video/${d[1]}?autoplay=1&mute=1`, mot: 'Dailymotion' };
  if (w && !/player\./.test(u)) return { type: 'page', url: u, src: /event/.test(u) ? `https://vimeo.com/event/${w[1]}/embed` : `https://player.vimeo.com/video/${w[1]}?autoplay=1&muted=1`, mot: 'Vimeo' };
  if (/tiktok\.com/.test(u)) return { type: 'lien', url: u, mot: 'TikTok : un bouton ouvrira le direct' };
  return { type: 'page', url: u, src: u, mot: 'Lecteur d’un autre site' };
}
export async function brancher(boite, lien, dit = () => {}) {
  const r = reconnaitre(lien), cadre = (src, plus = '') => `<iframe id="tv" allow="autoplay;fullscreen;encrypted-media;picture-in-picture" allowfullscreen title="Direct" src="${esc(src)}${plus}"></iframe>`;
  if (!r.type || r.type === 'lien') { boite.outerHTML = `<div id="tv" class="lien-direct"><a class="btn plein" target="_blank" rel="noopener" href="${esc(r.url)}">${icone('direct')} Regarder le direct</a></div>`; return { fin() {} }; }
  const parent = boite.parentNode;
  if (r.type === 'page') { boite.outerHTML = cadre(r.src); return { fin() {} }; }
  if (r.type === 'yt') {
    boite.outerHTML = cadre(r.src, 'autoplay=1&amp;mute=1&amp;playsinline=1&amp;rel=0&amp;enablejsapi=1&amp;origin=' + encodeURIComponent(location.origin));
    const f = $('#tv', parent);
    try { await chargerYT(); } catch { return { fin() {} }; }
    return new Promise(ok => { let p; const t = setTimeout(() => ok({ fin() {} }), 9000); p = new YT.Player(f, { events: { onReady: () => { clearTimeout(t); ok({ P: p, fin: () => { try { p.destroy(); } catch { /* déjà fermé */ } } }); } } }); });
  }
  const v = Object.assign(document.createElement('video'), { id: 'tv', muted: true, autoplay: true, playsInline: true }); let h, mort = false;
  boite.replaceWith(v);
  /* iPhone et Safari lisent ce signal eux-mêmes, les autres passent par hls.js. */
  const seul = v.canPlayType('application/vnd.apple.mpegurl') && (!window.MediaSource || /^((?!chrome|android).)*safari/i.test(navigator.userAgent));
  if (r.type === 'flux' && !seul) {
    const H = (await import('./hls.js')).default;
    if (!H.isSupported()) { dit('Cet appareil ne lit pas ce signal. Mettez le navigateur à jour.'); return { fin() {} }; }
    h = new H({ liveSyncDurationCount: 4, manifestLoadingMaxRetry: 6 });
    h.on(H.Events.ERROR, (_, e) => { if (!e.fatal || mort) return; dit('Le signal est coupé. Il revient dès qu’il est rétabli.'); if (e.type === H.ErrorTypes.MEDIA_ERROR) h.recoverMediaError(); else setTimeout(() => !mort && h.loadSource(r.url), 8000); });
    h.loadSource(r.url); h.attachMedia(v);
  } else { v.src = r.url; v.onerror = () => { if (mort) return; dit('Le signal est coupé. Il revient dès qu’il est rétabli.'); setTimeout(() => { if (!mort) { v.src = r.url; v.play().catch(() => {}); } }, 8000); }; }
  v.onplaying = () => dit('');
  v.play().catch(() => {});
  return { P: { isMuted: () => v.muted, mute: () => { v.muted = true; }, unMute: () => { v.muted = false; }, setVolume: n => { v.volume = n / 100; }, playVideo: () => v.play().catch(() => {}), pauseVideo: () => v.pause() }, fin: () => { mort = true; h?.destroy(); v.pause(); v.removeAttribute('src'); v.load(); } };
}

/* Installe la télévision dans une page. Rend une fonction pour l'éteindre. */
export function allumer(racine) {
  const T = $('#tele', racine);
  if (!T) return () => {};
  const q = s => $(s, T), taches = [];
  let Q = [], ou = null, cadre = null, nomLive = '';
  /* La télévision ne s'allume que si la personne le veut. Le choix tient jusqu'à la fermeture de l'application. */
  let allumee; const marche = new Promise(k => { allumee = () => { T.classList.add('marche'); k(); }; });
  if (sessionStorage.tv === '1') allumee();
  q('.vw b').textContent = NOMBRE; dispatchEvent(new Event('tv-vue'));
  let P = null, mort = false, tenu = false, cede = false, cur = '', dernier = 0, annonce = null, ecoute = null;
  const son = new Audio(); son.volume = niveau() / 100;
  const fin = [() => taches.forEach(clearInterval)];
  const tk = t => q('.tk').textContent = t;
  taches.push(setInterval(() => q('.dt').textContent = new Date(Date.now() + decal).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), 1000));

  const montrerPause = o => { q('[data-t=pp]').innerHTML = `${icone(o ? 'lire' : 'pause')} <span>${o ? 'Lire' : 'Pause'}</span>`; };
  const estMuet = () => !P?.isMuted || P.isMuted();
  const majSon = () => { q('[data-t=son]').innerHTML = `${icone(estMuet() ? 'coupe' : 'son')} <span>${estMuet() ? 'Mettre le son' : 'Couper le son'}</span>`; dispatchEvent(new Event('tv-etat')); };
  const muet = () => { if (P?.mute) { P.mute(); annonce?.pause(); setTimeout(majSon, 150); } };
  const sonner = () => { if (!P?.unMute || cede) return; dispatchEvent(new Event('tv-son')); P.unMute(); P.setVolume(niveau()); if (!tenu) P.playVideo(); setTimeout(majSon, 150); };
  /* Premier toucher sur la page : la télévision prend le son, sauf si la personne l'a coupé. */
  const toucher = e => { if (!muette() && !cede && P && estMuet() && !e.target.closest?.('.ctl,#snd,.v,a,button,input,select,textarea,dialog,#lecteur,#intro')) sonner(); };
  addEventListener('pointerdown', toucher); fin.push(() => removeEventListener('pointerdown', toucher));
  const volume = () => { P?.setVolume?.(niveau()); son.volume = niveau() / 100; };
  addEventListener('volume', volume); fin.push(() => removeEventListener('volume', volume));
  /* Le téléphone a démarré la TV sans le son alors que la personne l'a allumée : on insiste un peu. */
  const insister = () => { for (const d of [700, 1800, 3500]) setTimeout(() => { if (!mort && P && !muette() && !cede && !tenu && !document.hidden && navigator.userActivation?.hasBeenActive && estMuet()) sonner(); }, d); };
  const moi = { muet: estMuet, couper: muet, sonner, prete: () => !!P?.unMute };
  ACTIVE = moi; fin.push(() => { if (ACTIVE === moi) ACTIVE = null; });
  const quandMedia = () => { cede = true; muet(); P?.pauseVideo?.(); }, reprise = () => { cede = false; if (!tenu) P?.playVideo?.(); };
  addEventListener('media-joue', quandMedia); addEventListener('media-fini', reprise);
  fin.push(() => { removeEventListener('media-joue', quandMedia); removeEventListener('media-fini', reprise); });

  (async () => {
    if (!navigator.onLine) { q('.allumer small').textContent = 'La télévision a besoin de la connexion.'; await marche; q('.attente p').textContent = 'La télévision a besoin de la connexion. Vos téléchargements, eux, marchent toujours.'; return; }
    const [L] = await Promise.all([videos(), heure().catch(() => {})]);
    await reglages(true);
    if (mort) return;
    /* L'ordre : la pause, puis le direct, puis la chaîne de télévision, puis le programme de vidéos. */
    const live = enDirect(), signal = live ? CFG.liveUrl : CFG.tvMode === 'chaine' && CFG.chaineUrl || '', nom = live ? CFG.liveTitle || 'URHCFocus' : CFG.chaineNom || 'Notre télévision';
    const IL = Math.min(15, Math.max(10, +CFG.ilS || 12)); let TOTAL = 0;
    ou = () => {
      if (CFG.direct) return [{ id: CFG.direct, t: 'En direct' }, null];
      let t = (Date.now() + decal) / 1000 % TOTAL;
      for (const v of Q) { if (t < v.s + IL) return [v, t]; t -= v.s + IL; }
      return [Q[0], 0];
    };
    /* Ce qui passe maintenant, écrit sous le bouton d'allumage. */
    const programme = () => {
      if (!CFG.direct && Q.length) q('.allumer small').textContent = 'En ce moment : ' + ou()[0].t;
    };
    if (CFG.tvPause || signal) {
      q('.allumer small').textContent = CFG.tvPause ? 'La diffusion reprend bientôt.' : (live ? 'En direct : ' : 'En ce moment : ') + nom;
    } else {
      let M = L; const ids = CFG.tvIds || [];
      if (ids.some(i => !M.find(v => v.id === i))) M = await videos({ toutes: true });
      Q = ids.map(i => M.find(v => v.id === i && surYT(v) && v.s > 30)).filter(Boolean);
      if (!Q.length) Q = autoTV(L, CFG.tvN);
      TOTAL = Q.reduce((a, v) => a + v.s + IL, 0);
      if (!TOTAL || mort) return;
      programme(); taches.push(setInterval(programme, 20000));
    }
    await marche;
    if (mort) return;
    cadre = cadrer(q('.yt'), qualite('tv')); fin.push(() => cadre.fin());
    const avant = CLE(CFG);
    import('./firebase-direct.js').then(m => {
      if (mort) return;
      ecoute = m.onSnapshot(m.doc(m.getFirestore(app), 'settings', 'site'), d => { if (!d.metadata.fromCache && CLE(d.data()) !== avant) { fermerTout(); racine.isConnected && dispatchEvent(new Event('tv-change')); } }, () => {});
      fin.push(() => ecoute?.());
    }).catch(() => {});

    taches.push(setInterval(() => { if (enDirect() !== live) { fermerTout(); racine.isConnected && dispatchEvent(new Event('tv-change')); } }, 5000));
    if (CFG.tvPause) { q('.inter-ecran').hidden = false; q('.inter-ecran p').textContent = 'La diffusion est en pause. Merci de revenir dans un instant.'; tk('URHCFocus TV est en pause.'); return; }
    if (signal) {
      T.classList.add('joue', 'en-direct'); nomLive = nom; const mot = (live ? 'EN DIRECT : ' : '') + nom; tk(mot);
      const b = await brancher(q('#tv'), signal, t => tk(t || mot));
      if (mort) return b.fin();
      fin.push(b.fin);
      if (b.P) { P = b.P; majSon(); if (!muette() && navigator.userActivation?.hasBeenActive && !document.querySelector('#intro')) sonner(); } else T.classList.add('sans-ctl');
      return;
    }

    const regler = () => {
      if (tenu || cede || !P?.getPlayerState) return;
      const [v, t] = ou(), entre = t !== null && t >= v.s;
      q('.inter-ecran').hidden = !entre;
      if (entre) {
        if (!annonce) { P.stopVideo(); cur = ''; q('.inter-ecran p').textContent = CFG.ilT || 'Vous êtes sur URHCFocus. Restez avec nous.'; annonce = new Audio(CFG.ilA || 'son2.mp4'); if (!P.isMuted()) annonce.play().catch(() => {}); }
        return;
      }
      if (annonce) { annonce.pause(); annonce = null; }
      if (v.id !== cur) { cur = v.id; P.loadVideoById({ videoId: v.id, startSeconds: t || 0 }); tk(`Vous êtes sur URHCFocus. Vous regardez : ${v.t}. Merci de regarder.`); programme(); q('[data-t=fav]').classList.toggle('actif', estFavori(cur)); }
      else {
        const e = P.getPlayerState();
        if (t !== null && Date.now() - dernier > 4000 && Math.abs(P.getCurrentTime() - t) > 1.5) { dernier = Date.now(); P.seekTo(t + .3, true); }
        if (e === -1 || e === 5) P.playVideo();
      }
    };
    try { await chargerYT(); } catch { q('.attente p').textContent = 'Connexion trop faible pour la télévision.'; return; }
    if (mort) return;
    const p = new YT.Player(q('#tv'), {
      width: '100%', height: '100%', playerVars: { autoplay: 1, mute: 1, controls: 0, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3 },
      events: {
        onReady: () => { P = p; setTimeout(() => T.classList.add('joue'), 9000); majSon(); regler(); if (!muette() && navigator.userActivation?.hasBeenActive && !document.querySelector('#intro')) sonner(); taches.push(setInterval(regler, 500)); },
        onStateChange: e => {
          if (e.data === 1) { if (!T.classList.contains('joue')) insister(); T.classList.add('joue'); surveiller(); }
          if (e.data === 2 && !cede && !document.hidden) { tenu = true; montrerPause(true); }
          if (e.data === 1) { if (cede) { cede = false; dispatchEvent(new Event('tv-son')); } if (tenu) { tenu = false; montrerPause(false); regler(); } }
        }
      }
    });
    fin.push(() => { try { p.destroy(); } catch { /* déjà fermé */ } });
  })();

  /* Application quittée, son allumé : la TV continue en audio si la vidéo a un fichier.
     Sinon un message dans la barre du téléphone permet de revenir. */
  let enSon = null;
  const quitterSon = () => { if (!enSon) return; enSon = null; son.pause(); son.removeAttribute('src'); if (navigator.mediaSession) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } };
  const jouerSon = (x, t) => {
    enSon = x; son.src = adresse(x, 'audio'); son.currentTime = t || 0;
    const s = navigator.mediaSession, poser = (src, type) => { if (enSon === x && s && window.MediaMetadata) s.metadata = new MediaMetadata({ title: x.t, artist: 'URHCFocus TV', album: 'URHCFocus', artwork: [{ src, sizes: '512x512', type }] }); };
    illustration(x).then(u => poser(u, 'image/jpeg')).catch(() => {});
    if (s) for (const [k, f] of [['play', () => son.play()], ['pause', () => son.pause()], ['nexttrack', suite]]) try { s.setActionHandler(k, f); } catch { /* non géré */ }
    return son.play();
  };
  const suite = () => { const i = Q.indexOf(enSon), x = [...Q.slice(i + 1), ...Q.slice(0, i + 1)].find(y => y.audio); x ? jouerSon(x, 0).catch(() => {}) : quitterSon(); };
  son.onended = suite;
  const cacher = () => {
    if (!document.hidden) { if (enSon) { quitterSon(); P?.unMute?.(); } if (P && !tenu && !cede) P.playVideo?.(); return; }
    if (!P || tenu || cede) return;
    const [x, t] = Q.length && ou ? ou() : [], titre = nomLive || x?.t || '', dit = () => (x ? illustration(x).catch(() => '') : Promise.resolve('')).then(i => banniere('URHCFocus TV', `${titre ? 'En ce moment : ' + titre + '. ' : ''}Touchez pour revenir dans l’application.`, i));
    if (!x?.audio || t >= x.s || estMuet() || !lire('ecran', true)) return void dit();
    jouerSon(x, t).then(() => { P?.mute?.(); dit(); }).catch(() => { quitterSon(); dit(); });
  };
  document.addEventListener('visibilitychange', cacher); fin.push(() => { document.removeEventListener('visibilitychange', cacher); quitterSon(); });

  T.onclick = async e => {
    const a = e.target.closest('[data-t]')?.dataset.t;
    if (!a) return;
    if (a === 'on') { if (!navigator.onLine) return dire('La télévision a besoin de la connexion.'); sessionStorage.tv = '1'; ecrire('off', 0); cede = false; dispatchEvent(new Event('tv-son')); autoriserBanniere(); return allumee(); }
    if (a === 'off') { sessionStorage.tv = '0'; if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); fermerTout(); return dispatchEvent(new Event('tv-change')); }
    if (a === 'qual') return choisirQualite('tv', n => { cadre?.regler(n); cur = ''; });
    if (a === 'plein') {
      if (document.fullscreenElement) return document.exitFullscreen();
      if (!T.requestFullscreen) return T.classList.toggle('couche');
      await T.requestFullscreen(); screen.orientation?.lock?.('landscape').catch(() => {});
      return;
    }
    if (!P) return;
    if (a === 'vm' || a === 'vp') { if (!volumeLibre) return dire('Réglez le son avec les boutons de votre téléphone.'); changerNiveau(niveau() + (a === 'vp' ? 10 : -10)); ecrire('off', 0); if (estMuet()) sonner(); return dire('Son : ' + niveau() + ' %'); }
    if (a === 'son') { const m = P.isMuted(); ecrire('off', m ? 0 : 1); m ? sonner() : muet(); }
    if (a === 'pp') { tenu = !tenu; montrerPause(tenu); tenu ? P.pauseVideo() : P.playVideo(); }
    if (a === 'fav' && cur) { const o = favori(cur); q('[data-t=fav]').classList.toggle('actif', o); dire(o ? 'Ajouté à vos favoris.' : 'Retiré de vos favoris.'); }
  };
  function fermerTout() { mort = true; annonce?.pause(); fin.splice(0).forEach(f => f()); }
  return fermerTout;
}

/* Combien de personnes sont là en ce moment : celles qui regardent la TV et celles qui sont dans l'application.
   Un appareil compte une seule fois, et reste compté quand la TV ou un audio continue écran éteint. */
export function presence() {
  let id = lire('vid', ''), dernier = 0; if (!id) ecrire('vid', id = Math.random().toString(36).slice(2) + Date.now().toString(36));
  let pret;
  const actif = () => !document.hidden || navigator.mediaSession?.playbackState === 'playing';
  const signe = async () => { if (!actif() || !navigator.onLine || Date.now() - dernier < 1e5) return; dernier = Date.now(); await setDoc(doc(db, 'presence', id), { t: serverTimestamp() }).catch(() => { dernier = 0; }); };
  const montrer = async () => {
    const V = [...document.querySelectorAll('.vw')]; if (!V.length || document.hidden || !navigator.onLine) return;
    try { await (pret ??= heure().catch(() => {})); const n = Math.max(1, (await getCount(query(collection(db, 'presence'), where('t', '>', Timestamp.fromMillis(Date.now() + decal - 240000))))).data().count); for (const v of V) $('b', v).textContent = NOMBRE = n; } catch { /* compteur facultatif */ }
  };
  const tour = async () => { await signe(); await montrer(); };
  tour(); setInterval(tour, 30000); document.addEventListener('visibilitychange', () => { if (!document.hidden) tour(); }); addEventListener('tv-vue', montrer);
}
let NOMBRE = 1;
