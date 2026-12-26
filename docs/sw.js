const C='arteries-4b98dda701',F=["./","assets/golos-text-cyrillic-wght-normal-CNrp4wrh.woff2","assets/golos-text-latin-wght-normal-khihrcgy.woff2","assets/index-CBUrKkAm.css","assets/index-KZODjObz.js","assets/pt-serif-cyrillic-400-italic--wFL9jmd.woff2","assets/pt-serif-latin-400-italic-D8YvHTee.woff2","assets/three-BmHhVM2E.js","favicon.svg","manifest.webmanifest"]
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('arteries-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return
if(r.mode==='navigate'){e.respondWith(fetch(r).then(s=>{const c=s.clone();if(s.ok)caches.open(C).then(k=>k.put('./',c));return s}).catch(()=>caches.match('./')));return}
e.respondWith(caches.match(r).then(m=>m||fetch(r).then(s=>{if(s.ok&&s.type==='basic'){const c=s.clone();caches.open(C).then(k=>k.put(r,c))}return s})))})
