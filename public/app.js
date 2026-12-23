import {period,summarize,summarizeReels,performanceTable,enableBreakdowns,reelScopeOptions,reelScopeNote,reelTable,chartSeries} from './performance.js';
import {openAdmin,instagramReturn} from './admin.js';
import {portalAuth} from './portal-auth.js';
import {waitForFirebase,watchAppUpdates,readDashboard} from './startup.js';
const $=id=>document.getElementById(id);
const fmt=n=>n==null?'—':Number(n).toLocaleString('en-IN');
const date=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const updated=d=>d?new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'—';
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let auth,report,tab='pages',generation=0;
let appliedRange='7',loginInProgress=false;
const lastPortalKey='madds-client-last-portal';
const updateViewKey='madds-client-update-view';
const route=location.pathname;
const params=new URLSearchParams(location.search);
function safeToReload(){
 if(loginInProgress||!$('busy').hidden||document.querySelector('#management .workspace[inert]'))return false;
 if(route==='/admin'){
  if(document.querySelector('#management details[open],#management form :focus'))return false;
  for(const input of document.querySelectorAll('#management form input:not([type=hidden])')){
   if(input.type==='checkbox'?input.checked!==input.defaultChecked:input.value!==input.defaultValue)return false;
  }
 }
 return true;
}
function reloadForUpdate(){
 if(route==='/client'&&report&&auth?.currentUser){
  try{sessionStorage.setItem(updateViewKey,JSON.stringify({uid:auth.currentUser.uid,handle:report.handle,range:appliedRange,from:report.from,to:report.to,reelScope:report.reelScope,tab}))}catch{}
 }
 location.reload();
}
function restoreView(user){
 try{
  const saved=JSON.parse(sessionStorage.getItem(updateViewKey)||'null');
  sessionStorage.removeItem(updateViewKey);
  if(saved?.uid===user.uid)return saved;
 }catch{}
 return null;
}
if('serviceWorker' in navigator){
 watchAppUpdates({worker:navigator.serviceWorker,document,window,canReload:safeToReload,reload:reloadForUpdate}).catch(()=>{});
}
document.documentElement.dataset.theme=localStorage.theme|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
$('theme').onclick=()=>localStorage.theme=document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
$('print').onclick=()=>window.print();
$('excel').onclick=()=>load(true);
$('retry-report').onclick=()=>load();
$('account').onchange=()=>load();
$('reel-scope').innerHTML=reelScopeOptions;
$('reel-scope').onchange=()=>load();
$('filters').onsubmit=e=>{e.preventDefault();load()};
$('from').oninput=$('to').oninput=()=>{$('range').value='custom'};
$('range').onchange=()=>{
 const range=$('range').value;
 if(range==='custom')return;
 if(range!=='overall')[$('from').value,$('to').value]=period(range,report.today);
 load();
};
for(const button of document.querySelectorAll('nav button'))button.onclick=()=>{tab=button.dataset.tab;render()};
function render(){
 const {daily,reels,available,handle,from,to,today}=report;
 $('title').textContent=handle?'@'+handle:'Fanpage analytics';
 $('account').replaceChildren(new Option('All pages','',false,!handle),...available.map(h=>new Option('@'+h,h,false,h===handle)));
 $('from').max=$('to').max=today;
 $('from').value=from;$('to').value=to;
 $('range').value=appliedRange;
 $('reel-scope').value=report.reelScope||'all';
 const summary=summarizeReels(reels,report.pages);
 const accountInsights=summarize(daily,report.pages,from,to);
 const keys=['views','likes','comments'];
 $('metrics').innerHTML=['reels',...keys].map(k=>'<section><span>'+(k==='reels'?'Reels':'Reel '+k)+'</span><strong>'+fmt(summary.totals[k])+'</strong></section>').join('');
 const {entries:values,note}=chartSeries(report.gainDays||[],from,to);
 const max=Math.max(1,...values.map(v=>v[1]));
 $('period').textContent=date(from)+' – '+date(to)+' · IST';
 const compact=new Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:1});
 $('chart').innerHTML=values.map(([day,n])=>{
  const label=date(day)+(n==null?' - no measured view gains':' - '+fmt(n)+' views gained by recorded readings');
  return '<div title="'+label+'" aria-label="'+label+'"><b>'+(n>=10000?compact.format(n):fmt(n))+'</b><i '+(n==null?'class="no-reading"':'')+' style="height:'+(Math.max(0,n||0)*100/max)+'px"></i>'+date(day).slice(0,-5)+'</div>';
 }).join('');
 const missing=reels.filter(row=>keys.some(key=>row[key]==null)).length;
 const issues=(report.sync||[]).filter(row=>row.status!=='Synced');
 $('coverage').textContent=note+' '+reelScopeNote(report.reelScope||'all',report.unranked)+(missing?' '+missing+' reels lack complete readings.':'')+(issues.length?' Some accounts have incomplete syncs.':'')+' Gains outside recorded readings are unmeasured.';
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.tab===tab);
 $('tables').innerHTML='<article '+(tab==='pages'?'':'hidden')+'><h3>Fanpage reel performance</h3>'+performanceTable(summary,escape,false,null,report.photos,true)+'</article>'+
 '<article '+(tab==='daily'?'':'hidden')+'><h3>Account Insights</h3><p>Account-wide activity during the period, including content published outside it. These figures are separate from recorded reel gains.</p>'+performanceTable(accountInsights,escape,false,null,report.photos)+'</article>'+
 '<article '+(tab==='reels'?'':'hidden')+'><h3>Reel performance</h3>'+reelTable(report,summary.totals,escape)+'</article>';
 enableBreakdowns($('tables'));
 const latest=(tab==='daily'?daily:reels).map(r=>r.updated).filter(Boolean).sort().at(-1);
 $('updated').textContent=latest?'Last '+(tab==='daily'?'account':'reel')+' record updated '+updated(latest):'No records available';
 $('dashboard').hidden=false;
}
async function load(excel=false,restored=null){
 const version=++generation;
 $('busy').textContent='Loading reports…';
 $('busy').hidden=false;$('notice').textContent='';$('retry-report').hidden=true;
 try{
  const requestedRange=restored?.range||(excel?appliedRange:$('range').value);
  const params=report?{handle:excel?report.handle:$('account').value,from:excel?report.from:$('from').value,to:excel?report.to:$('to').value}:{};
  if(restored){
   const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
   const [from,to]=requestedRange==='custom'?[restored.from,restored.to]:period(requestedRange,today);
   Object.assign(params,{handle:restored.handle,from,to,reelScope:restored.reelScope});
  }else if(report)params.reelScope=excel?report.reelScope:$('reel-scope').value;
  if(requestedRange==='overall')params.overall=true;
  const user=auth.currentUser;
  const send=async force=>{
   const options={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...params,idToken:await user.getIdToken(force),excel})};
   return excel?fetch('/api/client-report',options):readDashboard('/api/client-report',options,{
    active:()=>version===generation&&auth.currentUser===user,notify:text=>{$('busy').textContent=text}
   });
  };
  let response=await send(false);
  if(response.status===401&&auth.currentUser===user)response=await send(true);
  if(!response.ok)throw Object.assign(Error((await response.json().catch(()=>null))?.error||'The reporting service is temporarily unavailable.'),{status:response.status});
  const result=excel?await response.blob():await response.json();
  if(version!==generation)return;
  if(excel){
   const link=document.createElement('a');link.href=URL.createObjectURL(result);
   link.download='Madds-'+(params.handle||'all')+'-'+params.from+'-'+params.to+'.xlsx';
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }else{report=result;appliedRange=result.overall?'overall':requestedRange;render()}
 }catch(e){
  if(version!==generation)return;
  if(e.status===403&&(report?.handle||restored?.handle)){report=null;$('dashboard').hidden=true;$('range').value='7';return load()}
  if([401,403].includes(e.status)){report=null;$('dashboard').hidden=true}
  if(report)render();
  $('notice').textContent=e.message+' Try again or sign out.';
  $('retry-report').hidden=!auth?.currentUser;
 }finally{if(version===generation)$('busy').hidden=true}
}
const adminMode=location.pathname==='/admin';
if(route==='/'){
 const last=localStorage.getItem(lastPortalKey);
 if(params.get('launch')==='1'&&['admin','client'].includes(last))location.replace('/'+last);
 else{
  $('picker').hidden=false;
  // Wake the API while the visitor chooses a portal.
  waitForFirebase().catch(()=>{});
 }
}else{
 const choose=params.get('choose')==='1';
 if(choose)history.replaceState(null,'',route);
 if(adminMode){
  $('login').querySelector('small').textContent='MADDS CLIENT / ADMIN PORTAL';
  $('login').querySelector('h1').textContent='Administration';
  $('login').querySelector('p').textContent='Use your authorized Google account to manage fanpage reporting.';
 }
 $('login').hidden=false;
 let initializing=false;
 async function initializeLogin(refresh=false){
 if(initializing)return;
 initializing=true;
 loginInProgress=true;
 $('signin').disabled=true;
 $('retry-login').hidden=true;
 $('login-status').textContent='Preparing secure sign-in…';
 try{
 const [config,[{initializeApp},sdk]]=await Promise.all([
  waitForFirebase({refresh,notify:message=>{if(initializing)$('login-status').textContent=message}}),
  Promise.race([
   Promise.all([import('https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js')]),
   new Promise((_,reject)=>setTimeout(()=>reject(Error('Google sign-in is slow to load. Retry connection.')),30000))
  ])
 ]);
 const {onAuthStateChanged,signOut}=sdk;
 const session=await portalAuth(sdk,initializeApp,config.firebase,{
  adminMode,instagramReturn,choose
 });
 auth=session.auth;
 $('signin').disabled=false;
 $('login-status').textContent='';
 $('signin').onclick=async()=>{
  loginInProgress=true;
  $('signin').disabled=true;
  $('login-status').textContent='Opening Google account selection…';
  try{await session.chooseAccount()}
  catch(error){$('login-status').textContent='Sign-in was interrupted. Allow pop-ups and try again.'}
  finally{$('signin').disabled=false;loginInProgress=false}
 };
 $('out').onclick=async()=>{
  try{sessionStorage.removeItem(updateViewKey)}catch{}
  if(localStorage.getItem(lastPortalKey)===(adminMode?'admin':'client'))localStorage.removeItem(lastPortalKey);
  await signOut(auth);
 };
 onAuthStateChanged(auth,user=>{
  generation++;report=null;
  $('dashboard').hidden=true;$('busy').hidden=true;$('retry-report').hidden=true;
  $('login').hidden=!!user;$('out').hidden=!user;$('notice').textContent='';
  appliedRange='7';$('range').value='7';tab='pages';
  $('management').hidden=true;
  $('management').replaceChildren();
  if(user)localStorage.setItem(lastPortalKey,adminMode?'admin':'client');
  if(user&&adminMode){
   const root=document.createElement('div');
   $('management').append(root);
   $('management').hidden=false;
   openAdmin(root,user);
  }else if(user){
   const saved=restoreView(user);
   if(saved&&['pages','reels','daily'].includes(saved.tab))tab=saved.tab;
   load(false,saved);
  }
 });
 }catch(error){
  $('login-status').textContent=error.message;
  $('retry-login').hidden=false;
 }finally{initializing=false;loginInProgress=false}
 }
 $('retry-login').onclick=()=>initializeLogin(true);
 initializeLogin();
}
