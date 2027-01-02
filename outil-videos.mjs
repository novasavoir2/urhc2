/* URHCFocus, préparation des vidéos.
   Ce programme tourne en arrière-plan sur le PC de l'administrateur. Il prend les vidéos du site l'une après l'autre,
   les demandées d'abord, en fait une vidéo légère et un audio, les met en ligne, puis les téléchargements partent seuls.
   Il s'arrête et reprend quand on veut : ce qui est fait n'est jamais refait. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const E = process.env;
const SITE = E.URHC_SITE || 'https://urhcfocus.vercel.app/';
const CLE = 'AIzaSyAzU8PzJIXgemvoiUnrkjguiIJea8O1m84';
const BASE = (E.URHC_BASE || 'https://firestore.googleapis.com') + '/v1/projects/urhc-ec99c/databases/(default)/documents';
const COMPTE = E.URHC_COMPTE || 'https://identitytoolkit.googleapis.com';
const JETON = E.URHC_JETON || 'https://securetoken.googleapis.com';
const NUAGE = E.URHC_NUAGE || 'https://api.cloudinary.com/v1_1/jcd371fs/auto/upload';
const PAUSE = E.URHC_PAUSE ? +E.URHC_PAUSE : 1;
const LIMITE = 95e6;
const PREFIXE = 'https://res.cloudinary.com/jcd371fs/video/upload/';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const COURS = path.join(ICI, 'en-cours'), JOURNAL = path.join(ICI, 'journal.txt'), ETAT = path.join(ICI, 'etat.json'), SESSION = path.join(ICI, 'session.json'), VERROU = path.join(ICI, 'en-marche');
fs.mkdirSync(COURS, { recursive: true });
const lireJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const etat = lireJson(ETAT, {});
const garder = () => fs.writeFileSync(ETAT, JSON.stringify(etat));
const dire = t => { console.log(t); try { if (poidsDe(JOURNAL) > 2e6) fs.rmSync(JOURNAL); fs.appendFileSync(JOURNAL, `${new Date().toLocaleString('fr-FR')}  ${t}\n`); } catch { /* journal facultatif */ } };
const attendre = s => new Promise(r => setTimeout(r, s * 1000 * PAUSE));
const poidsDe = f => { try { return fs.statSync(f).size; } catch { return 0; } };
const mo = o => (o / 1e6).toFixed(o < 1e7 ? 1 : 0).replace('.', ',') + ' Mo';

