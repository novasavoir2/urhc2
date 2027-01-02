/* Administration d'URHCFocus. Chaque onglet se dessine quand on l'ouvre. */
import { doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection, query, where, writeBatch } from './firebase.js';
import { db, ADMINS, $, $$, esc, icone, norm, nombre, duree, quand, poids, dire, confirmer, feuille, melanger, ecrire } from './base.js';
import { CFG, reglages, videos, correspond, vignette, aFichier, retrouver } from './donnees.js';
import { MOI, compte, suivre, NOMS, RAISON, chiffres, empreinte } from './soutien.js';
import { televerser, versions } from './envoi.js';
import { autoTV } from './tele.js';

const site = () => doc(db, 'settings', 'site');
const regler = async (o, ok = 'Enregistré.') => { await setDoc(site(), o, { merge: true }); await reglages(true); dire(ok); };
const liste = async (c, ...q) => (await getDocs(q.length ? query(collection(db, c), ...q) : collection(db, c))).docs.map(d => ({ ...d.data(), _: d.id }));
const essai = f => async (...a) => { try { await f(...a); } catch (e) { dire(/permission/i.test(e.message + e.code) ? 'Refusé par Firebase. Reconnectez-vous avec le compte administrateur.' : 'Échec : ' + (e.message || 'réessayez.')); } };
const aujourdhui = () => new Date().toLocaleDateString('fr-FR');
const yt = s => (s.match(/(?:v=|youtu\.be\/|shorts\/|live\/)([\w-]{11})/) || (/^[\w-]{11}$/.test(s.trim()) ? [0, s.trim()] : [0, '']))[1];
let V = [], B = null;
const titre = id => V.find(v => v.id === id)?.t || id;
const charger = async frais => { V = await videos({ toutes: true, cachees: true, frais }); return V; };
/* Ce que le site lit pour ouvrir les téléchargements : une empreinte du numéro et un titre, jamais le numéro. */
async function publierNumeros() {
  const S = await liste('soutiens'), R = {};
  for (const x of S) if (!x.arret && chiffres(x._) === x._) R[x.h || await empreinte(x._)] = { r: x.rang === 'partenaire' ? 'partenaire' : 'soutien' };
  await setDoc(doc(db, 'settings', 'soutiens'), R);
}
async function enregistrer({ nom, tel, rang }) {
  const n = chiffres(tel); if (!n) throw Error('ce numéro est incomplet.');
  await setDoc(doc(db, 'soutiens', n), { nom, tel, h: await empreinte(n), date: Date.now(), arret: false, ...(rang && { rang }) }, { merge: true });
  return n;
}
const estSoutien = x => x.type === 'soutien' || (!!x.choix && !x.video);
const visible = v => !v.hidden && !(CFG.hiddenCh || []).includes(v.c);
const mini = v => vignette(v) ? `<img loading="lazy" width="112" height="63" src="${esc(vignette(v))}" alt="">` : '<i class="vide"></i>';
const ligne = (v, actions, plus = '') => `<div class="li" data-id="${esc(v.id)}">${mini(v)}<span><b>${esc(v.t)}</b><small>${[v.c, v.d, v.s ? duree(v.s) : ''].filter(Boolean).map(esc).join(', ')}${plus}</small></span><div class="li-a">${actions}</div></div>`;

const ONGLETS = {
  tableau: ['tableau', 'Vue d’ensemble'], soutiens: ['don', 'Soutiens'], fichiers: ['hors', 'Téléchargements'], tv: ['tv', 'Télévision et direct'], videos: ['video', 'Vidéos'], accueil: ['accueil', 'Accueil et Médias'],
  actus: ['actus', 'Actualités'], messages: ['contact', 'Boîte de réception'], textes: ['texte', 'Textes et photos'], chaines: ['chaine', 'Retirer une chaîne']
};

