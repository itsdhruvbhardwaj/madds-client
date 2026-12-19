import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hosted=process.env.RENDER==='true';
const upstream=new URL(process.env.BACKEND_URL||(hosted?'https://madds-client-api.onrender.com':process.env.SOCIALS_URL||'http://127.0.0.1:5201'));
if(upstream.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(upstream.hostname))throw Error('Use HTTPS for Client API');
const files=new Map(Object.entries({'/':'text/html','/admin.js':'text/javascript','/app.js':'text/javascript','/portal-auth.js':'text/javascript','/startup.js':'text/javascript','/performance.js':'text/javascript','/style.css':'text/css','/brand.png':'image/png','/icon-192.png':'image/png','/icon-512.png':'image/png','/manifest.webmanifest':'application/manifest+json'}).map(([path,type])=>[path,[type,readFileSync(new URL('./public'+(path==='/'?'/index.html':path),import.meta.url))]]));
const release=createHash('sha256');
for(const [path,[,data]] of files)release.update(path).update(data);
const worker=readFileSync(new URL('./public/service-worker.js',import.meta.url),'utf8');
release.update(worker);
files.set('/service-worker.js',['text/javascript',worker.replace('__SHELL_VERSION__',release.digest('hex').slice(0,16))]);
for(const route of ['/admin','/client'])files.set(route,files.get('/'));
createServer(async(req,res)=>{
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
 const path=req.url.split('?')[0];
 if(path==='/health'&&req.method==='GET'){
  res.writeHead(200,{'Content-Type':'application/json'});
  return res.end('{"ok":true}');
 }
 if(req.method==='GET'&&files.has(path)){
  const [type,data]=files.get(path);
  res.writeHead(200,{'Content-Type':type});
  return res.end(data);
 }
 if(!(req.method==='GET'&&path==='/api/firebase-config'||req.method==='POST'&&['/api/client-report','/api/client-management'].includes(path))){
  res.writeHead(404);return res.end();
 }
 try{
  let body='';
  if(req.method==='POST'){
   req.setEncoding('utf8');
   for await(const chunk of req){
    body+=chunk;
    if(body.length>16000){res.writeHead(413);return res.end()}
   }
  }
  const result=await fetch(new URL(path,upstream),{method:req.method,body:body||undefined,headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(90000)});
  const type=result.headers.get('content-type')||'';
  if(!type.startsWith('application/json')&&!type.startsWith('application/vnd.openxmlformats-'))throw Error();
  const data=Buffer.from(await result.arrayBuffer());
  res.setHeader('X-Madds-API',upstream.hostname);
  res.writeHead(result.status,{'Content-Type':type});
  res.end(data);
 }catch{
  res.writeHead(502,{'Content-Type':'application/json'});
  res.end(JSON.stringify({error:'Client reporting is unavailable. Please retry shortly.'}));
 }
}).listen(Number(process.env.PORT||5191),hosted?'0.0.0.0':process.env.HOST||'127.0.0.1',()=>console.log('Madds Client listening on port '+(process.env.PORT||5191)));
