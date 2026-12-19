import {period,summarize,summarizeReels,performanceTable,enableBreakdowns} from './performance.js';
import {openAdmin,instagramReturn} from './admin.js';
import {portalAuth} from './portal-auth.js';
import {waitForFirebase} from './startup.js';
const $=id=>document.getElementById(id);
const fmt=n=>n==null?'—':Number(n).toLocaleString('en-IN');
const date=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const updated=d=>d?new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'—';
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let auth,report,tab='pages',generation=0;
const lastPortalKey='madds-client-last-portal';
const route=location.pathname;
const params=new URLSearchParams(location.search);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/service-worker.js').catch(()=>{});
document.documentElement.dataset.theme=localStorage.theme|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
$('theme').onclick=()=>localStorage.theme=document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
$('print').onclick=()=>window.print();
$('excel').onclick=()=>load(true);
$('retry-report').onclick=()=>load();
$('account').onchange=()=>load();
$('filters').onsubmit=e=>{e.preventDefault();load()};
$('from').oninput=$('to').oninput=()=>{$('range').value='custom'};
$('range').onchange=()=>{
 const range=$('range').value;
 if(range==='custom')return;
 if(range!=='overall')[$('from').value,$('to').value]=period(range,report.today);
 load();
};
for(const button of document.querySelectorAll('nav button'))button.onclick=()=>{tab=button.dataset.tab;render()};
function table(key,title,headings,rows,totals=null){
 return '<article '+(tab===key?'':'hidden')+'><h3>'+title+'</h3>'+(rows.length?
 '<div class="scroll"><table><thead><tr>'+headings.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(row=>'<tr>'+row.map((v,i)=>'<td data-label="'+headings[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody>'+(totals?'<tfoot><tr>'+totals.map((v,i)=>'<td data-label="'+headings[i]+'">'+v+'</td>').join('')+'</tr></tfoot>':'')+'</table></div>':
 '<p>No records for these dates.</p>')+'</article>';
}
function render(){
 const {daily,reels,available,handle,from,to,today}=report;
 $('title').textContent=handle?'@'+handle:'Fanpage analytics';
 $('account').replaceChildren(new Option('All pages','',false,!handle),...available.map(h=>new Option('@'+h,h,false,h===handle)));
 $('from').max=$('to').max=today;
 $('from').value=from;$('to').value=to;
 const summary=summarizeReels(reels,report.pages);
 const accountInsights=summarize(daily,report.pages,from,to);
 const keys=['views','likes','comments'];
 const stats=r=>keys.map(k=>fmt(r[k]));
 $('metrics').innerHTML=['reels',...keys].map(k=>'<section><span>'+(k==='reels'?'Reels':'Reel '+k)+'</span><strong>'+fmt(summary.totals[k])+'</strong></section>').join('');
 const days=new Map((report.gainDays||[]).map(row=>[row.day,row.views]));
 const dateCount=1+(Date.parse(to)-Date.parse(from))/86400000;
 const values=dateCount>366?[...days.entries()]:Array.from({length:dateCount},(_,i)=>{
  const day=new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10);
  return [day,days.get(day)??null];
 });
 const max=Math.max(1,...values.map(v=>v[1]));
 $('period').textContent=date(from)+' – '+date(to)+' · IST';
 const compact=new Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:1});
 $('chart').innerHTML=values.map(([day,n])=>{
  const label=date(day)+' - '+fmt(n)+' views gained by recorded readings';
  return '<div title="'+label+'" aria-label="'+label+'"><b>'+(n>=10000?compact.format(n):fmt(n))+'</b><i style="height:'+(Math.max(0,n||0)*100/max)+'px"></i>'+date(day).slice(0,-5)+'</div>';
 }).join('');
 const missing=reels.filter(row=>keys.some(key=>row[key]==null)).length;
 const issues=(report.sync||[]).filter(row=>row.status!=='Synced');
 $('coverage').textContent=summary.totals.reels+' tracked reels · Gains observed between readings during this period.'+(missing?' '+missing+' reels lack complete readings. Totals count available gains only.':'')+(issues.length?' Some accounts have incomplete or unsuccessful syncs.':'')+' The time before the first reading and after the latest is unmeasured.';
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.tab===tab);
 const cols=['Views','Likes','Comments'];
 $('tables').innerHTML='<article '+(tab==='pages'?'':'hidden')+'><h3>Fanpage reel performance</h3>'+performanceTable(summary,escape,false,null,report.photos,true)+'</article>'+
 '<article '+(tab==='daily'?'':'hidden')+'><h3>Account Insights</h3><p>Account-wide activity during the period, including content published outside it. These figures are separate from recorded reel gains.</p>'+performanceTable(accountInsights,escape,false,null,report.photos)+'</article>'+
 table('reels','Reel gains in selected dates',['Published','Page',...cols,'First reading','Last reading','Post'],reels.map(r=>[date(r.day),'@'+escape(r.handle),...stats(r),r.baseline==='Publication'?'Publication':escape(updated(r.baseline)),escape(updated(r.updated)),'<a href="'+escape(r.link)+'" target="_blank" rel="noopener noreferrer">Open reel ↗</a>']),['Total',summary.totals.reels+' reels',...stats(summary.totals),'','','']);
 enableBreakdowns($('tables'));
 const latest=(tab==='daily'?daily:reels).map(r=>r.updated).filter(Boolean).sort().at(-1);
 $('updated').textContent=latest?'Last '+(tab==='daily'?'account':'reel')+' record updated '+updated(latest):'No records available';
 $('dashboard').hidden=false;
}
async function load(excel=false){
 const version=++generation;
 $('busy').hidden=false;$('notice').textContent='';$('retry-report').hidden=true;
 try{
  const params=report?{handle:excel?report.handle:$('account').value,from:excel?report.from:$('from').value,to:excel?report.to:$('to').value}:{};
  if(report&&(excel?report.overall:$('range').value==='overall'))params.overall=true;
  const user=auth.currentUser;
  const send=async force=>fetch('/api/client-report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...params,idToken:await user.getIdToken(force),excel})});
  let response=await send(false);
  if(response.status===401&&auth.currentUser===user)response=await send(true);
  if(!response.ok)throw Object.assign(Error((await response.json().catch(()=>null))?.error||'The reporting service is temporarily unavailable.'),{status:response.status});
  const result=excel?await response.blob():await response.json();
  if(version!==generation)return;
  if(excel){
   const link=document.createElement('a');link.href=URL.createObjectURL(result);
   link.download='Madds-'+(params.handle||'all')+'-'+params.from+'-'+params.to+'.xlsx';
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }else{report=result;render()}
 }catch(e){
  if(version!==generation)return;
  if(e.status===403&&report?.handle){report=null;$('dashboard').hidden=true;$('range').value='7';return load()}
  if([401,403].includes(e.status)){report=null;$('dashboard').hidden=true}
  if(report){render();$('range').value='custom'}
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
 async function initializeLogin(){
 if(initializing)return;
 initializing=true;
 $('signin').disabled=true;
 $('retry-login').hidden=true;
 $('login-status').textContent='Preparing secure sign-in…';
 try{
 const config=await waitForFirebase({notify:message=>{$('login-status').textContent=message}});
 const {initializeApp}=await import('https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js');
 const sdk=await import('https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js');
 const {onAuthStateChanged,signOut}=sdk;
 const session=await portalAuth(sdk,initializeApp,config.firebase,{
  adminMode,instagramReturn,choose
 });
 auth=session.auth;
 $('signin').disabled=false;
 $('login-status').textContent='';
 $('signin').onclick=async()=>{
  $('signin').disabled=true;
  $('login-status').textContent='Opening Google account selection…';
  try{await session.chooseAccount()}
  catch(error){$('login-status').textContent='Sign-in was interrupted. Allow pop-ups and try again.'}
  finally{$('signin').disabled=false}
 };
 $('out').onclick=async()=>{
  if(localStorage.getItem(lastPortalKey)===(adminMode?'admin':'client'))localStorage.removeItem(lastPortalKey);
  await signOut(auth);
 };
 onAuthStateChanged(auth,user=>{
  generation++;report=null;
  $('dashboard').hidden=true;$('busy').hidden=true;$('retry-report').hidden=true;
  $('login').hidden=!!user;$('out').hidden=!user;$('notice').textContent='';
  $('range').value='7';
  $('management').hidden=true;
  $('management').replaceChildren();
  if(user)localStorage.setItem(lastPortalKey,adminMode?'admin':'client');
  if(user&&adminMode){
   const root=document.createElement('div');
   $('management').append(root);
   $('management').hidden=false;
   openAdmin(root,user);
  }else if(user)load();
 });
 }catch(error){
  $('login-status').textContent=error.message;
  $('retry-login').hidden=false;
 }finally{initializing=false}
 }
 $('retry-login').onclick=initializeLogin;
 initializeLogin();
}