const VUE = {
  async tableau() {
    await charger();
    const [S, Z, T, R] = await Promise.all(['stats', 'messages', 'temoignages', 'propositions'].map(c => liste(c).catch(() => []))), P = Z.filter(x => estSoutien(x) && !x.traite), D = Z.filter(x => x.nom === 'Demande'), M = Z.filter(x => !estSoutien(x) && x.nom !== 'Demande');
    const som = k => S.reduce((a, x) => a + (+x[k] || 0), 0), att = P.length, aVoir = M.length + R.length + T.filter(x => !x.approved).length;
    const top = S.filter(x => x.views).sort((a, b) => b.views - a.views).slice(0, 8);
    B.innerHTML = `<h1>Vue d’ensemble</h1><div class="chiffres">${[[att, 'numéro' + (att > 1 ? 's' : '') + ' à valider', 'soutiens'], [aVoir, 'message' + (aVoir > 1 ? 's' : '') + ' à traiter', 'messages'], [D.length, 'vidéos demandées', 'fichiers'], [V.filter(aFichier).length, 'vidéos téléchargeables', 'fichiers'], [som('views'), 'lectures sur le site', ''], [V.filter(v => visible(v) && v.u).length, 'vidéos URHC en ligne', 'videos']].map(([n, t, o]) => `<a ${o ? `href="#${o}"` : ''}><b>${nombre(n)}</b><span>${t}</span></a>`).join('')}</div>
<h2>Les plus lues sur le site</h2><div class="lis">${top.map(x => { const v = V.find(y => y.id === x._); return v ? ligne(v, `<b>${nombre(x.views)}</b>`) : ''; }).join('') || '<p class="rien">Pas encore de lecture.</p>'}</div>`;
  },

  async soutiens() {
    const [Z, S] = await Promise.all([liste('messages'), liste('soutiens')]), P = Z.filter(estSoutien).sort((a, b) => b.date - a.date);
    const A = P.filter(x => !x.traite), F = P.filter(x => x.traite).slice(0, 30), T = S.filter(x => chiffres(x._) === x._).sort((a, b) => (b.date || 0) - (a.date || 0));
    B.innerHTML = `<h1>Soutiens</h1><p>Le numéro WhatsApp est la clé. Dès qu’il est validé ici, la personne l’écrit sur son appareil et tout s’ouvre : téléchargement, écoute sans connexion, export.</p>
<h2>À valider (${A.length})</h2><div class="lis">${A.map(x => `<div class="li sans-i" data-p="${x._}"><span><b>${esc(x.nom)}, ${esc(x.tel || 'sans numéro')}</b><small>${[x.choix, x.reseau, quand(x.date), x.reference && 'réf. ' + x.reference].filter(Boolean).map(esc).join(', ')}</small>${x.message ? `<p>${esc(x.message)}</p>` : ''}</span><div class="li-a"><button class="plein" data-ok>Valider le numéro</button><button data-non>Pas retrouvé</button></div></div>`).join('') || '<p class="rien">Rien à valider pour le moment.</p>'}</div>
<h2>Ajouter un numéro</h2><form class="form" id="aj"><label>Nom<input name="nom" required maxlength="80"></label><label>Numéro WhatsApp<input name="tel" type="tel" required pattern="[0-9+\\(\\)\\. \\-]{8,}" title="Écrivez le numéro en chiffres" maxlength="30" placeholder="01 52 55 21 06"></label><label>Titre<select name="rang"><option value="soutien">Soutien de l’œuvre</option><option value="partenaire">Partenaire</option></select></label><button class="plein">Ajouter</button></form>
<h2>Numéros ouverts (${T.filter(x => !x.arret).length})</h2><input type="search" id="sq" placeholder="Chercher un nom ou un numéro"><div class="lis" id="nl"></div>
<details><summary>Le texte affiché avant le premier téléchargement</summary><form class="form" id="rs"><label>Votre texte<textarea name="raison" rows="4" placeholder="${esc(RAISON)}">${esc(CFG.raison || '')}</textarea></label><button class="plein">Enregistrer</button></form></details>
${F.length ? `<h2>Déjà traités</h2><div class="lis">${F.map(x => `<div class="li sans-i" data-p="${x._}"><span><b>${esc(x.nom)}</b><small>${quand(x.date)}, ${x.traite === 'valide' ? 'validé' : 'pas retrouvé'}</small></span><div class="li-a"><button class="rond" data-sup aria-label="Supprimer">${icone('corbeille')}</button></div></div>`).join('')}</div>` : ''}`;
    const tracer = () => { const q = norm($('#sq').value), c = q.replace(/\D/g, ''); $("#nl").innerHTML = T.filter(x => !q || norm(x.nom).includes(q) || c && String(x.tel).replace(/\D/g, '').includes(c)).slice(0, 100).map(x => `<div class="li sans-i" data-s="${x._}"><span><b>${esc(x.nom)}, ${esc(x.tel)}</b><small>${x.arret ? 'Accès suspendu' : NOMS[x.rang === 'partenaire' ? 'partenaire' : 'soutien']}, depuis le ${quand(x.date)}</small></span><div class="li-a"><button data-r>${x.rang === 'partenaire' ? 'Retirer le titre de partenaire' : 'Nommer partenaire'}</button><button data-st>${x.arret ? 'Rouvrir' : 'Suspendre'}</button><button class="rond" data-eff aria-label="Supprimer">${icone('corbeille')}</button></div></div>`).join('') || '<p class="rien">Aucun numéro.</p>'; };
    tracer(); $('#sq').oninput = tracer;
    $('#rs').onsubmit = essai(async e => { e.preventDefault(); await regler({ raison: e.target.raison.value.trim() }); });
    $('#aj').onsubmit = essai(async e => { e.preventDefault(); await enregistrer(Object.fromEntries(new FormData(e.target))); await publierNumeros(); dire('Numéro ajouté. Tout est ouvert pour cette personne.'); VUE.soutiens(); });
    B.onclick = essai(async e => {
      const b = e.target.closest('button'), p = b?.closest('[data-p]'), s = b?.closest('[data-s]');
      if (p) {
        const x = P.find(y => y._ === p.dataset.p), r = doc(db, 'messages', x._);
        if ('sup' in b.dataset) { if (!await confirmer('Supprimer définitivement ?', x.nom, 'Supprimer')) return; await deleteDoc(r); return VUE.soutiens(); }
        $$('button', p).forEach(y => y.disabled = true);
        try {
          if ('ok' in b.dataset) { await enregistrer({ nom: x.nom, tel: x.tel, rang: /partenaire/i.test(x.choix) ? 'partenaire' : '' }); await publierNumeros(); await updateDoc(r, { traite: 'valide' }); dire('Validé. Les téléchargements sont ouverts pour ce numéro.'); }
          else { await updateDoc(r, { traite: 'refuse' }); dire('C’est noté.'); }
        } finally { $$('button', p).forEach(y => y.disabled = false); }
        return VUE.soutiens();
      }
      if (s) {
        const x = T.find(y => y._ === s.dataset.s), r = doc(db, 'soutiens', x._);
        if ('eff' in b.dataset) { if (!await confirmer('Supprimer ce numéro ?', x.nom + ' ne pourra plus télécharger.', 'Supprimer')) return; await deleteDoc(r); }
        else await updateDoc(r, 'r' in b.dataset ? { rang: x.rang === 'partenaire' ? 'soutien' : 'partenaire' } : { arret: !x.arret });
        await publierNumeros(); VUE.soutiens();
      }
    });
  },

  async fichiers() {
    await charger();
    const D = (await liste('messages')).filter(x => x.nom === 'Demande'); V.forEach(v => { v.dem = 0; }); D.forEach(x => { const v = V.find(y => y.id === x.video); if (v) v.dem++; });
    B.innerHTML = `<h1>Téléchargements</h1><p>Quand quelqu’un touche « Télécharger », la vidéo YouTube est préparée en vidéo et en audio, puis elle arrive toute seule sur son téléphone ou son ordinateur.</p><div id="esp"></div>
<section class="panneau" id="outil"><h2>L’outil qui prépare les vidéos</h2><p id="ot"></p><div class="rang"><a class="btn plein" href="URHCFocus-videos.bat" download>${icone('hors')} Installer sur ce PC Windows</a></div><ol><li>Ouvrez le fichier téléchargé. Si Windows pose une question, touchez « Informations complémentaires », puis « Exécuter quand même ».</li><li>Écrivez l’e-mail et le mot de passe de ce compte, une seule fois.</li><li>C’est tout. Il travaille en arrière-plan et se relance seul quand le PC s’allume.</li></ol><details><summary>Je n’ai qu’un téléphone Android</summary><p>Installez l’application Termux, ouvrez-la et collez cette ligne :</p><p><code id="tx">curl -L https://urhcfocus.vercel.app/outil-telephone.sh | bash</code></p><button data-cop>${icone('copier')} Copier la ligne</button></details><label class="coche-l"><input type="checkbox" id="rt" ${CFG.recupTout ? 'checked' : ''}> <span>Préparer aussi les vidéos qui ne parlent pas de l’URHC</span></label></section>
<section class="panneau"><h2>Envoyer plusieurs vidéos d’un coup</h2><p>Choisissez les vidéos dans votre galerie ou vos fichiers. Le site lit le nom de chaque fichier et le place tout seul sur la bonne vidéo.</p><p class="doux">Sur la chaîne YouTube de l’Église, le propriétaire récupère ses vidéos dans YouTube Studio : Contenus, les trois points de la vidéo, Télécharger.</p><div class="rang"><label class="btn plein">${icone('boite')} Choisir les vidéos<input type="file" id="fic" multiple accept="video/*,audio/*" hidden></label></div><div id="imp"></div></section>
<h2>Ou une par une</h2><div class="puces"><button data-f="dem" aria-pressed="true">Les plus demandées</button><button data-f="ok" aria-pressed="false">Déjà en ligne</button><button data-f="" aria-pressed="false">Toutes</button></div><input type="search" id="fq" placeholder="Chercher une vidéo"><p id="fn" class="doux"></p><div class="lis" id="fl"></div>`;
    let f = 'dem';
    const O = (await getDoc(doc(db, 'settings', 'outil'))).data(), min = O ? Math.round((Date.now() - O.t) / 6e4) : 0;
    $('#ot').innerHTML = !O ? 'Pas encore installé.' : min > 15 ? `<b>Arrêté.</b> Dernière activité : ${new Date(O.t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}. Allumez l’appareil où il est installé.` : `<b class="marche">En marche.</b> ${{ travail: `Il prépare « ${esc(O.titre)} »${O.reste > 1 ? `, encore ${O.reste} ensuite` : ''}.`, pause: 'YouTube demande d’attendre un peu, il reprend seul.', plein: 'L’espace en ligne est plein.' }[O.etat] || 'Rien à préparer pour l’instant.'}`;
    $('#rt').onchange = essai(e => regler({ recupTout: e.target.checked }));
    const tracer = () => {
      const q = $('#fq').value.trim();
      let L = V.filter(v => visible(v) && (q ? correspond(v, q) : v.u));
      if (f === 'dem') L = [...new Set([...(q ? [] : V.filter(v => v.dem && !v.hidden)), ...L])].filter(v => !aFichier(v)).sort((a, b) => (b.dem || 0) - (a.dem || 0) || b.n - a.n);
      if (f === 'ok') L = L.filter(aFichier);
      $('#fn').textContent = L.length + ' vidéos';
      $('#fl').innerHTML = L.slice(0, 40).map(v => ligne(v, `${v.dem && !v.u && !aFichier(v) && !CFG.recupTout && !CFG.recupIds?.includes(v.id) ? '<button class="plein" data-perm>Préparer</button>' : ''}<button data-aj>${aFichier(v) ? 'Modifier' : 'Mettre le fichier'}</button>`, `${v.dem ? `, <b>${v.dem} demande${v.dem > 1 ? 's' : ''}</b>` : ''}${aFichier(v) ? `. Prêt : ${[v.url && 'vidéo', v.leger && 'vidéo légère', v.audio && 'audio'].filter(Boolean).join(', ')}` : ''}`)).join('');
    };
    const espace = () => { const H = V.filter(aFichier), o = H.reduce((a, v) => a + (+v.poids || 0), 0), m = (+CFG.espaceMax || 15) * 1e9; $('#esp').innerHTML = `<p><b>${H.length} vidéos prêtes</b>, ${poids(o) || '0 Mo'} utilisés sur ${poids(m)}.</p>`; };
    espace(); tracer(); $('#fq').oninput = tracer;
    $('#fic').onchange = e => { const F = [...e.target.files]; e.target.value = ''; importer(F, () => { espace(); tracer(); }); };
    B.onclick = e => {
      if (e.target.closest('[data-cop]')) return navigator.clipboard.writeText($('#tx').textContent).then(() => dire('Ligne copiée.'));
      if (e.target.matches('[data-perm]')) { const i = e.target.closest('.li').dataset.id; return essai(async () => { await regler({ recupIds: [...(CFG.recupIds || []), i] }, 'La vidéo sera préparée.'); tracer(); })(); }
      const b = e.target.closest('[data-f]');
      if (b) { f = b.dataset.f; $$('[data-f]', B).forEach(x => x.setAttribute('aria-pressed', x === b)); return tracer(); }
      if (e.target.matches('[data-aj]')) attacher(V.find(v => v.id === e.target.closest('.li').dataset.id), tracer);
    };
  },

  async tv() {
    await charger();
    let S = CFG.tvIds?.length ? [...CFG.tvIds] : autoTV(V.filter(visible), CFG.tvN).map(v => v.id);
    B.innerHTML = `<h1>Télévision et direct</h1><p class="etat-tv">${CFG.tvPause ? 'La TV est en pause.' : 'La TV est en marche.'} ${CFG.liveUrl ? 'Direct en cours : <b>' + esc(CFG.liveTitle || CFG.liveUrl) + '</b>.' : 'Pas de direct.'}</p>
<div class="rang">${CFG.liveUrl ? '<button class="plein" id="stop">Arrêter le direct</button>' : ''}<button id="pz">${CFG.tvPause ? 'Reprendre la TV' : 'Mettre la TV en pause'}</button></div>
<h2>Lancer un direct</h2><form id="lv" class="form"><label>Ce qui se passe<input name="liveTitle" maxlength="150" required></label><label>Lien du direct (YouTube, Facebook, TikTok)<input name="liveUrl" type="url" required></label><button class="plein">${icone('direct')} Lancer le direct</button></form>
<h2>Le programme</h2><p>Il passe dans cet ordre, en boucle, au même moment pour tout le monde.</p><div class="rang"><label class="nbr">Nombre <input id="tn" type="number" min="1" max="200" value="${+CFG.tvN || 20}"></label><button id="auto">Choix automatique</button><button id="mel">Mélanger</button><button id="vide">Tout retirer</button><button class="plein" id="sauve">Enregistrer le programme</button></div><p id="tc" class="doux"></p><div class="lis haut" id="tp"></div>
<h2>Ajouter une vidéo</h2><input type="search" id="tq" placeholder="Titre, pasteur, paroisse"><div class="lis haut" id="tl"></div>
<h2>Entre deux vidéos</h2><form id="il" class="form"><label>Texte affiché<input name="ilT" value="${esc(CFG.ilT || '')}" placeholder="Vous êtes sur URHCFocus. Restez avec nous."></label><label>Durée, de 10 à 15 secondes<input name="ilS" type="number" min="10" max="15" value="${esc(CFG.ilS || 12)}"></label><label>Son<select name="ilA">${['son1.mp4', 'son2.mp4', 'son3.mp3', 'son4.mp3'].map(s => `<option ${s === (CFG.ilA || 'son2.mp4') ? 'selected' : ''}>${s}</option>`).join('')}</select></label><button>Enregistrer</button></form>`;
    const tracer = () => {
      $('#tc').textContent = `${S.length} vidéos, ${duree(S.reduce((a, i) => a + (V.find(v => v.id === i)?.s || 0), 0))} de programme`;
      $('#tp').innerHTML = S.map((i, n) => { const v = V.find(x => x.id === i) || { id: i, t: i }; return ligne(v, `<input type="number" min="1" value="${n + 1}" aria-label="Position"><button class="rond" data-m="-1" aria-label="Monter">${icone('haut')}</button><button class="rond" data-m="1" aria-label="Descendre">${icone('bas')}</button><button class="rond" data-m="0" aria-label="Retirer">${icone('corbeille')}</button>`); }).join('');
      const q = $('#tq').value.trim();
      $('#tl').innerHTML = V.filter(v => visible(v) && /^[\w-]{11}$/.test(v.id) && v.s > 30 && !S.includes(v.id) && (q ? correspond(v, q) : v.u)).slice(0, 30).map(v => ligne(v, '<button data-add>Ajouter</button>')).join('');
    };
    const placer = (id, n) => { S = S.filter(x => x !== id); S.splice(Math.max(0, n), 0, id); tracer(); };
    tracer(); $('#tq').oninput = tracer;
    $('#tl').onclick = e => { if (e.target.matches('[data-add]')) placer(e.target.closest('.li').dataset.id, S.length); };
    $('#tp').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; const id = b.closest('.li').dataset.id; if (b.dataset.m === '0') { S = S.filter(x => x !== id); tracer(); } else placer(id, S.indexOf(id) + +b.dataset.m); };
    $('#tp').onchange = e => placer(e.target.closest('.li').dataset.id, e.target.value - 1);
    $('#auto').onclick = () => { S = autoTV(V.filter(visible), $('#tn').value).map(v => v.id); tracer(); }; $('#mel').onclick = () => { S = melanger(S); tracer(); }; $('#vide').onclick = () => { S = []; tracer(); };
    $('#sauve').onclick = essai(() => regler({ tvIds: S, tvN: +$('#tn').value || 20 }, 'Programme enregistré. Les écrans allumés se mettent à jour.'));
    $('#lv').onsubmit = essai(async e => { e.preventDefault(); await regler({ ...Object.fromEntries(new FormData(e.target)), tvPause: false, direct: '' }, 'Direct lancé.'); VUE.tv(); });
    $('#il').onsubmit = essai(async e => { e.preventDefault(); await regler(Object.fromEntries(new FormData(e.target))); });
    $('#pz').onclick = essai(async () => { await regler({ tvPause: !CFG.tvPause }); VUE.tv(); });
    if ($('#stop')) $('#stop').onclick = essai(async () => { await regler({ liveUrl: '', liveTitle: '', direct: '' }, 'Direct arrêté.'); VUE.tv(); });
  },

  async videos() {
    await charger();
    B.innerHTML = `<h1>Vidéos</h1><details><summary>Ajouter une vidéo</summary><form id="vf" class="form"><label>Lien YouTube<input name="lien" placeholder="Laissez vide si vous envoyez un fichier"></label><label>Ou fichier de l’Église (100 Mo au maximum)<input type="file" id="vx" accept="video/*,audio/*"></label><label>Titre<input name="t" required maxlength="200"></label>${champs({})}<progress max="1" value="0" hidden></progress><p class="doux" id="vm"></p><button class="plein">Publier la vidéo</button></form></details>
<div class="puces"><button data-h="" aria-pressed="true">En ligne</button><button data-h="1" aria-pressed="false">Masquées</button></div><input type="search" id="vq" placeholder="Chercher un titre, une paroisse, une chaîne"><p class="doux" id="vn"></p><div class="lis" id="vl"></div>${listes()}`;
    let h = '', n = 30;
    const tracer = () => { const q = $('#vq').value.trim(), L = V.filter(v => (h ? v.hidden : visible(v)) && (!q || correspond(v, q))); $('#vn').textContent = L.length + ' vidéos'; $('#vl').innerHTML = L.slice(0, n).map(v => ligne(v, `<button data-mod>${icone('modifier')} Modifier</button><button data-mas>${v.hidden ? 'Remettre' : 'Masquer'}</button>`)).join('') + (L.length > n ? '<button data-pl>Afficher plus</button>' : ''); };
    tracer(); $('#vq').oninput = () => { n = 30; tracer(); };
    B.onclick = essai(async e => {
      const b = e.target.closest('[data-h]'); if (b) { h = b.dataset.h; n = 30; $$('[data-h]', B).forEach(x => x.setAttribute('aria-pressed', x === b)); return tracer(); }
      if (e.target.matches('[data-pl]')) { n += 40; return tracer(); }
      const v = V.find(x => x.id === e.target.closest('.li')?.dataset.id); if (!v) return;
      if (e.target.matches('[data-mas]')) { await setDoc(doc(db, 'videos', v.id), { hidden: !v.hidden }, { merge: true }); v.hidden = !v.hidden; dire(v.hidden ? 'Masquée.' : 'De nouveau en ligne.'); tracer(); }
      if (e.target.closest('[data-mod]')) {
        const d = feuille(`<h2>Modifier</h2><form class="form"><label>Titre<input name="t" value="${esc(v.t)}" required></label>${champs(v)}<button class="plein">Enregistrer</button></form>`, { large: true });
        $('form', d).onsubmit = essai(async x => { x.preventDefault(); const o = Object.fromEntries(new FormData(x.target)); await setDoc(doc(db, 'videos', v.id), o, { merge: true }); Object.assign(v, o); d.close(); dire('Enregistré.'); tracer(); });
      }
    });
    $('#vf').onsubmit = essai(async e => {
      e.preventDefault(); const f = e.target, { lien, ...d } = Object.fromEntries(new FormData(f)), x = $('#vx').files[0]; let id = yt(lien);
      if (!x && !id) return dire('Ajoutez un lien YouTube valide ou un fichier.');
      for (const k in d) if (d[k] === '') delete d[k];
      const b = $('button', f); b.disabled = true;
      try {
        if (x) Object.assign(d, await envoyer(x, $('progress', f), $('#vm')));
        id ||= 'c' + Date.now();
        const a = V.find(v => v.id === id);
        await setDoc(doc(db, 'videos', id), { c: 'URHC', u: 1, ...(a ? {} : { d: aujourdhui() }), ...d, hidden: false }, { merge: true });
        dire('Vidéo publiée.'); await charger(true); VUE.videos();
      } finally { b.disabled = false; $('#vm').textContent = ''; }
    });
  },

  async accueil() {
    await charger();
    B.innerHTML = `<h1>Accueil et Médias</h1><p>Les « Vidéos à l’affiche » de l’accueil, et celles qui passent en premier dans Médias. Sans choix de votre part, elles sont tirées au hasard à chaque visite.</p><div class="puces"><button data-o="home" aria-pressed="true">Page d’accueil</button><button data-o="med" aria-pressed="false">Page Médias</button></div><div class="rang"><label class="nbr">Nombre <input id="hn" type="number" min="1" max="100"></label><button id="h">Tirer au hasard</button><button id="z">Tout retirer</button><button class="plein" id="s">Enregistrer</button></div><p class="doux" id="n"></p><div class="lis haut" id="l"></div><h2>Ajouter une vidéo</h2><input type="search" id="q" placeholder="Chercher une vidéo à ajouter"><div class="lis haut" id="a"></div>`;
    let o = 'home', H = [];
    const tracer = () => { $('#n').textContent = H.length ? H.length + ' vidéos choisies' : 'Aucun choix : tirage au hasard'; $('#l').innerHTML = H.map(i => ligne(V.find(v => v.id === i) || { id: i, t: i }, `<button class="rond" data-m="-1" aria-label="Monter">${icone('haut')}</button><button class="rond" data-m="1" aria-label="Descendre">${icone('bas')}</button><button class="rond" data-m="0" aria-label="Retirer">${icone('corbeille')}</button>`)).join(''); const q = $('#q').value.trim(); $('#a').innerHTML = V.filter(v => visible(v) && !H.includes(v.id) && (q ? correspond(v, q) : v.u)).slice(0, 30).map(v => ligne(v, '<button data-add>Ajouter</button>')).join(''); };
    const prendre = () => { H = [...(CFG[o + 'Ids'] || [])]; $('#hn').value = CFG[o + 'N'] || 10; tracer(); };
    prendre(); $('#q').oninput = tracer;
    B.onclick = e => {
      const b = e.target.closest('[data-o]'), i = e.target.closest('.li')?.dataset.id, m = e.target.closest('[data-m]')?.dataset.m;
      if (b) { o = b.dataset.o; $$('[data-o]', B).forEach(x => x.setAttribute('aria-pressed', x === b)); return prendre(); }
      if (m !== undefined) { const k = H.indexOf(i); H.splice(k, 1); if (m !== '0') H.splice(Math.max(0, k + +m), 0, i); tracer(); }
      if (e.target.matches('[data-add]')) { H.push(i); tracer(); }
    };
    $('#h').onclick = () => { H = melanger(V.filter(v => visible(v) && v.u)).slice(0, +$('#hn').value || 10).map(v => v.id); tracer(); }; $('#z').onclick = () => { H = []; tracer(); };
    $('#s').onclick = essai(() => regler({ [o + 'Ids']: H, [o + 'N']: +$('#hn').value || 10 }));
  },

  async actus() {
    const L = (await liste('actus')).sort((a, b) => b.date - a.date);
    B.innerHTML = `<h1>Actualités</h1><form id="af" class="form"><label>Titre<input name="titre" required maxlength="150"></label><label>Date ou heure de l’événement (facultatif)<input name="quand" maxlength="80"></label><label>Texte<textarea name="texte" rows="5" required></textarea></label><label>Image (facultatif)<input type="file" accept="image/*" id="ai"></label><label>Lien (facultatif)<input name="lien" type="url"></label><button class="plein">Publier</button></form><h2>Déjà publiées</h2><div class="lis">${L.map(x => `<div class="li sans-i" data-x="${x._}"><span><b>${esc(x.titre)}</b><small>${esc(x.quand || quand(x.date))}</small></span><div class="li-a"><button class="rond" data-sup aria-label="Supprimer">${icone('corbeille')}</button></div></div>`).join('') || '<p class="rien">Aucune actualité.</p>'}</div>`;
    $('#af').onsubmit = essai(async e => { e.preventDefault(); const b = $('button', e.target); b.disabled = true; try { const d = Object.fromEntries(new FormData(e.target)), i = $('#ai').files[0]; if (i) d.image = (await televerser(i)).url; await addDoc(collection(db, 'actus'), { ...d, date: Date.now() }); dire('Publié.'); VUE.actus(); } finally { b.disabled = false; } });
    B.onclick = essai(async e => { if (!e.target.closest('[data-sup]')) return; const x = e.target.closest('.li'); if (await confirmer('Supprimer cette actualité ?', $('b', x).textContent, 'Supprimer')) { await deleteDoc(doc(db, 'actus', x.dataset.x)); VUE.actus(); } });
  },

  async messages() {
    const [T, M, Z, P] = await Promise.all(['temoignages', 'membres', 'messages', 'propositions'].map(c => liste(c))), N = Z.filter(x => !estSoutien(x) && x.nom !== 'Demande');
    const bl = (c, x, t, p, a) => `<div class="li sans-i" data-c="${c}" data-x="${x._}"><span><b>${t}</b><small>${quand(x.date)}${x.email ? ', ' + esc(x.email) : ''}${x.tel ? ', ' + esc(x.tel) : ''}</small><p>${p}</p></span><div class="li-a">${a}<button class="rond" data-sup aria-label="Supprimer">${icone('corbeille')}</button></div></div>`;
    const s = (t, L) => `<h2>${t}</h2><div class="lis">${L.join('') || '<p class="rien">Rien à traiter.</p>'}</div>`, tri = L => L.sort((a, b) => b.date - a.date);
    B.innerHTML = '<h1>Boîte de réception</h1>' + s('Contenus proposés', tri(P).map(x => { const pub = !x.kind || /^(Actu|Témoignage)/.test(x.kind); return bl('propositions', x, esc(x.t || x.titre), `${esc(x.kind || 'Vidéo ou audio')}. ${esc([x.cat, x.g, x.p, x.o, x.quand, x.texte].filter(Boolean).join(', '))}${/^https:/.test(x.url || '') ? ` <a href="${esc(x.url)}" target="_blank" rel="noopener">Voir le fichier</a>` : ''}`, pub ? '<button class="plein" data-pub>Publier</button>' : ''); }))
      + s('Messages et signalements', tri(N).map(x => bl('messages', x, esc(x.nom), esc(x.message) + (x.video ? `<br><small>${esc(titre(x.video))}</small>` : ''), x.video && x.nom === 'Signalement' ? '<button data-cache>Masquer la vidéo</button>' : '')))
      + s('Témoignages', tri(T).map(x => bl('temoignages', x, esc(x.nom), esc(x.texte), x.approved ? '<small>En ligne</small>' : '<button class="plein" data-app>Publier</button>')))
      + s('Fondation', tri(M).map(x => bl('membres', x, esc(x.nom), esc(x.message), '')));
    B.onclick = essai(async e => {
      const l = e.target.closest('[data-x]'); if (!l) return; const { c, x } = l.dataset, r = doc(db, c, x);
      if (e.target.closest('[data-sup]')) { if (!await confirmer('Supprimer définitivement ?', $('b', l).textContent, 'Supprimer')) return; await deleteDoc(r); }
      else if (e.target.matches('[data-app]')) await updateDoc(r, { approved: true });
      else if (e.target.matches('[data-cache]')) { await setDoc(doc(db, 'videos', N.find(y => y._ === x).video), { hidden: true }, { merge: true }); return dire('Vidéo masquée.'); }
      else if (e.target.matches('[data-pub]')) {
        e.target.disabled = true; const y = P.find(z => z._ === x);
        if (y.kind === 'Témoignage') await addDoc(collection(db, 'temoignages'), { nom: y.titre, texte: y.texte, approved: true, date: Date.now() });
        else if (y.kind) await addDoc(collection(db, 'actus'), { titre: y.titre, texte: y.texte, quand: y.quand || '', lien: '', date: Date.now() });
        else { dire('Préparation des versions…'); await setDoc(doc(db, 'videos', 'c' + x), { t: y.t, cat: y.cat || 'Autres', g: y.g || '', p: y.p || '', o: y.o || '', url: y.url, s: y.s || 0, c: 'URHC', u: 1, d: aujourdhui(), ...await versions(y.url) }); }
        await deleteDoc(r); dire('Publié.');
      } else return;
      VUE.messages();
    });
  },

  async textes() {
    const K = { accroche: 'Phrase d’accueil', horaires: 'Rendez-vous, un par ligne', histoire: 'Histoire', nom1: 'Nom du fondateur', nom2: 'Nom du successeur', resp: 'Responsables, un par ligne : Nom | Fonction', fondation: 'Présentation de la Fondation', apropos: 'Page La plateforme', contact: 'Coordonnées', soutien: 'Phrase de la page Soutenir' }, P = { logo: 'Logo de l’Église', f1: 'Photo du fondateur', s1: 'Photo du successeur', comite: 'Photo du comité' };
    B.innerHTML = `<h1>Textes et photos</h1><p>Un champ vide garde le texte d’origine.</p><form class="form" id="tf">${Object.entries(K).map(([k, l]) => `<label>${l}<textarea name="${k}" rows="${['nom1', 'nom2', 'accroche'].includes(k) ? 2 : 5}">${esc(CFG[k] || '')}</textarea></label>`).join('')}${Object.entries(P).map(([k, l]) => `<label>${l}<input type="file" accept="image/*" data-p="${k}"></label>`).join('')}<button class="plein">Enregistrer</button></form>`;
    $('#tf').onsubmit = essai(async e => { e.preventDefault(); const b = $('.plein', e.target); b.disabled = true; try { const d = Object.fromEntries(new FormData(e.target)); for (const i of $$('[data-p]', e.target)) if (i.files[0]) d[i.dataset.p] = (await televerser(i.files[0])).url; await regler(d); } finally { b.disabled = false; } });
  },

  async chaines() {
    await charger();
    B.innerHTML = '<h1>Retirer ce qui n’est pas à nous</h1><p>Masquez une chaîne entière ici : ses vidéos disparaissent du site et de la TV. Vous pouvez la rétablir. Pour une seule vidéo, allez dans « Vidéos » et touchez « Masquer ».</p><input type="search" id="q" placeholder="Chercher une chaîne"><div class="lis" id="l"></div>';
    const C = Object.entries(V.reduce((a, v) => { const c = a[v.c] ??= { n: 0, u: 0 }; c.n++; c.u += v.u ? 1 : 0; return a; }, {})).sort((a, b) => b[1].n - a[1].n);
    const tracer = () => { const q = norm($('#q').value), H = CFG.hiddenCh || []; $('#l').innerHTML = C.filter(([k]) => norm(k).includes(q)).slice(0, 80).map(([k, c]) => `<div class="li sans-i" data-c="${esc(k)}"><span><b>${esc(k)}</b><small>${c.n} vidéos, dont ${c.u} citant l’URHC${H.includes(k) ? ' (masquée)' : ''}</small></span><div class="li-a"><button>${H.includes(k) ? 'Rétablir' : 'Masquer'}</button></div></div>`).join(''); };
    tracer(); $('#q').oninput = tracer;
    $('#l').onclick = essai(async e => { if (e.target.tagName !== 'BUTTON') return; const c = e.target.closest('.li').dataset.c, H = CFG.hiddenCh || []; await regler({ hiddenCh: H.includes(c) ? H.filter(x => x !== c) : [...H, c] }); tracer(); });
  }
};

