const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export async function waitForFirebase({fetcher=fetch,notify=()=>{},sleep=delay,timeout=120000}={}){
 const deadline=Date.now()+timeout;
 let attempt=0;
 while(Date.now()<deadline){
  try{
   const response=await fetcher('/api/firebase-config',{cache:'no-store',signal:AbortSignal.timeout(Math.max(1,Math.min(25000,deadline-Date.now())))});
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
