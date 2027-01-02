/* URHCFocus TV : le même programme, au même moment, sur tous les appareils. */
import { doc, setDoc, getCount, collection, query, where, serverTimestamp, Timestamp } from './firebase.js';
import { app, db, $, esc, icone, lire, ecrire, dire, muette } from './base.js';
import { CFG, reglages, videos, favori, estFavori } from './donnees.js';
import { chargerYT } from './lecteur.js';

export const ECRAN = `<div class="tele" id="tele"><div class="vid"><div id="tv"></div><div class="attente"><img src="logo-focus.webp" alt=""><p>La télévision s’allume…</p></div><img class="bug" src="logo-focus.webp" alt=""><div class="inter-ecran" hidden><img src="logo-focus.webp" alt=""><b>URHCFocus</b><p></p></div></div>
<div class="bandeau"><b class="nom">URHCFocus TV</b><b class="dt"></b><div><span class="tk">Bienvenue sur URHCFocus.</span></div></div>
<div class="ctl"><button data-t="pp" aria-label="Pause">${icone('pause')}</button><button data-t="son">${icone('coupe')} <span>Son</span></button><button data-t="fav" aria-label="Ajouter aux favoris">${icone('favori')}</button><button data-t="plein">${icone('plein')} <span>Grand écran</span></button><span class="vw" title="En train de regarder">${icone('oeil')} <b>1</b> <span>en direct</span></span></div></div>`;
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
  const u = L.filter(v => v.u && surYT(v) && v.s > 30), f = u.filter(v => /avotrou|avrotou|akpakpa|aquapa/i.test(v.t)).slice(0, Math.min(8, n));
  return [...f, ...u.filter(v => !f.includes(v) && ['Adoration', 'Prédication', 'Convention'].includes(v.cat)).slice(0, n - f.length)];
}
const CLE = c => JSON.stringify([c?.tvIds, c?.tvN, c?.direct, c?.hiddenCh, c?.ilS, c?.ilT, c?.ilA, c?.tvPause, c?.liveUrl, c?.liveTitle]);

function direct(u) {
  const y = u.match(/(?:v=|youtu\.be\/|live\/|shorts\/)([\w-]{11})/);
  const s = y ? `https://www.youtube.com/embed/${y[1]}?autoplay=1&mute=1&playsinline=1` : /facebook\.com|fb\.watch/.test(u) ? 'https://www.facebook.com/plugins/video.php?autoplay=true&href=' + encodeURIComponent(u) : '';
  return s ? `<iframe id="tv" allow="autoplay;fullscreen;encrypted-media;picture-in-picture" allowfullscreen title="Direct" src="${esc(s)}"></iframe>` : `<div id="tv" class="lien-direct"><a class="btn plein" target="_blank" rel="noopener" href="${esc(u)}">${icone('direct')} Regarder le direct</a></div>`;
}

