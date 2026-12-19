const PREFIX='madds-client-shell-';
const CACHE=PREFIX+'__SHELL_VERSION__';
const SHELL=['/','/app.js','/admin.js','/portal-auth.js','/performance.js','/startup.js','/style.css','/brand.png','/icon-192.png','/icon-512.png','/manifest.webmanifest'];

self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(Promise.all([
  caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))),
  self.clients.claim()
 ]));
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 const key=['/admin','/client'].includes(url.pathname)?'/':url.pathname;
 // Only public assets are cached. Authentication, API responses and reports
 // always use the network. OAuth callback query parameters stay in the URL.
 if(!SHELL.includes(key))return;
 // Serve one version of the shell together, even when Render is starting.
 event.respondWith(caches.match(key,{cacheName:CACHE}).then(cached=>cached||fetch(request)));
});
