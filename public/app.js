import {openAdmin} from './admin.js';
const $=id=>document.getElementById(id);
const fmt=n=>n==null?'—':Number(n).toLocaleString('en-IN');
const date=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let auth,report,tab='pages',generation=0;
document.documentElement.dataset.theme=localStorage.theme|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
$('theme').onclick=()=>localStorage.theme=document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
$('print').onclick=()=>window.print();
$('excel').onclick=()=>load(true);
$('project').onchange=()=>load();
$('filters').onsubmit=e=>{e.preventDefault();load()};
$('from').oninput=$('to').oninput=()=>{$('range').value='custom'};
$('range').onchange=()=>{
 const range=$('range').value;
 if(range==='custom')return;
 const end=report.today;
 $('to').value=end;
 $('from').value=range==='month'?end.slice(0,8)+'01':new Date(Date.parse(end)-(Number(range)-1)*86400000).toISOString().slice(0,10);
 load();
};
for(const button of document.querySelectorAll('nav button'))button.onclick=()=>{tab=button.dataset.tab;render()};
function sum(rows,key){
 return rows.some(r=>r[key]!=null)?rows.reduce((n,r)=>n+Number(r[key]??0),0):null;
}
function table(key,title,headings,rows){
 return '<article '+(tab===key?'':'hidden')+'><h3>'+title+'</h3>'+(rows.length?
 '<div class="scroll"><table><thead><tr>'+headings.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':
 '<p>No records for these dates.</p>')+'</article>';
}
function render(){
 const {daily,reels,projects,id,from,to,today}=report;
 $('title').textContent=projects.find(p=>p.id===id).title;
 $('project').replaceChildren(...projects.map(p=>new Option(p.title,p.id,false,p.id===id)));
 $('from').max=$('to').max=today;
 $('from').value=from;$('to').value=to;
 const grouped=Object.groupBy(daily,r=>r.handle);
 const pages=[...new Set([...report.pages,...Object.keys(grouped)])].map(handle=>{
  const rows=grouped[handle]||[];
  if(!rows.length)return {handle};
  const snapshot=rows.find(r=>r.followers!=null);
  return {handle,followers:snapshot?.followers,asOf:snapshot?.day,views:sum(rows,'views'),likes:sum(rows,'likes'),comments:sum(rows,'comments')};
 }).sort((a,b)=>(b.views??-1)-(a.views??-1));
 const keys=['views','likes','comments'];
 const stats=r=>keys.map(k=>fmt(r[k]));
 const followers=pages.length&&pages.every(p=>p.followers!=null)?sum(pages,'followers'):null;
 $('metrics').innerHTML=[['Followers',followers],...keys.map(k=>[k,daily.length?sum(daily,k):null])].map(([label,value])=>'<section><span>'+label+'</span><strong>'+fmt(value)+'</strong></section>').join('');
 const days=Object.groupBy(daily,r=>r.day);
 const values=Array.from({length:1+(Date.parse(to)-Date.parse(from))/86400000},(_,i)=>{
  const day=new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10);
  return [day,days[day]?sum(days[day],'views'):null];
 });
 const max=Math.max(1,...values.map(v=>v[1]));
 $('period').textContent=date(from)+' – '+date(to)+' · IST';
 $('chart').innerHTML=values.map(([day,n])=>'<div><b>'+fmt(n)+'</b><i style="height:'+((n||0)*100/max)+'px"></i>'+date(day).slice(0,-5)+'</div>').join('');
 $('coverage').textContent=Object.keys(days).length+' of '+values.length+' days with data. Totals include recorded activity only. Followers use the latest snapshot per page in this period. Today may be partial.';
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.tab===tab);
 const cols=['Views','Likes','Comments'];
 $('tables').innerHTML=table('pages','Fanpage performance',['Page','Followers','As of',...cols],pages.map(p=>['@'+escape(p.handle),fmt(p.followers),p.asOf?date(p.asOf):'—',...stats(p)]))+
 table('daily','Daily breakdown',['Date','Page','Followers',...cols,'Source'],daily.map(r=>[date(r.day),'@'+escape(r.handle),fmt(r.followers),...stats(r),escape(r.source)]))+
 table('reels','Reels published in range · lifetime metrics',['Published','Page',...cols,'Post'],reels.map(r=>[date(r.day),'@'+escape(r.handle),...stats(r),'<a href="'+escape(r.link)+'" target="_blank" rel="noopener noreferrer">Open reel ↗</a>']));
 const latest=[...daily,...reels].map(r=>r.updated).sort().at(-1);
 $('updated').textContent=latest?'Last record updated '+new Date(latest).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'Waiting for data';
 $('dashboard').hidden=false;
}
async function load(excel=false){
 const version=++generation;
 $('busy').hidden=false;$('notice').textContent='';
 try{
  const params=report?{campaign:Number($('project').value),from:excel?report.from:$('from').value,to:excel?report.to:$('to').value}:{};
  const response=await fetch('/api/client-report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...params,idToken:await auth.currentUser.getIdToken(),excel})});
  if(!response.ok)throw Object.assign(Error((await response.json()).error),{status:response.status});
  const result=excel?await response.blob():await response.json();
  if(version!==generation)return;
  if(excel){
   const link=document.createElement('a');link.href=URL.createObjectURL(result);
   link.download='Madds-'+params.campaign+'-'+params.from+'-'+params.to+'.xlsx';
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }else{report=result;render()}
 }catch(e){
  if(version!==generation)return;
  if([401,403].includes(e.status)){report=null;$('dashboard').hidden=true}
  if(report){render();$('range').value='custom'}
  $('notice').textContent=e.message+' Try again or sign out.';
 }finally{if(version===generation)$('busy').hidden=true}
}
const adminMode=location.pathname==='/admin';
if(location.pathname==='/'){
 $('picker').hidden=false;
}else try{
 if(adminMode){
  document.title='Madds Client | Administration';
  $('login').querySelector('small').textContent='MADDS CLIENT / ADMIN PORTAL';
  $('login').querySelector('h1').textContent='Administration';
  $('login').querySelector('p').textContent='Use your authorized Google account to manage campaign reporting.';
 }
 $('login').hidden=false;
 const config=await (await fetch('/api/firebase-config')).json();
 if(!config.firebase)throw Error(config.error||'Google sign-in is not configured on Madds Socials.');
 const {initializeApp}=await import('https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js');
 const {getAuth,GoogleAuthProvider,onAuthStateChanged,signInWithPopup,signOut}=await import('https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js');
 auth=getAuth(initializeApp(config.firebase));
 $('signin').disabled=false;
 $('signin').onclick=()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(()=>{$('notice').textContent='Sign-in was interrupted. Allow pop-ups and try again.'});
 $('out').onclick=()=>signOut(auth);
 onAuthStateChanged(auth,user=>{
  generation++;report=null;
  $('dashboard').hidden=true;$('busy').hidden=true;
  $('login').hidden=!!user;$('out').hidden=!user;$('notice').textContent='';
  $('range').value='7';
  $('management').hidden=true;
  $('management').replaceChildren();
  if(user&&adminMode){
   const root=document.createElement('div');
   $('management').append(root);
   $('management').hidden=false;
   openAdmin(root,user);
  }else if(user)load();
 });
}catch(error){$('notice').textContent=error.message}
