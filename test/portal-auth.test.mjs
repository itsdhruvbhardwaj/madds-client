import test from 'node:test';
import assert from 'node:assert/strict';
import {portalAuth} from '../public/portal-auth.js';

function fixture(){
 const apps=new Map();
 const sdk={
  browserLocalPersistence:'local',browserSessionPersistence:'session',browserPopupRedirectResolver:'popup',
  initializeAuth(name,options){
   assert.deepEqual(options,{persistence:['local','session'],popupRedirectResolver:'popup'});
   if(!apps.has(name))apps.set(name,{currentUser:null,async authStateReady(){}});
   return apps.get(name);
  },
  async signOut(auth){auth.currentUser=null},
  GoogleAuthProvider:class{setCustomParameters(params){this.params=params}},
  async signInWithPopup(auth,provider){
   assert.deepEqual(provider.params,{prompt:'select_account'});
   auth.currentUser={uid:'chosen'};
  }
 };
 return (adminMode,options={})=>portalAuth(sdk,(_,name)=>name,{}, {adminMode,...options});
}
for(const first of [true,false]){
 test('switching from '+(first?'Admin':'Client')+' requests a new Google account',async()=>{
  const open=fixture();
  const a=await open(first);
  await a.chooseAccount();
  const b=await open(!first);
  assert.notEqual(b.auth,a.auth);
  assert.equal(b.auth.currentUser,null);
  await b.chooseAccount();
  assert.ok((await open(first)).auth.currentUser);
  assert.equal((await open(first,{choose:true})).auth.currentUser,null);
  assert.ok(b.auth.currentUser);
 });
}
test('ordinary navigation, app restart and Instagram callback retain the correct session',async()=>{
 const open=fixture();
 await (await open(true)).chooseAccount();
 assert.ok((await open(true,{reload:true})).auth.currentUser);
 assert.ok((await open(true,{instagramReturn:true})).auth.currentUser);
 assert.ok((await open(true)).auth.currentUser);
 assert.equal((await open(true,{choose:true})).auth.currentUser,null);
});
