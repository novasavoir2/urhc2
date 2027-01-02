/* La beauté de l'image : trois qualités au choix, et une netteté ajoutée par l'appareil lui-même. */
import { $, feuille, icone, lire, ecrire, dire } from './base.js';

export const QUALITES = { eco: 'Économie', moy: 'Normale', haute: 'Haute' };
export const qualite = id => (id && lire('qv', {})[id]) || lire('qual', navigator.connection?.saveData ? 'eco' : 'moy');

/* YouTube choisit la finesse de l'image d'après la taille de son écran. On lui donne un grand écran,
   ou un petit pour économiser, puis on le ramène à la taille voulue. */
const LARGEUR = { eco: 426, moy: 1280, haute: 1920 };
export function cadrer(boite, q) {
  const poser = () => {
    const w = boite.clientWidth, h = boite.clientHeight; if (!w || !h) return;
    const d = window.devicePixelRatio || 1, l = q === 'eco' ? Math.min(w, Math.max(240, LARGEUR.eco / d)) : Math.max(w, LARGEUR[q] / d);
    for (const [k, v] of [['--l', Math.round(l) + 'px'], ['--h', Math.round(l * h / w) + 'px'], ['--e', w / Math.round(l)]]) boite.style.setProperty(k, v);
  };
  const o = window.ResizeObserver ? new ResizeObserver(poser) : null;
  o?.observe(boite); poser();
  return { regler(n) { q = n; poser(); }, fin() { o?.disconnect(); for (const k of ['--l', '--h', '--e']) boite.style.removeProperty(k); } };
}

/* Image plus nette : contours renforcés, couleurs un peu plus vives. Safari ne garde que les couleurs. */
const safari = /^((?!chrome|android|crios).)*safari/i.test(navigator.userAgent) || /iphone|ipad/i.test(navigator.userAgent);
document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="nettete" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feConvolveMatrix order="3" preserveAlpha="true" edgeMode="duplicate" kernelMatrix="0 -.22 0 -.22 1.88 -.22 0 -.22 0"/></filter></svg>');
export function embellir() {
  const o = lire('net', true), c = document.documentElement.classList, lent = safari || sessionStorage.netlent;
  c.toggle('net', o && !lent); c.toggle('net-doux', o && !!lent);
}
embellir();
/* Un téléphone qui peine garde seulement les couleurs : la vidéo reste fluide. */
let essai = false;
export function surveiller() {
  if (essai || !document.documentElement.classList.contains('net')) return;
  essai = true;
  setTimeout(() => {
    let n = 0; const t = performance.now();
    requestAnimationFrame(function pas() {
      if (document.hidden) { essai = false; return; }
      if (++n < 60) return requestAnimationFrame(pas);
      if ((performance.now() - t) / 60 > 42) { sessionStorage.netlent = 1; embellir(); }
    });
  }, 2500);
}

/* Le choix de la personne, pour une vidéo ou pour toutes. */
export function choisirQualite(id, apres) {
  const q = qualite(id), b = (k, i, t, p) => `<button data-q="${k}" aria-pressed="${k === q}">${icone(i)}<span><b>${t}</b><small>${p}</small></span>${k === q ? icone('ok') : ''}</button>`;
  const inter = (n, t, o) => `<label class="ligne-r"><span><b>${t}</b></span><span class="inter"><input type="checkbox" name="${n}" ${o ? 'checked' : ''}><i></i></span></label>`;
  const d = feuille(`<h2>Qualité de l’image</h2><div class="choix">${b('eco', 'wifi', 'Économiser mes données', 'Utilise le moins de mégas')}${b('moy', 'video', 'Qualité normale', 'Belle image, pour tous les jours')}${b('haute', 'etoile', 'Haute qualité', 'La plus belle image, demande plus de mégas')}</div><div class="regl">${inter('toutes', 'Garder ce choix pour toutes les vidéos', true)}${inter('net', 'Rendre l’image plus nette', lire('net', true))}</div>`);
  $('[name=net]', d).onchange = e => { ecrire('net', e.target.checked); embellir(); };
  $('.choix', d).onclick = e => {
    const n = e.target.closest('[data-q]')?.dataset.q; if (!n) return;
    const m = lire('qv', {});
    if ($('[name=toutes]', d).checked) { ecrire('qual', n); ecrire('qv', {}); } else { m[id] = n; ecrire('qv', m); }
    d.close(); dire({ eco: 'Vos données sont économisées.', moy: 'Qualité normale.', haute: 'Haute qualité.' }[n]);
    apres?.(n);
  };
}