/* Importer un dossier : chaque fichier rejoint sa vidéo, puis part en ligne, l'un après l'autre. */
let enImport = false;
addEventListener('beforeunload', e => { if (enImport) e.preventDefault(); });
async function importer(F, apres) {
  const Z = $('#imp'), SON = /\.(mp3|m4a|aac|ogg|opus|wav)$/i, M = new Map(), inconnus = [], lourds = [];
  F = F.filter(f => /\.(mp4|m4v|mov|webm|mkv|mp3|m4a|aac|ogg|opus|wav)$/i.test(f.name));
  for (const f of F) {
    if (f.size > 1e8) { lourds.push(f.name); continue; }
    const v = retrouver(f.name, V);
    if (!v) { inconnus.push(f.name); continue; }
    const x = M.get(v.id) || M.set(v.id, { v }).get(v.id); x[SON.test(f.name) ? 'audio' : 'video'] = f;
  }
  const L = [...M.values()].filter(x => (x.video && !x.v.url) || (x.audio && !x.v.audio)), deja = M.size - L.length;
  const det = (t, N) => N.length ? `<details><summary>${t} (${N.length})</summary><p>${N.map(esc).join('<br>')}</p></details>` : '';
  Z.innerHTML = `<p><b>${L.length} vidéo${L.length > 1 ? 's' : ''} à mettre en ligne</b>${deja ? `, ${deja} déjà en ligne` : ''}.</p>${det('Plus de 100 Mo : trop lourdes pour l’espace gratuit, prenez une qualité plus basse', lourds)}${det('Pas trouvées dans le catalogue : ajoutez-les dans l’onglet Vidéos', inconnus)}${L.length ? '<progress max="1" value="0"></progress><p class="doux" id="im" aria-live="polite"></p><div class="rang"><button class="plein" data-go>Mettre en ligne</button><button data-stop hidden>Arrêter</button></div>' : ''}`;
  if (!L.length) return;
  const go = $('[data-go]', Z), stop = $('[data-stop]', Z), b = $('progress', Z), mot = $('#im'); let arret = false;
  stop.onclick = () => { arret = true; mot.textContent = 'Arrêt après la vidéo en cours…'; };
  go.onclick = async () => {
    go.hidden = true; stop.hidden = false; enImport = true;
    const veille = await navigator.wakeLock?.request('screen').catch(() => null), rates = []; let faits = 0;
    for (const [i, { v, video, audio }] of L.entries()) {
      if (arret) break;
      try {
        const o = { poids: +v.poids || 0 }, envoi = async f => { const r = await televerser(f, p => { b.value = (i + p) / L.length; if (!arret) mot.textContent = `${i + 1} sur ${L.length} : ${v.t.slice(0, 70)}, ${Math.round(p * 100)} % de ${poids(f.size)}`; }); o.poids += f.size; return r; };
        if (video && !v.url) { const r = await envoi(video); o.url = r.url; if (r.s && !v.s) o.s = r.s; }
        if (audio && !v.audio) o.audio = (await envoi(audio)).url;
        if (o.url && !o.audio && !v.audio) Object.assign(o, await versions(o.url));
        await attribuer(v, o); faits++;
      } catch (e) { rates.push(`${v.t} : ${e.message}`); }
    }
    enImport = false; veille?.release?.(); stop.hidden = true; b.value = 1;
    mot.innerHTML = `<b>${faits} vidéo${faits > 1 ? 's' : ''} en ligne.</b>${rates.length ? ' Pour les autres, choisissez-les de nouveau : l’envoi reprend où il s’est arrêté.' : ''}`;
    if (rates.length) Z.insertAdjacentHTML('beforeend', det('Pas envoyées', rates));
    apres();
  };
}
/* On écrit aussi la fiche, pour qu'une vidéo d'une autre chaîne s'affiche bien. */
async function attribuer(v, o) {
  const f = Object.fromEntries(['t', 'c', 'd', 's', 'cat', 'g', 'p', 'o', 'u'].filter(k => v[k] !== undefined).map(k => [k, v[k]]));
  await setDoc(doc(db, 'videos', v.id), { ...f, ...o }, { merge: true }); Object.assign(v, o);
  if (v.dem) { for (const x of await liste('messages', where('video', '==', v.id))) if (x.nom === 'Demande') await deleteDoc(doc(db, 'messages', x._)); v.dem = 0; }
}

