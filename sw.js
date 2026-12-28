const C='focus-v5',F=['index','tv','eglise','medias','fondation','soutenir','contact','apropos','compte','actualites','bibliotheque'].map(n=>n+'.html').concat('logourhc.png','logourhcfocus.png','comite.png','manifest.webmanifest','videos.js?v=7');
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.allSettled(F.map(f=>c.add(f)))))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||!(u.origin===location.origin||/gstatic|googleapis\.com\/css|ytimg/.test(r.url)))return;
const net=()=>fetch(r).then(x=>{if(x.status===200||x.type==='opaque'){const y=x.clone();caches.open(C).then(c=>c.put(r,y))}return x});
e.respondWith(r.destination==='image'?caches.match(r).then(m=>m||net()):net().catch(()=>caches.match(r,{ignoreSearch:true})))});
