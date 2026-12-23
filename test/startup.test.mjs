import {test} from 'node:test';
import assert from 'node:assert/strict';
import {waitForFirebase,watchAppUpdates,readDashboard} from '../public/startup.js';

test('returning users can initialize before the API wakes and only public settings persist',async()=>{
 let value;
 const storage={getItem:()=>value,setItem:(_,data)=>{value=data}};
 const firebase={apiKey:'public',projectId:'demo',authDomain:'demo.firebaseapp.com',appId:'app'};
 await waitForFirebase({storage,fetcher:async()=>Response.json({firebase,other:'private'})});
 assert.ok(!value.includes('private'));
 const cached=await waitForFirebase({storage,fetcher:()=>new Promise(()=>{})});
 assert.deepEqual(cached.firebase,firebase);
 value=JSON.stringify({firebase,until:0});
 const result=await waitForFirebase({storage,fetcher:async()=>Response.json({firebase:{...firebase,appId:'new'}})});
 assert.equal(result.firebase.appId,'new');
});

test('dashboard reads recover from startup and stop at authentication errors',async()=>{
 for(const status of [200,401,403]){
  const responses=[new Response('',{status:502}),new Response('starting',{headers:{'Content-Type':'text/html'}}),Response.json({},{status})];
  let notices=0;
  const result=await readDashboard('/api/client-report',{},{
   fetcher:async()=>responses.shift(),notify:()=>notices++,sleep:async()=>{}
  });
  assert.equal(result.status,status);
  assert.equal(notices,2);
 }
});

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
