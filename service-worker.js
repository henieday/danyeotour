'use strict';

const base = new URL(self.registration.scope);
const cachePrefix = 'danyeo-web:' + base.pathname + ':';
const cacheName = cachePrefix + '9';
const preload = [
  './index.html', './assets/styles.css?v=10', './assets/app.js?v=16',
  './assets/export.js?v=3', './assets/sync-merge.js?v=2', './assets/cloud.js?v=3',
  './assets/firebase-config.js', './assets/danyeo-logo-horizontal.png',
  './assets/danyeo-wordmark.png', './assets/danyeo-symbol.png', './assets/favicon.ico',
  './assets/danyeo-icon-512.png', './assets/danyeo-icon-180.png',
  './assets/splash-v6/body.png', './assets/splash-v6/rays.png', './assets/splash-v6/logo.png',
  ...Array.from({length:24},(_,index)=>'./assets/splash-v6/walk-'+String(index).padStart(2,'0')+'.webp')
];
const assetPaths=new Set(preload.map(path=>new URL(path,base).pathname));
const index=new URL('./index.html',base);

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(preload.map(path=>new Request(new URL(path,base),{cache:'reload'})));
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
    event.respondWith(url.pathname.endsWith('/firebase-config.js')
      ?networkFirst(request,url.href):staticResponse(request,url));
    return;
  }
  if(url.origin==='https://www.gstatic.com'&&/^\/firebasejs\/13\.4\.0\/[a-z0-9.-]+\.js$/i.test(url.pathname)){
    event.respondWith(staticResponse(request,url));
  }
});
