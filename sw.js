const CACHE = 'homeroom-workbench-v2.3';
const STATIC = [
  './','./index.html','./styles.css','./app.js','./v22-core.js','./v22-features.js',
  './v23-platform.js','./v23-import.js','./v23-bootstrap.js','./config.js',
  './manifest.webmanifest','./assets/icon.svg',
  './templates/学生导入模板.csv','./templates/成绩录入模板.csv'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(STATIC)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(fetch(event.request).then(response => {
    const copy=response.clone(); caches.open(CACHE).then(c=>c.put(event.request,copy)); return response;
  }).catch(()=>caches.match(event.request).then(r=>r||caches.match('./index.html'))));
});
