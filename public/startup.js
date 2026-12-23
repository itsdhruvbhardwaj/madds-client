const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export async function watchAppUpdates({worker,document,window,canReload,reload,schedule=setInterval}){
 let controller=worker.controller,pending=false,checking=false,reloading=false;
 function apply(){
  if(!pending||reloading||document.hidden||!canReload())return;
  reloading=true;
  reload();
 }
 worker.addEventListener('controllerchange',()=>{
  const next=worker.controller;
  if(controller&&next&&next!==controller)pending=true;
  controller=next;
  apply();
 });
 const registration=await worker.register('/service-worker.js',{updateViaCache:'none'});
 async function check(){
  apply();
  if(document.hidden||checking||reloading)return;
  checking=true;
  try{await registration.update()}catch{}finally{checking=false}
 }
 document.addEventListener('visibilitychange',check);
 window.addEventListener('online',check);
 schedule(check,60000);
 schedule(apply,2000);
 await check();
}

// Only the four public Firebase web settings are retained. Reports always need live authorization.
const settingsKey='madds-client-public-settings-v1';
export async function waitForFirebase(options={}){
 let storage,cached;
 try{
  storage=options.storage??globalThis.localStorage;
  cached=JSON.parse(storage.getItem(settingsKey));
 }catch{}
 const f=cached?.firebase;
 const useCache=!options.refresh&&cached?.until>Date.now()&&f?.apiKey&&f.projectId&&f.appId&&f.authDomain===f.projectId+'.firebaseapp.com';
 const fresh=readSettings(useCache?{...options,notify:()=>{},timeout:25000}:options).then(config=>{
  const {apiKey,authDomain,projectId,appId}=config.firebase;
  try{
   storage?.setItem(settingsKey,JSON.stringify({firebase:{apiKey,authDomain,projectId,appId},until:Date.now()+86400000}));
  }catch{}
  return config;
 });
 if(useCache){
  fresh.catch(()=>{});
  return {firebase:f};
 }
 return fresh;
}

async function readSettings({fetcher=fetch,notify=()=>{},sleep=delay,timeout=120000}){
 const deadline=Date.now()+timeout;
 let attempt=0;
 while(Date.now()<deadline){
  try{
   const response=await fetcher('/api/firebase-config',{cache:'no-store',signal:deadlineSignal(Math.max(1,Math.min(25000,deadline-Date.now())))});
   if(!response.ok){
    if(![502,503,504].includes(response.status))throw Object.assign(Error('Sign-in configuration is unavailable.'),{permanent:true});
   }else if(response.headers.get('content-type')?.includes('application/json')){
    const config=await response.json();
    if(config.firebase)return config;
    throw Object.assign(Error(config.error||'Google sign-in is not configured.'),{permanent:true});
   }
  }catch(error){if(error.permanent)throw error}
  notify('The service is starting. Google sign-in will be ready shortly…');
  await sleep(Math.min(1000*2**attempt++,5000,Math.max(0,deadline-Date.now())));
 }
 throw Error('The service is taking longer than expected. Retry connection.');
}

function deadlineSignal(ms){
 if(AbortSignal.timeout)return AbortSignal.timeout(ms);
 const controller=new AbortController();
 setTimeout(()=>controller.abort(),ms);
 return controller.signal;
}

// Only use for read-only reports and lists. Never repeat a management write.
export async function readDashboard(path,options,{notify=()=>{},active=()=>true,fetcher=fetch,sleep=delay}={}){
 const deadline=Date.now()+90000;
 for(let attempt=0;active()&&Date.now()<deadline;attempt++){
  try{
   const response=await fetcher(path,{...options,signal:deadlineSignal(Math.max(1,Math.min(30000,deadline-Date.now())))});
   if(![502,503,504].includes(response.status)&&!response.headers.get('content-type')?.includes('text/html'))return response;
  }catch(error){
   if(!['TypeError','TimeoutError','AbortError'].includes(error.name))throw error;
  }
  if(!active())break;
  notify('Reporting service is starting. Retrying automatically…');
  await sleep(Math.max(0,Math.min(1000*2**attempt,5000,deadline-Date.now())));
 }
 throw Error('Reporting service is taking longer than expected. Please retry.');
}