const TYPES = ['Adoration', 'Animation', 'Autres', 'Chants', 'Convention', 'Louange', 'Prédication', 'Témoignage'];
const champs = v => `<label>Type<input name="cat" list="dcat" value="${esc(v.cat)}"></label><label>Groupe<input name="g" list="dg" value="${esc(v.g)}"></label><label>Paroisse<input name="p" list="dp" value="${esc(v.p)}"></label><label>Prédicateur<input name="o" list="do" value="${esc(v.o)}"></label>`;
const listes = () => ['cat', 'g', 'p', 'o'].map(k => `<datalist id="d${k}">${[...new Set([...(k === 'cat' ? TYPES : []), ...V.filter(v => v.u).map(v => v[k])].filter(Boolean))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>`).join('');

async function envoyer(x, barre, mot) {
  if (x.size > 1e8) throw Error('fichier trop lourd, 100 Mo au maximum.');
  barre.hidden = false;
  try {
    const r = await televerser(x, p => { barre.value = p; mot.textContent = `Envoi : ${Math.round(p * 100)} % de ${poids(x.size)}`; });
    mot.textContent = 'Préparation de la version légère et de l’audio…';
    const d = { url: r.url, poids: x.size, ...await versions(r.url) };
    if (r.s) d.s = r.s;
    return d;
  } finally { barre.hidden = true; }
}

