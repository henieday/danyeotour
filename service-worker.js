'use strict';

const base = new URL(self.registration.scope);
const cachePrefix = 'danyeo-web:' + base.pathname + ':';
const cacheName = cachePrefix + '5160';
const preload = [
  './index.html', './assets/styles.css?v=5160', './assets/app.js?v=5160', './assets/places.js?v=13',
  './assets/export.js?v=9', './assets/sync-merge.js?v=5160', './assets/cloud.js?v=20',
  './assets/firebase-config.js', './assets/maps-config.js', './assets/danyeo-logo-horizontal.png',
  './assets/danyeo-wordmark.png', './assets/danyeo-symbol.png', './assets/favicon.ico',
  './assets/danyeo-icon-512.png', './assets/danyeo-icon-180.png',
  './assets/splash-v6/body.png', './assets/splash-v6/rays.png', './assets/splash-v6/logo.png',
  ...Array.from({length:24},(_,index)=>'./assets/splash-v6/walk-'+String(index).padStart(2,'0')+'.webp')
];
const assetPaths=new Set(preload.map(path=>new URL(path,base).pathname));
const index=new URL('./index.html',base);
const sdkOrigin='https://www.gstatic.com';
const sdkPath=/^\/firebasejs\/13\.4\.0\/[a-z0-9.-]+\.js$/i;
const sdkFiles=['firebase-app.js','firebase-auth.js','firebase-firestore.js'].map(name=>new URL('/firebasejs/13.4.0/'+name,sdkOrigin));
function isSDK(url){return url.origin===sdkOrigin&&sdkPath.test(url.pathname);}
async function prepareOfflineSDK(cache){
  // Copy existing cached SDK modules before the new worker removes previous app caches.
  for(const name of await caches.keys()){
    if(!name.startsWith(cachePrefix)||name===cacheName) continue;
    const old=await caches.open(name);
    for(const request of await old.keys()) if(isSDK(new URL(request.url))){
      const response=await old.match(request);if(response?.ok) await cache.put(request,response).catch(()=>{});
    }
  }
  await Promise.allSettled(sdkFiles.map(async url=>{
    if(await cache.match(url.href)) return;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
    try{const request=new Request(url.href,{mode:'cors',credentials:'omit',cache:'reload',signal:controller.signal});const response=await fetch(request);if(response.ok) await cache.put(url.href,response);}
    finally{clearTimeout(timer);}
  }));
}

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(preload.map(path=>new Request(new URL(path,base),{cache:'reload'})));
    await prepareOfflineSDK(cache).catch(()=>{});
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(name=>name.startsWith(cachePrefix)&&name!==cacheName).map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});
async function networkFirst(request, fallback) {
  const cache=await caches.open(cacheName);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),2500);
  try{
    const response=await fetch(request,{signal:controller.signal});
    if(response.ok) await cache.put(fallback,response.clone()).catch(()=>{});
    if(response.status>=500) return await cache.match(fallback)||response;
    return response;
  }catch(error){
    const cached=await cache.match(fallback);
    if(cached) return cached;
    throw error;
  }finally{clearTimeout(timer);}
}
async function staticResponse(request,url) {
  const cache=await caches.open(cacheName);
  const image=/\.(?:png|webp|ico)$/i.test(url.pathname);
  const cached=await cache.match(request,{ignoreSearch:image});
  if(cached) return cached;
  const response=await fetch(request);
  if(response.ok) await cache.put(request,response.clone()).catch(()=>{});
  return response;
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;
  const url=new URL(request.url);
  if(url.origin===base.origin){
    if(request.mode==='navigate'&&(url.pathname===base.pathname||url.pathname===index.pathname)){
      event.respondWith(networkFirst(request,index.href));
      return;
    }
    if(!assetPaths.has(url.pathname)||url.pathname===index.pathname) return;
    event.respondWith((url.pathname.endsWith('/firebase-config.js')||url.pathname.endsWith('/maps-config.js'))
      ?networkFirst(request,url.href):staticResponse(request,url));
    return;
  }
  if(isSDK(url)){
    event.respondWith(staticResponse(request,url));
  }
});