/* ---------- Programmes ---------- */
function lancer(prog, args) {
  return new Promise(ok => {
    const p = spawn(prog, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let sortie = '', erreur = '';
    p.stdout.on('data', x => { sortie = (sortie + x).slice(-2e5); });
    p.stderr.on('data', x => { erreur = (erreur + x).slice(-6000); });
    p.on('error', e => ok({ code: -1, sortie, erreur: e.message }));
    p.on('close', code => ok({ code, sortie, erreur }));
  });
}
async function sonder(f) {
  const r = await lancer('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f]);
  try {
    const j = JSON.parse(r.sortie), v = j.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
    return { s: +j.format.duration || 0, video: v && { codec: v.codec_name, h: Math.min(v.height, v.width), pix: v.pix_fmt }, son: j.streams.some(s => s.codec_type === 'audio') };
  } catch { return null; }
}

/* ---------- Une vidéo légère de moins de 95 Mo, et un audio MP3 ---------- */
async function alleger(source) {
  const i = await sonder(source);
  if (!i?.s) throw Error('fichier illisible');
  const mp4 = path.join(COURS, 'sortie.mp4'), mp3 = path.join(COURS, 'sortie.mp3');
  const total = LIMITE * 8 / i.s / 1000, son = total < 170 ? 40 : 64, image = Math.min(340, Math.floor(total - son - 8));
  if (i.video) {
    const o = poidsDe(source), copie = i.video.codec === 'h264' && i.video.pix === 'yuv420p' && i.video.h <= 480 && o < LIMITE * .97 && o * 8 / i.s < 450e3;
    if (!copie && image < 70) dire('  Très longue : gardée en audio.');
    else {
      const h = image < 150 ? 240 : 360;
      const a = copie ? ['-c:v', 'copy'] : ['-vf', `scale=-2:'min(${h},ih)'`, '-r', image < 150 ? '20' : '25', '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-crf', '27', '-maxrate', image + 'k', '-bufsize', image * 2 + 'k'];
      const r = await lancer('ffmpeg', ['-y', '-v', 'error', '-i', source, '-map', '0:v:0', '-map', '0:a:0?', ...a, '-c:a', 'aac', '-b:a', son + 'k', '-ac', son < 64 ? '1' : '2', '-movflags', '+faststart', mp4]);
      if (r.code || !poidsDe(mp4)) throw Error('allègement : ' + r.erreur.trim().split('\n').pop());
      if (poidsDe(mp4) > 1e8) fs.rmSync(mp4);
    }
  }
  if (i.son) {
    const b = Math.max(24, Math.min(56, Math.floor(LIMITE * 8 / i.s / 1000)));
    const r = await lancer('ffmpeg', ['-y', '-v', 'error', '-i', source, '-vn', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', b + 'k', mp3]);
    if (r.code || !poidsDe(mp3)) throw Error('audio : ' + r.erreur.trim().split('\n').pop());
  }
  return { mp4: poidsDe(mp4) ? mp4 : '', mp3: poidsDe(mp3) ? mp3 : '', s: Math.round(i.s) };
}

/* ---------- Le site ---------- */
const valeur = v => v.stringValue ?? (v.integerValue !== undefined ? +v.integerValue : v.doubleValue ?? v.booleanValue ?? (v.arrayValue ? (v.arrayValue.values || []).map(valeur) : undefined));
const champs = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, valeur(v)]));
const coder = v => typeof v === 'number' ? { integerValue: String(Math.round(v)) } : { stringValue: String(v) };
async function json(url, o, essais = 3) {
  for (let n = 1; ; n++) {
    try {
      const r = await fetch(url, o), t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch { /* réponse vide */ }
      if (r.ok) return j;
      const m = j.error?.message || j[0]?.error?.message || 'réponse ' + r.status, e = Error(m); e.net = r.status >= 500 || r.status === 429; e.code = r.status; throw e;
    } catch (e) { if (n >= essais || e.net === false) throw e; await attendre(n * 8); }
  }
}
let session = lireJson(SESSION, null);
/* Première ouverture : le fichier d'installation apporte l'accès, rien à taper. */
if (E.URHC_ENTREE && process.argv[2] === 'installer') { session = { refaire: E.URHC_ENTREE, t: 0 }; fs.writeFileSync(SESSION, JSON.stringify(session), { mode: 0o600 }); }
async function connecter(email, password) {
  const j = await json(`${COMPTE}/v1/accounts:signInWithPassword?key=${CLE}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) }, 1);
  session = { id: j.idToken, refaire: j.refreshToken, t: Date.now() };
  fs.writeFileSync(SESSION, JSON.stringify({ refaire: session.refaire, t: 0 }), { mode: 0o600 });
}
async function jeton() {
  if (Date.now() - (session.t || 0) > 45 * 6e4) {
    const j = await json(`${JETON}/v1/token?key=${CLE}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(session.refaire) });
    session = { id: j.id_token, refaire: j.refresh_token, t: Date.now() };
    fs.writeFileSync(SESSION, JSON.stringify({ refaire: session.refaire, t: 0 }), { mode: 0o600 });
  }
  return session.id;
}
const entete = async () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + await jeton() });
async function lister(col) {
  const m = new Map(); let t = '';
  do { const j = await json(`${BASE}/${col}?pageSize=300&key=${CLE}${t ? '&pageToken=' + t : ''}`); for (const d of j.documents || []) m.set(d.name.split('/').pop(), champs(d.fields)); t = j.nextPageToken; } while (t);
  return m;
}
const lireDoc = c => json(`${BASE}/${c}?key=${CLE}`).then(d => champs(d.fields), e => { if (e.code === 404) return {}; throw e; });
const ecrireDoc = async (c, o, entier) => json(`${BASE}/${c}?key=${CLE}` + (entier ? '' : Object.keys(o).map(k => '&updateMask.fieldPaths=' + encodeURIComponent('`' + k + '`')).join('')), { method: 'PATCH', headers: await entete(), body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, y]) => [k, coder(y)])) }) });
const effacer = async c => json(`${BASE}/${c}?key=${CLE}`, { method: 'DELETE', headers: await entete() });
/* Les demandes arrivées depuis la dernière lecture. */
async function demandes(depuis) {
  const filtre = depuis ? { field: { fieldPath: 'date' }, op: 'GREATER_THAN', value: { integerValue: String(depuis) } } : { field: { fieldPath: 'nom' }, op: 'EQUAL', value: { stringValue: 'Demande' } };
  const L = await json(`${BASE}:runQuery?key=${CLE}`, { method: 'POST', headers: await entete(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'messages' }], where: { fieldFilter: filtre } } }) });
  return L.filter(x => x.document).map(x => ({ ...champs(x.document.fields), _: x.document.name.split('/').pop() })).filter(x => x.nom === 'Demande' && x.video);
}
async function televerser(f) {
  const b = new FormData();
  b.append('file', new Blob([fs.readFileSync(f)]), 'urhc' + path.extname(f)); b.append('upload_preset', 'urhc_upload');
  const r = await json(NUAGE, { method: 'POST', body: b }, 4);
  if (!r.secure_url) throw Error('envoi refusé');
  return r.secure_url;
}