/* Rattacher l'enregistrement de l'Église à une vidéo déjà listée. */
function attacher(v, apres) {
  const d = feuille(`<h2>${esc(v.t)}</h2><form class="form"><label>Vidéo ou audio de l’Église (100 Mo au maximum)<input type="file" name="f" accept="video/*,audio/*"></label><label>Ou l’adresse d’un fichier déjà en ligne (MP4 ou MP3)<input name="u" type="url" placeholder="https://" value="${esc(v.url || '')}"></label><label>Adresse d’un fichier audio séparé (facultatif)<input name="a" type="url" placeholder="https://" value="${esc(v.audio || '')}"></label><p class="doux">N’ajoutez que les enregistrements de l’Église, ou ceux dont l’auteur est d’accord.</p><progress max="1" value="0" hidden></progress><p id="am" class="doux" aria-live="polite"></p><div class="rang"><button class="plein">Enregistrer</button>${aFichier(v) ? '<button type="button" data-ret>Retirer le fichier</button>' : ''}</div></form>`, { large: true });
  const f = $('form', d), fin = o => { Object.assign(v, o); d.close(); dire('Enregistré.'); apres(); };
  f.onsubmit = essai(async e => {
    e.preventDefault(); const x = f.f.files[0], b = $('.plein', f); let o;
    b.disabled = true;
    try {
      if (x) o = await envoyer(x, $('progress', f), $('#am', d));
      else {
        const u = f.u.value.trim(); if (!u && !f.a.value.trim()) return dire('Choisissez un fichier ou collez une adresse.');
        if (/youtu/.test(u)) return dire('Il faut le fichier lui-même. Un lien YouTube ne suffit pas.');
        $('#am', d).textContent = 'Vérification…'; o = { url: u, leger: '', audio: '', ...await versions(u) };
      }
      if (f.a.value.trim() && !(x && o.audio)) o.audio = f.a.value.trim();
      if (x && !o.leger) o.leger = ''; if (x && !o.audio) o.audio = '';
      if (v.s) delete o.s;
      await attribuer(v, o); fin(o);
    } finally { b.disabled = false; $('#am', d) && ($('#am', d).textContent = ''); }
  });
  if ($('[data-ret]', d)) $('[data-ret]', d).onclick = essai(async () => { const o = { url: '', leger: '', audio: '', poids: 0 }; await setDoc(doc(db, 'videos', v.id), o, { merge: true }); fin(o); });
}