/* Installe la télévision dans une page. Rend une fonction pour l'éteindre. */
export function allumer(racine) {
  const T = $('#tele', racine);
  if (!T) return () => {};
  const q = s => $(s, T), taches = [];
  let P = null, mort = false, tenu = false, cede = false, cur = '', dernier = 0, annonce = null, ecoute = null;
  const fin = [() => taches.forEach(clearInterval)];
  const tk = t => q('.tk').textContent = t;
  taches.push(setInterval(() => q('.dt').textContent = new Date(Date.now() + decal).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), 1000));

  const estMuet = () => !P?.isMuted || P.isMuted();
  const majSon = () => { q('[data-t=son]').innerHTML = `${icone(estMuet() ? 'coupe' : 'son')} <span>Son</span>`; dispatchEvent(new Event('tv-etat')); };
  const muet = () => { if (P?.mute) { P.mute(); annonce?.pause(); setTimeout(majSon, 150); } };
  const sonner = () => { if (!P?.unMute || cede) return; dispatchEvent(new Event('tv-son')); P.unMute(); P.setVolume(100); if (!tenu) P.playVideo(); setTimeout(majSon, 150); };
  /* Premier toucher sur la page : la télévision prend le son, sauf si la personne l'a coupé. */
  const toucher = e => { if (!muette() && !cede && P && estMuet() && !e.target.closest?.('.ctl,#snd,.v,a,button,input,select,textarea,dialog,#lecteur,#intro')) sonner(); };
  addEventListener('pointerdown', toucher); fin.push(() => removeEventListener('pointerdown', toucher));
  const moi = { muet: estMuet, couper: muet, sonner, prete: () => !!P?.unMute };
  ACTIVE = moi; fin.push(() => { if (ACTIVE === moi) ACTIVE = null; });
  const quandMedia = () => { cede = true; muet(); P?.pauseVideo?.(); }, reprise = () => { cede = false; if (!tenu) P?.playVideo?.(); };
  addEventListener('media-joue', quandMedia); addEventListener('media-fini', reprise);
  fin.push(() => { removeEventListener('media-joue', quandMedia); removeEventListener('media-fini', reprise); });

  (async () => {
    if (!navigator.onLine) { q('.attente p').textContent = 'La télévision a besoin de la connexion. Vos téléchargements, eux, marchent toujours.'; return; }
    const [L] = await Promise.all([videos(), heure().catch(() => {})]);
    await reglages(true);
    if (mort) return;
    presence(q, taches);
    const avant = CLE(CFG);
    import('./firebase-direct.js').then(m => {
      if (mort) return;
      ecoute = m.onSnapshot(m.doc(m.getFirestore(app), 'settings', 'site'), d => { if (!d.metadata.fromCache && CLE(d.data()) !== avant) { fermerTout(); racine.isConnected && dispatchEvent(new Event('tv-change')); } }, () => {});
      fin.push(() => ecoute?.());
    }).catch(() => {});

    if (CFG.tvPause || /^https:/.test(CFG.liveUrl || '')) { const O = racine.querySelector('#programme'); if (O) O.innerHTML = `<li class="ici"><b>${CFG.tvPause ? 'Pause' : 'En direct'}</b><span>${esc(CFG.tvPause ? 'La diffusion reprend bientôt.' : CFG.liveTitle || 'URHCFocus')}</span></li>`; }
    if (CFG.tvPause) { q('.inter-ecran').hidden = false; q('.inter-ecran p').textContent = 'La diffusion est en pause. Merci de revenir dans un instant.'; tk('URHCFocus TV est en pause.'); return; }
    if (/^https:/.test(CFG.liveUrl || '')) { q('#tv').outerHTML = direct(CFG.liveUrl); T.classList.add('joue', 'en-direct'); tk('EN DIRECT : ' + (CFG.liveTitle || 'URHCFocus') + '. Merci de regarder.'); return; }

    let M = L;
    const ids = CFG.tvIds || [];
    if (ids.some(i => !M.find(v => v.id === i))) M = await videos({ toutes: true });
    let Q = ids.map(i => M.find(v => v.id === i && surYT(v) && v.s > 30)).filter(Boolean);
    if (!Q.length) Q = autoTV(L, CFG.tvN);
    const IL = Math.min(15, Math.max(10, +CFG.ilS || 12)), TOTAL = Q.reduce((a, v) => a + v.s + IL, 0);
    if (!TOTAL || mort) return;
    const ou = () => {
      if (CFG.direct) return [{ id: CFG.direct, t: 'En direct' }, null];
      let t = (Date.now() + decal) / 1000 % TOTAL;
      for (const v of Q) { if (t < v.s + IL) return [v, t]; t -= v.s + IL; }
      return [Q[0], 0];
    };
    /* Ce qui passe maintenant et ensuite, avec l'heure de chaque vidéo. */
    const programme = () => {
      const O = racine.querySelector('#programme'); if (!O || CFG.direct) return;
      const [v, t] = ou(); let i = Q.indexOf(v), h = Date.now() + decal - t * 1000;
      O.innerHTML = Array.from({ length: Math.min(6, Q.length) }, (_, n) => { const x = Q[(i + n) % Q.length], l = `<li${n ? '' : ' class="ici"'} data-id="${esc(x.id)}"><b>${n ? new Date(h - decal).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : 'Maintenant'}</b><span>${esc(x.t)}</span></li>`; h += (x.s + IL) * 1000; return l; }).join('');
    };
    programme(); taches.push(setInterval(programme, 20000));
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
      width: '100%', height: '100%', playerVars: { autoplay: 1, mute: 1, controls: 1, fs: 0, rel: 0, playsinline: 1 },
      events: {
        onReady: () => { P = p; setTimeout(() => T.classList.add('joue'), 9000); majSon(); regler(); if (!muette() && navigator.userActivation?.hasBeenActive && !document.querySelector('#intro')) sonner(); taches.push(setInterval(regler, 500)); },
        onStateChange: e => {
          if (e.data === 1) T.classList.add('joue');
          if (e.data === 2 && !cede) { tenu = true; $('use', q('[data-t=pp]')).setAttribute('href', 'icones.svg#lire'); }
          if (e.data === 1) { if (cede) { cede = false; dispatchEvent(new Event('tv-son')); } if (tenu) { tenu = false; $('use', q('[data-t=pp]')).setAttribute('href', 'icones.svg#pause'); regler(); } }
        }
      }
    });
    fin.push(() => { try { p.destroy(); } catch { /* déjà fermé */ } });
  })();

  q('.ctl').onclick = async e => {
    const a = e.target.closest('[data-t]')?.dataset.t;
    if (a === 'plein') {
      if (document.fullscreenElement) return document.exitFullscreen();
      if (!T.requestFullscreen) return T.classList.toggle('couche');
      await T.requestFullscreen(); screen.orientation?.lock?.('landscape').catch(() => {});
      return;
    }
    if (!P) return;
    if (a === 'son') { const m = P.isMuted(); ecrire('off', m ? 0 : 1); m ? sonner() : muet(); }
    if (a === 'pp') { tenu = !tenu; $('use', q('[data-t=pp]')).setAttribute('href', 'icones.svg#' + (tenu ? 'lire' : 'pause')); tenu ? P.pauseVideo() : (regler(), P.playVideo()); }
    if (a === 'fav' && cur) { const o = favori(cur); q('[data-t=fav]').classList.toggle('actif', o); dire(o ? 'Ajouté à vos favoris.' : 'Retiré de vos favoris.'); }
  };
  function fermerTout() { mort = true; annonce?.pause(); fin.splice(0).forEach(f => f()); }
  return fermerTout;
}

/* Combien de personnes regardent en ce moment. */
function presence(q, taches) {
  let id = sessionStorage.vid; if (!id) sessionStorage.vid = id = Math.random().toString(36).slice(2);
  const battre = async () => {
    if (document.hidden) return;
    try {
      await setDoc(doc(db, 'presence', id), { t: serverTimestamp() });
      const r = await getCount(query(collection(db, 'presence'), where('t', '>', Timestamp.fromMillis(Date.now() + decal - 150000))));
      q('.vw b').textContent = Math.max(1, r.data().count);
    } catch { /* compteur facultatif */ }
  };
  battre(); taches.push(setInterval(battre, 60000));
}