/* ---------- La vidéo ---------- */
const nettoyer = () => { for (const f of fs.readdirSync(COURS)) fs.rmSync(path.join(COURS, f), { recursive: true, force: true }); };
async function prendre(v) {
  if (!fs.readdirSync(COURS).some(f => f.startsWith(v.id))) nettoyer();
  const r = await lancer('yt-dlp', ['--ignore-config', '--no-playlist', '--no-warnings', '--quiet', '--continue', '--retries', '10', '--fragment-retries', '10', '--socket-timeout', '30', '--windows-filenames', ...(process.versions.deno ? [] : ['--js-runtimes', 'node']),
    '-f', 'bv*[height<=360][vcodec^=avc1]+ba[ext=m4a]/b[height<=360][ext=mp4]/bv*[height<=480]+ba/b[height<=480]/bv*+ba/b', '--merge-output-format', 'mkv', '-o', path.join(COURS, '%(id)s.%(ext)s'), '--', 'https://www.youtube.com/watch?v=' + v.id]);
  const f = fs.readdirSync(COURS).find(x => x.startsWith(v.id + '.') && /\.(mp4|mkv|webm|m4a)$/.test(x) && !/\.f\d+\./.test(x));
  if (!r.code && f) return path.join(COURS, f);
  const e = r.erreur;
  if (/not a bot|HTTP Error 429|rate.?limit|try again later/i.test(e)) throw Error('PAUSE');
  if (/private video|video unavailable|been removed|terminated|does not exist|members-only/i.test(e)) throw Error('ABSENTE');
  throw Error(e.trim().split('\n').pop() || 'téléchargement interrompu');
}