async function ouvrir() {
  const k = VUE[location.hash.slice(1)] ? location.hash.slice(1) : 'tableau';
  $$('#menu-a a').forEach(a => { const i = a.hash === '#' + k; a.classList.toggle('ici', i); if (i) a.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  const n = document.createElement('div'); n.id = 'vue'; n.innerHTML = '<p class="doux">Chargement…</p>'; B.replaceWith(n); B = n;
  scrollTo(0, 0);
  await essai(async () => { await reglages(true); await VUE[k](); })();
}

$('#menu-a').innerHTML = Object.entries(ONGLETS).map(([k, [i, n]]) => `<a href="#${k}">${icone(i)}${n}</a>`).join('');
B = $('#vue');
let api, entree = false;
addEventListener('error', e => { if (e.target.closest?.('.li')) e.target.style.visibility = 'hidden'; }, true);
const voir = () => {
  const ok = !!MOI && ADMINS.includes(MOI.uid);
  $('#entree').hidden = ok; $('#espace').hidden = !ok; $('#sortir').hidden = !MOI;
  if (MOI && !ok) $('#err').textContent = 'Ce compte n’est pas administrateur.';
  if (ok && !entree) { entree = true; ouvrir(); }
};
suivre(voir);
compte().then(a => { api = a; voir(); }).catch(() => $('#err').textContent = 'Connexion impossible. Vérifiez le réseau.');
addEventListener('hashchange', () => entree && ouvrir());
$('#login').onsubmit = async e => { e.preventDefault(); $('#err').textContent = ''; try { await api.entrer(e.target.em.value.trim(), e.target.pw.value); } catch { $('#err').textContent = 'E-mail ou mot de passe incorrect.'; } };
$('#sortir').onclick = () => { entree = false; api.sortir(); };
