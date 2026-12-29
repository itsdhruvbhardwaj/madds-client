import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';

// Publish only the portal assets. Never copy server configuration or credentials.
const files=[
 "admin.js",
 "app.js",
 "brand.png",
 "icon-192.png",
 "icon-512.png",
 "index.html",
 "manifest.webmanifest",
 "performance.js",
 "portal-auth.js",
 "service-worker.js",
 "startup.js",
 "style.css"
];
const release=createHash('sha256');
const output=new URL('./dist/',import.meta.url);
mkdirSync(output,{recursive:true});
for(const file of files){
 const bytes=readFileSync(new URL('./public/'+file,import.meta.url));
 release.update(file).update(bytes);
 if(file!=='service-worker.js')writeFileSync(new URL(file,output),bytes);
}
const worker=readFileSync(new URL('./public/service-worker.js',import.meta.url),'utf8');
if(!worker.includes('__SHELL_VERSION__'))throw Error('Missing worker version placeholder');
writeFileSync(new URL('service-worker.js',output),worker.replace('__SHELL_VERSION__',release.digest('hex').slice(0,16)));
