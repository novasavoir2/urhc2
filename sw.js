const C='focus-v1',F=['index','tv','eglise','medias','fondation','soutenir','contact','apropos','compte'].map(n=>n+'.html').concat('logourhc.png','developpeur.jpeg','son1.mp4','son2.mp4','son3.mp3','son4.mp3');
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.allSettled(F.map(f=>c.add(f)))))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||!(u.origin===location.origin||/gstatic|googleapis\.com\/css/.test(r.url)))return;
e.respondWith(fetch(r).then(x=>{if(x.status===200){const y=x.clone();caches.open(C).then(c=>c.put(r,y))}return x}).catch(()=>caches.match(r,{ignoreSearch:true})))});
