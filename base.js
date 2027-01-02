/* Outils communs : petits raccourcis, mémoire de l'appareil, feuilles, messages, formulaires. */
import { initializeApp, getFirestore, addDoc, collection } from './firebase.js';

export const app = initializeApp({
  apiKey: 'AIzaSyAzU8PzJIXgemvoiUnrkjguiIJea8O1m84',
  authDomain: 'urhc-ec99c.firebaseapp.com',
  projectId: 'urhc-ec99c',
  appId: '1:421368530107:web:887c766dcb1589a202559e'
});
export const db = getFirestore(app);
export const SITE = 'https://urhcfocus.vercel.app/';
export const WHATSAPP = '2290152552106';
export const ADMINS = ['mYiJdkXKSXZwSi3hGTZGChZZB7K2', 'yDiTLRnW7zPHe5zSAlqy8kwALZI3'];

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const icone = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="icones.svg#${n}"/></svg>`;
export const norm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const exact = n => (+n || 0).toLocaleString('fr-FR');
export const nombre = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : (+n || 0).toLocaleString('fr-FR');
export const duree = s => { s = Math.round(s || 0); const h = s / 3600 | 0, m = s % 3600 / 60 | 0, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export const poids = o => !o ? '' : o > 1e9 ? (o / 1e9).toFixed(1).replace('.', ',') + ' Go' : o > 1e6 ? Math.round(o / 1e6) + ' Mo' : Math.max(1, Math.round(o / 1e3)) + ' Ko';
export const quand = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/* Mémoire de l'appareil : jamais d'erreur bloquante si elle est pleine ou refusée. */
export const lire = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
export const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

/* La personne a-t-elle choisi de couper le son ? */
export const muette = () => lire('off', navigator.connection?.saveData ? 1 : 0) == 1;

/* Petit message en bas de l'écran. */
let minuteur;
export function dire(texte, action, faire) {
  let b = $('#dire');
  if (!b) { b = document.createElement('div'); b.id = 'dire'; b.setAttribute('role', 'status'); document.body.append(b); }
  b.innerHTML = `<span>${esc(texte)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) $('button', b).onclick = () => { b.classList.remove('vu'); faire(); };
  requestAnimationFrame(() => b.classList.add('vu'));
  clearTimeout(minuteur);
  minuteur = setTimeout(() => b.classList.remove('vu'), action ? 7000 : 3800);
}

/* Feuille qui monte du bas (téléphone) ou s'ouvre au centre (ordinateur). */
export function feuille(html, { large = false } = {}) {
  const d = document.createElement('dialog');
  d.className = 'feuille' + (large ? ' large' : '');
  d.innerHTML = `<div class="corps"><button class="rond fermer" aria-label="Fermer" value="x">${icone('fermer')}</button>${html}</div>`;
  document.body.append(d);
  const fin = () => { if (d.open) d.close(); };
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('.fermer,[data-fermer]')) fin(); });
  d.addEventListener('close', () => d.remove());
  d.showModal();
  return d;
}
export const confirmer = (titre, texte, oui) => new Promise(ok => {
  const d = feuille(`<h2>${esc(titre)}</h2><p>${esc(texte)}</p><div class="bar"><button data-oui>${esc(oui)}</button><button class="creux" data-fermer>Annuler</button></div>`);
  let r = false;
  $('[data-oui]', d).onclick = () => { r = true; d.close(); };
  d.addEventListener('close', () => ok(r));
});

