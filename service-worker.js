const CACHE='atif-namaz-shell-v7-approved-front-page';
const ASSETS=['./','./index.html','./style.css','./app.js','./firebase-init.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys().then(keys=>Promise.all(
      // Remove only previous Atif Namaz shell caches; preserve other apps' caches.
      keys.filter(key=>key.startsWith('atif-namaz-shell-')&&key!==CACHE).map(key=>caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;

  const url=new URL(request.url);

  // Firebase/Auth/Firestore and all third-party requests must never enter
  // the offline shell cache. Let the browser handle them directly.
  if(url.origin!==self.location.origin) return;

  // Always check the network first for the app code and Firebase bootstrap.
  // This prevents a stale cached login handler from surviving a GitHub Pages update.
  if(url.pathname.endsWith('/app.js')||url.pathname.endsWith('/firebase-init.js')){
    event.respondWith(
      fetch(request).then(response=>{
        if(response.ok&&response.type==='basic'){
          const copy=response.clone();
          caches.open(CACHE).then(cache=>cache.put(request,copy));
        }
        return response;
      }).catch(()=>caches.match(request))
    );
    return;
  }

  // Only cache the app shell and same-origin static files.
  if(request.mode==='navigate'){
    event.respondWith(
      fetch(request).then(response=>response).catch(()=>caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached=>{
      if(cached) return cached;
      return fetch(request).then(response=>{
        if(response.ok && response.type==='basic'){
          const copy=response.clone();
          caches.open(CACHE).then(cache=>cache.put(request,copy));
        }
        return response;
      });
    })
  );
});