/* ---------- Le travail ---------- */
let signe = 0, derniere = { etat: 'attente', titre: '', reste: 0 };
async function signaler(o, force) {
  fs.writeFileSync(VERROU, String(Date.now()));
  derniere = o;
  if (!force && Date.now() - signe < 4 * 6e4) return;
  signe = Date.now();
  await ecrireDoc('settings/outil', { t: signe, ...o }).catch(() => {});
}
const enMarche = () => Date.now() - (+lireJson(VERROU, 0) || 0) < 45e3;
async function verifier() {
  for (const p of ['yt-dlp', 'ffmpeg', 'ffprobe']) { const r = await lancer(p, [p === 'yt-dlp' ? '--version' : '-version']); if (r.code) throw Error(`Le programme ${p} ne démarre pas (${(r.erreur || r.code + '').trim().split('\n').pop()}).`); }
  if (!session) throw Error('La connexion administrateur manque. Reprenez l’installation depuis la page Téléchargements.');
}
const D = new Map(); let V = new Map(), cfg = {}, vu = 0, dernier = 0, masques = {}, maj = NaN, majOutil = 0;
const aFichier = v => v.url || v.audio, permise = v => cfg.recupTout || cfg.recupIds?.includes(v.id) || +v.u === 1;
const mots = t => ' ' + String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
const retiree = v => v.hidden || ` ${masques.ids || ''} ${masques.sup || ''} `.includes(` ${v.id} `) || cfg.hiddenCh?.includes(v.c) || (cfg.hiddenMots || []).some(w => mots(v.t).includes(mots(w)));
const aFaire = v => v && /^[\w-]{11}$/.test(v.id) && !retiree(v) && !aFichier(v) && !v.indispo && Date.now() > (etat[v.id]?.apres || 0) && permise(v);
const appliquer = P => { for (const [id, t] of Object.entries(P)) { const v = V.get(id); if (!v) continue; const [u, a, , p] = String(t).split('|'); if (t === '!') v.indispo = 1; else Object.assign(v, { url: u, audio: a, poids: +p || 0 }); } };
async function lireCatalogue() {
  const r = await fetch(SITE + 'videos.js'); if (!r.ok) throw Error('catalogue introuvable');
  const s = await r.text(), M = new Map(JSON.parse(s.slice(s.indexOf('['), s.lastIndexOf(']') + 1)).map(v => [v.id, v]));
  const [C, S, P] = await Promise.all([lister('videos'), lister('stats'), lireDoc('settings/prets')]);
  for (const [id, x] of C) M.set(id, { ...M.get(id), ...x, id });
  for (const v of M.values()) v.vues = (v.n || 0) + (S.get(v.id)?.views || 0);
  V = M; appliquer(P); vu = Date.now();
  /* Les compteurs de vues, réunis en une seule fiche : le site s'ouvre plus vite. */
  await ecrireDoc('settings/vues', { _t: vu, ...Object.fromEntries([...S].map(([id, x]) => [id, `${x.views || 0},${x.likes || 0}`])) }, true).catch(() => {});
}
async function lireReglages() { cfg = await lireDoc('settings/site'); if (cfg.maj !== maj) { masques = await lireDoc('settings/masques'); maj = cfg.maj; } }
async function finir(id) { for (const m of D.get(id)?.ids || []) await effacer('messages/' + m).catch(() => {}); D.delete(id); }

/* Une vidéo, du début à la fin. */
async function traiter(v) {
  dire('\n' + v.t);
  const x = await alleger(await prendre(v)), p = poidsDe(x.mp4) + poidsDe(x.mp3);
  if (!x.mp4 && !x.mp3) throw Error('rien à lire dans ce fichier');
  dire(`  Envoi : ${[x.mp4 && 'vidéo ' + mo(poidsDe(x.mp4)), x.mp3 && 'audio ' + mo(poidsDe(x.mp3))].filter(Boolean).join(', ')}`);
  const url = x.mp4 && await televerser(x.mp4), audio = x.mp3 && await televerser(x.mp3);
  await ecrireDoc('settings/prets', { [v.id]: [url, audio, '', p, v.s || x.s].map(y => String(y || '').replace(PREFIXE, '')).join('|') });
  Object.assign(v, { url, audio, poids: p }); delete etat[v.id]; garder(); nettoyer(); await finir(v.id);
}
/* Range l'échec : attendre, vidéo retirée, ou nouvel essai plus tard. Rend vrai s'il faut faire une pause. */
async function echec(v, e) {
  if (e.message === 'PAUSE') return true;
  const s = etat[v.id] ||= { n: 0 };
  if (e.message === 'ABSENTE' && (s.vide = (s.vide || 0) + 1) > 1) { v.indispo = 1; delete etat[v.id]; garder(); dire('  Retirée de YouTube.'); await ecrireDoc('settings/prets', { [v.id]: '!' }); await finir(v.id); return false; }
  s.n++; s.apres = Date.now() + Math.min(48, 2 ** s.n) * 18e5; garder(); dire('  Échec : ' + (e.message === 'ABSENTE' ? 'indisponible pour le moment' : e.message));
  if (e.code === 400 || e.code === 401) throw e;
  return false;
}

