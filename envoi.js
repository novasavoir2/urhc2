/* Envoi d'un fichier vers l'espace Cloudinary de l'Église, avec ses versions légère et audio. */
const NUAGE = 'https://api.cloudinary.com/v1_1/jcd371fs/auto/upload';
const existe = async u => { try { const r = await fetch(u, { method: 'HEAD' }); return r.ok && +r.headers.get('content-length') > 0; } catch { return false; } };

export function televerser(fichier, suivi) {
  return new Promise((ok, non) => {
    const b = new FormData(), q = new XMLHttpRequest();
    b.append('file', fichier); b.append('upload_preset', 'urhc_upload');
    q.upload.onprogress = e => suivi?.(e.loaded / e.total);
    q.onerror = () => non(Error('Connexion coupée.'));
    q.onload = () => {
      try { const r = JSON.parse(q.responseText); if (!r.secure_url) throw Error(r.error?.message || 'Fichier refusé.'); ok({ url: r.secure_url, poids: r.bytes || 0, s: Math.round(r.duration || 0) }); } catch (e) { non(e); }
    };
    q.open('POST', NUAGE); q.send(b);
  });
}
/* Cloudinary fabrique seul une vidéo plus légère et l'audio. On ne garde que ce qui répond vraiment. */
export async function versions(url) {
  if (!/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(url) || /\.(mp3|m4a|aac|ogg|opus|wav)$/i.test(url)) return {};
  const leger = url.replace('/upload/', '/upload/c_limit,w_640,q_auto:low,vc_h264/').replace(/\.\w+$/, '.mp4'), audio = url.replace('/upload/', '/upload/br_64k/').replace(/\.\w+$/, '.mp3');
  const [l, a] = await Promise.all([existe(leger), existe(audio)]);
  return { ...(l && { leger }), ...(a && { audio }) };
}
