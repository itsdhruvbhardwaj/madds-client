import {test} from 'node:test';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';

test('client serves its assets and proxies only client endpoints',async t=>{
 const backend=createServer((req,res)=>{
  res.writeHead(200,{'Content-Type':'application/json'});
  res.end(JSON.stringify({path:req.url,cookie:req.headers.cookie}));
 });
 backend.listen(0,'127.0.0.1');
 await once(backend,'listening');
 t.after(()=>backend.close());
 const probe=createServer();
 probe.listen(0,'127.0.0.1');
 await once(probe,'listening');
 const port=probe.address().port;
 await new Promise(resolve=>probe.close(resolve));
 const child=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,PORT:String(port),BACKEND_URL:'http://127.0.0.1:'+backend.address().port}});
 t.after(()=>child.kill());
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Startup failed')})]);
 const get=(path,options)=>fetch('http://127.0.0.1:'+port+path,options);
 for(const path of ['/','/admin','/client','/admin.js','/app.js','/startup.js','/style.css','/brand.png','/icon-192.png','/icon-512.png','/api/firebase-config'])assert.equal((await get(path)).status,200);
 const manifest=await (await get('/manifest.webmanifest')).json();
 assert.equal(manifest.name,'Madds Client');
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.scope,'/');
 assert.equal(manifest.start_url,'/?launch=1');
 const worker=await (await get('/service-worker.js')).text();
 assert.doesNotMatch(worker,/__SHELL_VERSION__/);
 assert.match(worker,/madds-client-shell-/);
 const options={method:'POST',headers:{cookie:'admin=private'},body:'{}'};
 assert.deepEqual(await (await get('/api/client-report',options)).json(),{path:'/api/client-report'});
 assert.deepEqual(await (await get('/api/client-management',options)).json(),{path:'/api/client-management'});
 for(const path of ['/api/state','/api/client-admin','/server.mjs','/.env'])assert.equal((await get(path,options)).status,404);
});