async function travailler() {
  if (enMarche()) await attendre(50);
  if (enMarche() && !E.URHC_TOURS) { dire('Déjà en marche dans une autre fenêtre.'); return 3; }
  await verifier();
  const battement = setInterval(() => signaler(derniere), 2e4); battement.unref?.();
  dire('URHCFocus prépare les vidéos. Laissez cette fenêtre réduite.');
  let pauses = 0, rates = 0;
  for (let tour = 0; !E.URHC_TOURS || tour < +E.URHC_TOURS; tour++) {
    try {
      if (Date.now() - vu > 6 * 36e5) await lireCatalogue();
      await lireReglages();
      if (cfg.outilPause) { await signaler({ etat: 'arret', titre: '', reste: 0 }); await attendre(60); continue; }
      for (const d of await demandes(dernier)) { const x = D.get(d.video) || D.set(d.video, { n: 0, ids: new Set() }).get(d.video); if (!x.ids.has(d._)) { x.ids.add(d._); x.n++; } dernier = Math.max(dernier, d.date || 0); }
      for (const id of [...D.keys()]) if (V.get(id) && (aFichier(V.get(id)) || V.get(id).indispo)) await finir(id);
      const occupe = [...V.values()].reduce((a, v) => a + (aFichier(v) ? +v.poids || 0 : 0), 0), max = (+cfg.espaceMax || 15) * 1e9;
      /* Les demandées d'abord. Ensuite toutes les autres : celles de l'URHC, les courtes avant les longues, les plus vues en premier.
         Les 15 derniers pour cent de l'espace restent aux demandes. */
      let L = [...D].sort(([, a], [, b]) => b.n - a.n).map(([id]) => V.get(id)).filter(aFaire);
      /* Celles que l'administrateur a choisies passent avant tout. */
      const choisies = (cfg.recupIds || []).map(id => V.get(id)).filter(aFaire); L = [...choisies, ...L.filter(v => !choisies.includes(v))];
      const rang = v => (+v.u === 1 ? 0 : 4) + (v.s > 1800 ? 2 : v.s > 900 ? 1 : 0), demandee = L.length > 0;
      if (!demandee && !cfg.recupChoix) L = [...V.values()].filter(aFaire).sort((a, b) => rang(a) - rang(b) || b.vues - a.vues);
      const plein = occupe > max * (demandee ? 1 : .85);
      if (!L.length || plein) { await signaler({ etat: L.length ? 'plein' : 'attente', titre: '', reste: L.length }); await attendre(60); continue; }
      const v = L[0];
      await signaler({ etat: 'travail', titre: v.t.slice(0, 120), reste: L.length }, true);
      try {
        appliquer(await lireDoc('settings/prets')); if (aFichier(v)) { await finir(v.id); continue; }
        await traiter(v); pauses = rates = 0;
        dire(`  En ligne. Encore ${L.length - 1}.`);
        await attendre(5 + Math.random() * 10);
      } catch (e) {
        if (await echec(v, e)) { pauses++; dire('  YouTube demande d’attendre un peu. Reprise automatique.'); await signaler({ etat: 'pause', titre: '', reste: L.length }, true); await attendre(Math.min(3600, 600 * pauses)); continue; }
        /* Trois échecs de suite : YouTube a sans doute changé quelque chose, on prend la dernière version. */
        if (e.message !== 'ABSENTE' && ++rates > 2 && Date.now() - majOutil > 6 * 36e5) { majOutil = Date.now(); rates = 0; dire('  Mise à jour…'); await lancer('yt-dlp', ['--update-to', 'nightly']); }
        await attendre(20);
      }
    } catch (e) {
      if (/TOKEN|USER_DISABLED|USER_NOT_FOUND|CREDENTIAL|PERMISSION|permission/.test(e.message)) { fs.rmSync(SESSION, { force: true }); throw Error('Votre accès a changé. Reprenez l’installation depuis la page Téléchargements de l’administration.'); }
      dire('Pas de réseau ou site injoignable. Nouvel essai dans une minute.'); await attendre(60);
    }
  }
  clearInterval(battement); return 0;
}

