import {test} from 'node:test';
import assert from 'node:assert/strict';
import {waitForFirebase} from '../public/startup.js';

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
