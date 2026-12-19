import {test} from 'node:test';
import assert from 'node:assert/strict';
import {waitForFirebase,watchAppUpdates} from '../public/startup.js';

test('startup retries Render loading pages and 502 responses until Google config is ready',async()=>{
 const replies=[
  new Response('<html>Starting…</html>',{headers:{'Content-Type':'text/html'}}),
  Response.json({error:'Starting'},{status:502}),
  Response.json({firebase:{projectId:'test'}})
 ];
 let notifications=0;
 const config=await waitForFirebase({fetcher:async()=>replies.shift(),notify:()=>notifications++,sleep:async()=>{}});
 assert.equal(config.firebase.projectId,'test');
 assert.equal(notifications,2);
});
test('configuration errors stop retrying and show their message',async()=>{
 await assert.rejects(waitForFirebase({fetcher:async()=>Response.json({firebase:null,error:'Not configured'}),sleep:async()=>{throw Error('unexpected retry')}}),/Not configured/);
});

test('installed app checks while active and reloads automatically when safe after a new worker activates',async()=>{
 const worker=new EventTarget(),document=new EventTarget(),window=new EventTarget();
 worker.controller={version:1};
 document.hidden=false;
 let updated=0,reloaded=0,safe=false;
 worker.register=async(url,options)=>{
  assert.equal(url,'/service-worker.js');
  assert.equal(options.updateViaCache,'none');
  return {update:async()=>{updated++}};
 };
 const intervals=new Map();
 await watchAppUpdates({worker,document,window,canReload:()=>safe,reload:()=>reloaded++,schedule:(fn,ms)=>intervals.set(ms,fn)});
 assert.equal(updated,1);
 await intervals.get(60000)();
 assert.equal(updated,2);
 document.hidden=true;
 await intervals.get(60000)();
 assert.equal(updated,2);
 worker.controller={version:2};
 worker.dispatchEvent(new Event('controllerchange'));
 assert.equal(reloaded,0);
 document.hidden=false;
 await intervals.get(2000)();
 assert.equal(reloaded,0);
 safe=true;
 intervals.get(2000)();
 assert.equal(reloaded,1);
 intervals.get(2000)();
 assert.equal(reloaded,1);
});