/* Installation : on prépare tout de suite une première vidéo, pour être sûr que tout marche. */
async function installer() {
  if (!await connexion()) return 1;
  if (enMarche()) { console.log('\nLe programme marche déjà sur ce PC. Rien à refaire.'); return 0; }
  await verifier(); fs.rmSync(ETAT, { force: true }); for (const k in etat) delete etat[k];
  await lireCatalogue(); await lireReglages();
  console.log('\nEssai avec une première vidéo. Cela prend quelques minutes...');
  const voulues = (cfg.recupIds || []).map(id => V.get(id)).filter(aFaire);
  const L = (voulues.length ? voulues : [...V.values()].filter(v => aFaire(v) && v.s > 45 && v.s < 400).sort((a, b) => b.u - a.u || b.vues - a.vues)).slice(0, 4);
  let der = '';
  for (const v of L) try { await traiter(v); der = ''; break; } catch (e) { der = e.message; if (await echec(v, e)) break; }
  if (!der) { await signaler({ etat: 'attente', titre: '', reste: 0 }, true); fs.rmSync(VERROU, { force: true }); console.log('\n  ***************************************\n  *   TOUT MARCHE. Vous avez terminé.   *\n  ***************************************'); return 0; }
  const mot = der === 'PAUSE' ? 'YouTube demande d’attendre un peu. Le programme reprendra seul.' : der === 'ABSENTE' ? 'Les vidéos d’essai ne sont plus sur YouTube. Le programme continue avec les autres.' : der;
  await signaler({ etat: 'erreur', titre: mot.slice(0, 200), reste: 0 }, true); fs.rmSync(VERROU, { force: true });
  console.log('\n  La première vidéo n’est pas passée : ' + mot + '\n  Le programme va réessayer tout seul. Prenez cette fenêtre en photo.'); return 0;
}

/* ---------- Première fois : la connexion administrateur ---------- */
function demander(question, cache) {
  return new Promise(ok => {
    const i = process.stdin; let t = '';
    process.stdout.write(question);
    const brut = cache && i.isTTY; if (brut) i.setRawMode(true);
    i.setEncoding('utf8'); i.resume();
    const lire = x => {
      for (const c of x) {
        if (c === '\u0003') process.exit(1);
        if (c === '\r' || c === '\n') { if (!t && c === '\n') continue; if (brut) i.setRawMode(false); i.off('data', lire); i.pause(); process.stdout.write(brut ? '\n' : ''); return ok(t.trim()); }
        if (c === '\b' || c === '\u007f') { if (t && brut) process.stdout.write('\b \b'); t = t.slice(0, -1); } else { t += c; if (brut) process.stdout.write('*'); }
      }
    };
    i.on('data', lire);
  });
}
async function connexion() {
  if (session) { try { session.t = 0; await jeton(); return true; } catch (e) { if (!/TOKEN|USER|CREDENTIAL/.test(e.message)) { console.log('\nPas de connexion internet : ' + e.message); return false; } session = null; } }
  console.log('\nÉcrivez votre compte administrateur du site. Une seule fois.\nLe mot de passe n’est pas enregistré.\n');
  for (let n = 0; n < 5; n++) {
    const email = E.URHC_EMAIL || await demander('E-mail : '), mdp = E.URHC_MDP || await demander('Mot de passe : ', true);
    try { await connecter(email, mdp); console.log('\nConnecté.'); return true; } catch (e) { console.log(/INVALID|NOT_FOUND|PASSWORD/.test(e.message) ? '\nE-mail ou mot de passe incorrect.\n' : '\nConnexion impossible : ' + e.message + '\n'); if (E.URHC_EMAIL) break; }
  }
  return false;
}

let code = 0;
try { code = process.argv[2] === 'installer' ? await installer() : await travailler(); } catch (e) { dire('\nArrêt : ' + e.message); code = 2; }
process.exit(code);