/* Envoi d'un message à l'administrateur par e-mail (FormSubmit) et par WhatsApp. */
export const courriel = (d, sujet) => fetch('https://formsubmit.co/ajax/fredyanahahounde@gmail.com', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify({ ...d, _subject: 'URHCFocus : ' + sujet })
}).then(r => r.json()).then(r => { if (String(r.success) !== 'true') throw Error('refus'); });
export const whatsapp = texte => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texte)}`;

export function formulaire(f, col, merci, plus = d => d, apres = () => {}) {
  if (!f) return;
  $('button:not([type=button])', f).outerHTML = `<div class="bar"><button class="wa" value="wa">Envoyer par WhatsApp</button><button value="mail">Envoyer par e-mail</button></div>`;
  f.onsubmit = async e => {
    e.preventDefault();
    const d = plus(Object.fromEntries([...new FormData(f)].filter(x => x[1] !== ''))), b = e.submitter, L = Object.entries(d).filter(([k, v]) => v && !['uid', 'type'].includes(k));
    if (b?.value === 'wa') {
      window.open(whatsapp('Bonjour, message depuis URHCFocus\n' + L.map(([k, v]) => k + ' : ' + v).join('\n')), '_blank');
      addDoc(collection(db, col), { ...d, approved: false, date: Date.now() }).catch(() => {});
      f.reset(); return apres(d);
    }
    b && (b.disabled = true);
    const r = await Promise.allSettled([addDoc(collection(db, col), { ...d, approved: false, date: Date.now() }), courriel(Object.fromEntries(L), col)]);
    b && (b.disabled = false);
    if (r.some(x => x.status === 'fulfilled')) { f.reset(); dire(merci); apres(d); }
    else dire('Le message n’est pas parti. Vérifiez la connexion ou utilisez WhatsApp.');
  };
}

/* Tirage au sort stable : même graine, même ordre. */
export function hasard(graine) {
  let a = 0; for (const c of String(graine)) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const melanger = (L, r = Math.random) => { const a = [...L]; for (let i = a.length; i > 1;) { const j = r() * i-- | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* Le volume de l'application, le même pour la TV et pour le lecteur. L'iPhone ne le laisse régler qu'avec ses propres boutons. */
export const niveau = () => lire('vol', 100);
export const volumeLibre = (() => { const a = new Audio(); a.volume = .5; return a.volume === .5; })();
export function changerNiveau(n) { ecrire('vol', Math.max(0, Math.min(100, Math.round(n)))); dispatchEvent(new Event('volume')); }
if (niveau() < 10) ecrire('vol', 50);

/* Quand on quitte l'application pendant une lecture que le téléphone n'annonce pas lui-même (la TV, YouTube),
   un petit message reste dans la barre du haut : le toucher ramène ici. */
const TAG = 'urhc-lecture';
export const attente = { invite: false };
export function autoriserBanniere() {
  if (!window.Notification || !navigator.serviceWorker || Notification.permission !== 'default' || !matchMedia('(pointer:coarse)').matches || Date.now() < lire('notif', 0)) return;
  /* L'installation se propose d'abord : la question attend un peu, pour ne pas en montrer deux à la fois. */
  if (attente.invite) { attente.invite = false; return void setTimeout(autoriserBanniere, 15000); }
  ecrire('notif', Date.now() + 2 * 864e5);
  Notification.requestPermission().catch(() => {});
}
export async function banniere(titre, texte, image) {
  if (!window.Notification || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
  const r = await navigator.serviceWorker.ready;
  if (document.hidden) r.showNotification(titre, { body: texte, icon: image || 'icone-192.png', ...(image && { image }), badge: 'badge.png', tag: TAG, silent: true, requireInteraction: true, data: { url: location.href } }).catch(() => {});
}
export const retirerBanniere = async () => { if (window.Notification?.permission !== 'granted') return; const r = await navigator.serviceWorker?.getRegistration(); (await r?.getNotifications({ tag: TAG }))?.forEach(n => n.close()); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) retirerBanniere().catch(() => {}); });

/* Touche Ctrl coincée ou touchée sans le vouloir : la molette défile, elle ne grossit pas la page.
   Ctrl et + ou -, et le pincement à deux doigts, marchent toujours. */
addEventListener('wheel', e => {
  if (!e.ctrlKey || e.deltaMode === 0 && Math.abs(e.deltaY) < 40) return;
  e.preventDefault();
  const pas = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
  let b = e.target instanceof Element ? e.target : null;
  while (b && b !== document.body && b !== document.documentElement && !(b.scrollHeight > b.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(b).overflowY))) b = b.parentElement;
  (b && b !== document.body ? b : document.scrollingElement).scrollBy({ top: pas, behavior: 'instant' });
}, { passive: false });
