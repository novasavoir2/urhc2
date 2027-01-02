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
function lancer(prog, args, max = 2e5) {
  return new Promise(ok => {
    const p = spawn(prog, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let sortie = '', erreur = '';
    p.stdout.on('data', x => { sortie = (sortie + x).slice(-max); });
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

/* Le petit côté de l'image, qu'elle soit couchée ou debout. */
const taille = h => `scale='if(gt(iw,ih),-2,${h})':'if(gt(iw,ih),${h},-2)':flags=lanczos`;
const x264 = (crf, max, ips) => ['-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-crf', crf, '-maxrate', max + 'k', '-bufsize', max * 2 + 'k', '-fpsmax', ips];
/* La version économique, pour choisir sa qualité au téléchargement. Inutile si elle n'est pas plus légère. */
async function reduire(de, vers) {
  const essai = vers + '.essai.mp4';
  const l = await lancer('ffmpeg', ['-y', '-v', 'error', '-i', de, '-vf', taille(240), ...x264('29', 190, '25'), '-c:a', 'aac', '-b:a', '40k', '-ac', '1', '-movflags', '+faststart', essai]);
  if (!l.code && poidsDe(essai) < poidsDe(de) * .75) fs.renameSync(essai, vers);
}

/* ---------- Une belle vidéo de moins de 95 Mo, une légère si elle pèse, et un audio MP3 ---------- */
async function alleger(source) {
  const i = await sonder(source);
  if (!i?.s) throw Error('fichier illisible');
  const mp4 = path.join(COURS, 'sortie.mp4'), petit = path.join(COURS, 'sortie-l.mp4'), mp3 = path.join(COURS, 'sortie.mp3');
  const total = LIMITE * 8 / i.s / 1000, son = total < 170 ? 40 : 64, image = Math.min(850, Math.floor(total - son - 8));
  let h = 0;
  if (i.video) {
    const o = poidsDe(source), copie = i.video.codec === 'h264' && i.video.pix === 'yuv420p' && i.video.h >= 440 && i.video.h <= 540 && o < LIMITE * .97 && o * 8 / i.s < 950e3;
    if (!copie && image < 70) dire('  Très longue : gardée en audio.');
    else {
      h = copie ? 480 : image < 150 ? 240 : image < 330 ? 360 : 480;
      /* Une image d'origine petite ou floue est nettoyée, agrandie, puis ses contours et ses couleurs sont renforcés. */
      const floue = i.video.h < 440 && h > 240, f = floue ? `hqdn3d=1.5:1.5:4:4,${taille(h)},unsharp=5:5:0.8:5:5:0,eq=contrast=1.04:saturation=1.08` : taille(h);
      const r = await lancer('ffmpeg', ['-y', '-v', 'error', '-i', source, '-map', '0:v:0', '-map', '0:a:0?', ...(copie ? ['-c:v', 'copy'] : ['-vf', f, ...x264('24', image, image < 150 ? '20' : '30')]), '-c:a', 'aac', '-b:a', son + 'k', '-ac', son < 64 ? '1' : '2', '-movflags', '+faststart', mp4]);
      if (r.code || !poidsDe(mp4)) throw Error('allègement : ' + r.erreur.trim().split('\n').pop());
      if (poidsDe(mp4) > 1e8) fs.rmSync(mp4);
      else if (poidsDe(mp4) > 5e6 && h > 240) await reduire(mp4, petit);
    }
  }
  if (i.son) {
    const b = Math.max(24, Math.min(56, Math.floor(LIMITE * 8 / i.s / 1000)));
    const r = await lancer('ffmpeg', ['-y', '-v', 'error', '-i', source, '-vn', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', b + 'k', mp3]);
    if (r.code || !poidsDe(mp3)) throw Error('audio : ' + r.erreur.trim().split('\n').pop());
  }
  const la = f => poidsDe(f) ? f : '';
  return { mp4: la(mp4), petit: la(petit), mp3: la(mp3), h, s: Math.round(i.s) };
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
    '-f', 'bv*[vcodec^=avc1]+ba[ext=m4a]/bv*+ba/b', '-S', 'res:480', '--merge-output-format', 'mkv', '-o', path.join(COURS, '%(id)s.%(ext)s'), '--', 'https://www.youtube.com/watch?v=' + v.id]);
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
  await ecrireDoc('settings/outil', { t: signe, v: 2, ...o }).catch(() => {});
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
const appliquer = P => { for (const [id, t] of Object.entries(P)) { const v = V.get(id); if (!v) continue; const [u, a, l, p] = String(t).split('|'); if (t === '!') v.indispo = 1; else Object.assign(v, { url: u, audio: a, leger: l, poids: +p || 0, pret: 1 }); } };
async function lireCatalogue() {
  const r = await fetch(SITE + 'videos.js'); if (!r.ok) throw Error('catalogue introuvable');
  const s = await r.text(), M = new Map(JSON.parse(s.slice(s.indexOf('['), s.lastIndexOf(']') + 1)).map(v => [v.id, v]));
  const [C, S, P, A] = await Promise.all([lister('videos'), lister('stats'), lireDoc('settings/prets'), lireDoc('settings/ajouts')]);
  for (const [id, t] of Object.entries(A)) if (!M.has(id)) { const x = JSON.parse(t); M.set(id, { id, t: x[0], c: x[1], d: x[2], s: +x[3] || 0, n: +x[4] || 0, l: +x[5] || 0, u: +x[6] || 0 }); }
  for (const [id, x] of C) M.set(id, { ...M.get(id), ...x, id });
  for (const v of M.values()) v.vues = (v.n || 0) + (S.get(v.id)?.views || 0);
  V = M; appliquer(P); vu = Date.now();
  /* Les compteurs de vues, réunis en une seule fiche : le site s'ouvre plus vite. */
  await compteurs(S);
}
let comptes = 0;
async function compteurs(S) { S ??= await lister('stats'); comptes = Date.now(); await ecrireDoc('settings/vues', { _t: comptes, ...Object.fromEntries([...S].map(([id, x]) => [id, `${x.views || 0},${x.likes || 0}`])) }, true).catch(() => {}); }
async function lireReglages() { cfg = await lireDoc('settings/site'); if (cfg.maj !== maj) { masques = await lireDoc('settings/masques'); maj = cfg.maj; } }
async function finir(id) { for (const m of D.get(id)?.ids || []) await effacer('messages/' + m).catch(() => {}); D.delete(id); }

/* ---------- Les nouvelles vidéos publiées au nom de l'URHC ---------- */
const CHAINES = `UCblM53QXBjK6GDtxwD2gysg UC-xmt9zhnwFXVnYLyZFs9Cg UCRpMMeEr7fiLxJRSn6imegg UCh38CcIZzZog8VIcwc4-AIw UCzvO8tshLtQcluPWYVe54vg UCTTZsZGESnL_qAn6yBlPyoA UCRWfT6-9__9jg8Hk5FjqikA UC7-j4PfABUjgwpEQyE91R6Q UCxMCdvMkOcRzAPLz9x-uVjA UCEIyrG0TeR4vmu0cG2gcGQw UCG7exDzEfwYoTAWBltyXVQQ UCdDPFzc2Txhj2EVPm_tEeXA UClBvYqXWXgpaX8nnWjJhFaw UCs6BVVJdSrnKRBxfVPCFq5g UCwATYt7illiqgDN_nulCHjw UCZm5QnLzwRnRtfkeuM1MwHw UCSy-m0buE67SW5yeEd6z6GQ UCajGEIuBFHbH-bhsuMaqeog UCoVciAHwxCHl4XA_Zspvf3A UCyZTxR1tSRQozcDuBpsIHLg UCQt34pPZ5SBCgCWTNj_ImoQ UC8m40744Uz5ySRjWc1om6UQ UCGx_CII3XIn8Ts9xb4tcA4g UCsfxo86Yox0yJoVJjjCv2RQ UC1cBD1346HfAtZFEkg_y7GA UCys2pwaOAGq1H_eBicHGk0w UC5yM5PMMN7_iGlQe1hTgKMg UCdw7MQEH3AiwnncsvYPma-g UCpRpYotFSJ3mmLkZqJfJNLQ UC3ZcXM7GnYLzLUD3zBjCANA UCRWj_Vm-WclR4lKOBv1DJpw UCAII2pchT-LCQa14AeMoWkA UCJcFopnCnUHfnweBboEt1jw UC2oYpsWrFFURmTmTdiS5Fdg UCDkxFUtqF00Zv4xottqcM1A UC8RKZq7Y96esb2s8mwcJWag UCk6TCo4U41VbH6xoQWhmJSA UCa1yGovPTldsZ7sCxIMZQLw UCxkpUavEJ9vzovQbGny5IMQ UC3L8JNCKCC_GYHPPz4N_bhA UCN2bA6GQAKE5gAJzBlQroUA`.split(/\s+/);
const MOTS = ['URHC', 'URHC Bénin', 'URHC chorale', 'URHC adoration', 'URHC folklore', 'URHC cantique', 'URHC prédication', 'URHC convention', 'URHC témoignage', 'Union Renaissance d’Hommes en Christ'];
const cite = t => /urhc|renaissance d ?hommes? en christ/.test(mots(t));
function classer(t) {
  const x = mots(t), a = r => r.test(x);
  return [a(/temoign/) ? 'Témoignage' : a(/convention/) ? 'Convention' : a(/adoration/) ? 'Adoration' : a(/louange/) ? 'Louange' : a(/predicat|enseignement|message|sermon|etude biblique/) ? 'Prédication' : a(/animation/) ? 'Animation' : a(/chant|chorale|cantique|folklore|akpa ?kpa|han /) ? 'Chants' : 'Autres', a(/folklore|akpa ?kpa/) ? 'Folklore' : a(/chorale/) ? 'Chorale' : a(/cantique/) ? 'Cantique' : '', '', ''];
}
const yt = (args, max) => lancer('yt-dlp', ['--ignore-config', '--no-warnings', '--quiet', '--ignore-errors', '--socket-timeout', '30', ...(process.versions.deno ? [] : ['--js-runtimes', 'node']), ...args], max);
const resultats = (q, periode) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=${periode}`;
/* Les informations de ces vidéos, dix à la fois. */
async function details(N, suite) {
  for (let k = 0; k < N.length; k += 10) {
    fs.writeFileSync(VERROU, String(Date.now()));
    if (k) dire(`  ${k} sur ${N.length}`);
    const r = await yt(['--skip-download', '--ignore-no-formats-error', '--extractor-args', 'youtube:skip=hls,dash,translated_subs', '--print', '%(.{id,title,channel,upload_date,duration,view_count,like_count,description,tags,availability})j', '--', ...N.slice(k, k + 10).map(i => 'https://www.youtube.com/watch?v=' + i)], 4e6);
    if (/not a bot|HTTP Error 429/i.test(r.erreur)) return dire('  YouTube demande d’attendre un peu : la suite plus tard.');
    for (const l of r.sortie.split('\n')) { let x; try { x = JSON.parse(l); } catch { continue; } suite(x); }
  }
}
/* Vues et j'aime de YouTube : d'abord les vidéos montrées en premier, puis les autres de l'URHC à tour de rôle. */
async function releverYouTube() {
  const mem = etat._cherche, lu = mem.lu ||= {}, tete = new Set([cfg.homeIds, cfg.medIds, cfg.tvIds].flat().filter(Boolean)), R = {};
  const L = [...V.values()].filter(v => /^[\w-]{11}$/.test(v.id) && !retiree(v) && !v.indispo && (+v.u === 1 || tete.has(v.id))).sort((a, b) => (lu[a.id] || 0) - (lu[b.id] || 0) || tete.has(b.id) - tete.has(a.id) || b.vues - a.vues).slice(0, 60);
  dire('Mise à jour des vues et des j’aime de YouTube…');
  await details(L.map(v => v.id), x => { if (x.view_count != null) R[x.id] = `${x.view_count},${x.like_count || 0}`; });
  for (const v of L) lu[v.id] = Date.now();
  const n = Object.keys(R).length, E = Object.entries(R);
  for (let k = 0; k < n; k += 40) await ecrireDoc('settings/youtube', Object.fromEntries(E.slice(k, k + 40)));
  garder(); dire(`  ${n} vidéos à jour.`);
}
async function chercherNouvelles() {
  const t = Date.now(), mem = etat._cherche ||= { vues: [] };
  dire('\nRecherche des nouvelles vidéos sur YouTube…');
  await signaler({ etat: 'travail', titre: 'Recherche de nouvelles vidéos', reste: derniere.reste }, true);
  const fin = async o => { mem.t = t; garder(); await ecrireDoc('settings/outil', { v: 2, rt: Date.now(), rn: 0, re: '', ...o }).catch(() => {}); };
  /* Deux listes : ce que publient les chaînes connues, et ce que YouTube trouve cette semaine, ce mois-ci, puis en tout. */
  const R = await Promise.all([
    yt(['--flat-playlist', '--playlist-end', '25', '--print', '%(id)s\t%(title)s', '--', ...CHAINES.map(c => 'https://www.youtube.com/channel/' + c)], 2e6),
    yt(['--flat-playlist', '--playlist-end', '40', '--print', '%(id)s\t%(title)s', '--', ...MOTS.flatMap(m => [resultats(m, 'EgQIBBAB'), resultats(m, 'EgIQAQ%253D%253D')])], 2e6)
  ]);
  const vues = new Set(mem.vues), titres = new Map(R.flatMap(r => r.sortie.split(/\r?\n/)).map(l => l.split('\t')).filter(x => /^[\w-]{11}$/.test(x[0]))), I = [...titres.keys()];
  if (!I.length) { const e = R.map(r => r.erreur).join(' '); dire('  La recherche n’a rien rendu.'); return fin({ re: /not a bot|429/i.test(e) ? 'YouTube demande d’attendre un peu. Nouvel essai demain.' : 'YouTube n’a pas répondu. Nouvel essai demain.' }); }
  /* Celles dont le titre cite l'URHC passent en premier. S'il en reste, la suite vient deux heures plus tard. */
  const inconnues = I.filter(i => !V.has(i) && !vues.has(i)), N = [...inconnues.filter(i => cite(titres.get(i) || '')), ...inconnues.filter(i => !cite(titres.get(i) || ''))].slice(0, 90), T = {};
  const serie = mem.suite && !((+cfg.chercheLe || 0) > (mem.t || 0)) ? mem.rn || 0 : 0;
  dire(`  ${I.length} vidéos vues, ${inconnues.length} inconnues, ${N.length} à regarder de près.`);
  await details(N, x => {
    mem.vues.push(x.id);
    if (!x.title || x.availability && x.availability !== 'public' || !cite([x.title, x.channel, x.description, ...(x.tags || [])].join(' '))) return;
    const d = String(x.upload_date || ''), titre = x.title.replace(/#[^\s#]+/g, ' ').replace(/\s+/g, ' ').trim() || x.title;
    T[x.id] = JSON.stringify([titre.slice(0, 180), x.channel || 'YouTube', d.length === 8 ? `${d.slice(6)}/${d.slice(4, 6)}/${d.slice(0, 4)}` : new Date().toLocaleDateString('fr-FR'), Math.round(x.duration || 0), x.view_count || 0, x.like_count || 0, 1, ...classer(x.title)]);
  });
  mem.vues = mem.vues.slice(-6000);
  const n = Object.keys(T).length;
  /* Par paquets : l'adresse de la demande reste courte. */
  for (let k = 0; k < n; k += 40) await ecrireDoc('settings/ajouts', Object.fromEntries(Object.entries(T).slice(k, k + 40)));
  if (n) { await ecrireDoc('settings/site', { maj: Date.now() }); vu = 0; }
  dire(`  ${n} nouvelle${n > 1 ? 's' : ''} vidéo${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''} au site.`);
  mem.suite = inconnues.length > N.length; mem.rn = serie + n;
  await fin({ rn: mem.rn });
  if (!mem.suite) await releverYouTube();
}
const rechercheVoulue = () => { const { t = 0, suite } = etat._cherche || {}; return (+cfg.chercheLe || 0) > t || Date.now() - t > (suite ? 72e5 : 864e5); };
/* Pendant les attentes longues, une recherche demandée passe quand même. */
async function patienter(s) {
  for (const f = Date.now() + s * 1000 * PAUSE; Date.now() < f;) { await attendre(Math.min(60, s)); try { const a = cfg.chercheLe; await lireReglages(); if (cfg.chercheLe !== a && rechercheVoulue()) await chercherNouvelles(); } catch { /* réseau absent */ } }
}
/* Le site a une version plus récente de ce programme ? On s'arrête, et travail.cmd repart avec elle. */
let neuve = Date.now();
async function aJour() {
  if (Date.now() - neuve < 3 * 36e5) return true;
  neuve = Date.now();
  try { const r = await fetch(SITE + 'outil-videos.mjs', { cache: 'no-store' }), t = await r.text(), n = x => x.replace(/\r/g, ''); return !r.ok || !t.includes('URHCFocus') || n(t) === n(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')); } catch { return true; }
}

/* Une vidéo, du début à la fin. */
async function traiter(v) {
  dire('\n' + v.t);
  const x = await alleger(await prendre(v)), p = poidsDe(x.mp4) + poidsDe(x.petit) + poidsDe(x.mp3);
  if (!x.mp4 && !x.mp3) throw Error('rien à lire dans ce fichier');
  dire(`  Envoi : ${[x.mp4 && `vidéo ${x.h}p ` + mo(poidsDe(x.mp4)), x.petit && 'vidéo légère ' + mo(poidsDe(x.petit)), x.mp3 && 'audio ' + mo(poidsDe(x.mp3))].filter(Boolean).join(', ')}`);
  const url = x.mp4 && await televerser(x.mp4), leger = x.petit && await televerser(x.petit), audio = x.mp3 && await televerser(x.mp3);
  await ecrireDoc('settings/prets', { [v.id]: [url, audio, leger, p, v.s || x.s, x.h].map(y => String(y || '').replace(PREFIXE, '')).join('|') });
  Object.assign(v, { url, audio, leger, poids: p, pret: 1 }); delete etat[v.id]; garder(); nettoyer(); await finir(v.id);
}
/* Une vidéo déjà en ligne n'a qu'une qualité : on lui ajoute la version économique, sans rien reprendre sur YouTube. */
async function completer() {
  const faites = etat._completes ||= [], v = [...V.values()].find(v => v.pret && v.url && !v.leger && v.poids > 6e6 && !faites.includes(v.id) && !retiree(v));
  if (!v) return false;
  faites.push(v.id); garder(); dire('\nVersion économique : ' + v.t); nettoyer();
  const de = path.join(COURS, 'enligne.mp4'), vers = path.join(COURS, 'sortie-l.mp4'), u = v.url.startsWith('http') ? v.url : PREFIXE + 'fl_original/' + v.url;
  try {
    const r = await fetch(u); if (!r.ok) throw Error('fichier injoignable');
    fs.writeFileSync(de, Buffer.from(await r.arrayBuffer()));
    const i = await sonder(de); await reduire(de, vers);
    if (!i?.video || !poidsDe(vers)) return true;
    const p = poidsDe(vers), leger = (await televerser(vers)).replace(PREFIXE, ''), x = String((await lireDoc('settings/prets'))[v.id] || '').split('|');
    if (x[0] !== v.url) return true;
    x[2] = leger; x[3] = (+x[3] || 0) + p; x[4] ||= ''; x[5] ||= i.video.h || '';
    await ecrireDoc('settings/prets', { [v.id]: x.join('|') }); Object.assign(v, { leger, poids: x[3] }); dire('  En ligne, ' + mo(p));
  } catch (e) { dire('  Plus tard : ' + e.message); } finally { nettoyer(); }
  return true;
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
      if (!await aJour()) { dire('Nouvelle version du programme : redémarrage.'); break; }
      if (rechercheVoulue()) { await chercherNouvelles(); if (!vu) await lireCatalogue(); }
      if (Date.now() - comptes > 72e5) await compteurs();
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
      if (!L.length || plein) { await signaler({ etat: L.length ? 'plein' : 'attente', titre: '', reste: L.length }); if (L.length || !await completer()) await attendre(60); continue; }
      const v = L[0];
      await signaler({ etat: 'travail', titre: v.t.slice(0, 120), reste: L.length }, true);
      try {
        appliquer(await lireDoc('settings/prets')); if (aFichier(v)) { await finir(v.id); continue; }
        await traiter(v); pauses = rates = 0;
        dire(`  En ligne. Encore ${L.length - 1}.`); await completer();
        await attendre(5 + Math.random() * 10);
      } catch (e) {
        if (await echec(v, e)) { pauses++; dire('  YouTube demande d’attendre un peu. Reprise automatique.'); await signaler({ etat: 'pause', titre: '', reste: L.length }, true); await patienter(Math.min(3600, 600 * pauses)); continue; }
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
