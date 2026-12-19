import {period,summarize,summarizeReels,performanceTable,enableBreakdowns,avatar,loadAvatars} from './performance.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const callback=new URLSearchParams(location.search);
export const instagramReturn=location.pathname==='/admin'&&(callback.has('code')||callback.has('error'));
if(instagramReturn)history.replaceState(null,'','/admin');

export function openAdmin(root,user){
 root.innerHTML=`<small>MADDS CLIENT / ADMIN</small>
 <div class="line"><h1>Fanpage analytics</h1><a href="/">Switch portal</a></div>
 <p class="admin-email">${esc(user.email)}</p><p role="status"></p><button type="button" data-retry-admin hidden>Retry connection</button><div class="workspace"></div>`;
 const status=root.querySelector('[role=status]'),area=root.querySelector('.workspace');
 const retry=root.querySelector('[data-retry-admin]');
 retry.onclick=()=>update();
 let range='7',from='',to='',records=[],expanded='',timer;
 async function api(action,data={}){
  const response=await fetch('/api/client-management',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({...data,action,idToken:await user.getIdToken()})});
  const result=await response.json();
  if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});
  return result;
 }
 async function update(action='list',data={}){
  if(area.inert)return;
  clearTimeout(timer);
  area.inert=true;
  retry.hidden=true;
  status.textContent='Loading…';
  try{
   let message=action==='list'?'':'Changes saved.';
   if(action==='instagramStart'){
    const redirectUri=location.protocol==='https:'?location.origin+'/admin':undefined;
    const {url,state}=await api(action,{...data,redirectUri});
    sessionStorage.setItem('instagramLogin',JSON.stringify({state}));
    location.assign(url);
    return;
   }
   if(callback.has('code')||callback.has('error')){
    const pending=JSON.parse(sessionStorage.getItem('instagramLogin')||'null');
    sessionStorage.removeItem('instagramLogin');
    const code=callback.get('code'),state=callback.get('state');
    callback.delete('code');callback.delete('error');
    if(!code||!state||pending?.state!==state)message='Instagram connection cancelled or expired.';
    else try{
     const result=await api('instagramFinish',{code,state});
     message='Connected @'+result.handle+'. Sync started.';
    }catch(error){message=error.message}
   }
   if(action==='instagramSync'){
    await api(action,data);
    action='list';
    message='Sync requested.';
   }
   const result=await api(action,data);
   records=result.rows;
   render(result);
   status.textContent=message;
   if(result.links.some(p=>p.syncing))timer=setTimeout(function poll(){
    if(!root.isConnected)return;
    if(area.querySelector('details[open],form :focus,form input[name=handle]:not([type=hidden]):valid,.page-toggle[aria-expanded=true]')||area.querySelector('form[data-op=save] input[type=number]:valid'))timer=setTimeout(poll,4000);
    else update();
   },4000);
  }catch(error){
   status.textContent=error.message;
   retry.hidden=false;
   if([401,403].includes(error.status))area.replaceChildren();
  }finally{area.inert=false}
 }
 function render({today,links,instagramReady,reels=[]}){
  const photos=Object.fromEntries(links.map(p=>[p.handle,p.photo]));
  const manual=links.filter(p=>p.manual);
  function controls(handle){
   const p=links.find(item=>item.handle===handle),h=esc(handle);
   return `<details class="page-settings" data-page="${h}" ${expanded===handle?'open':''}>
    <summary>${p.viewers.length?p.viewers.length+' viewer'+(p.viewers.length===1?'':'s'):'Private'} · Manage</summary>
    <p>Anyone you grant access can view and export all analytics for @${h}.</p>
    <form data-op="grant"><input type="hidden" name="handle" value="${h}"><input aria-label="Google email for @${h}" required type="email" name="email" placeholder="Google email"><button class="primary">Grant access</button></form>
    ${p.viewers.map(email=>`<div class="line entry"><span>${esc(email)}</span><button data-action="revoke" data-handle="${h}" data-email="${esc(email)}">Revoke</button></div>`).join('')}
    ${p.previous.length?`<p>Previous viewers without page access · ${p.previous.map(esc).join(', ')}</p>`:''}
    <div class="line">
    ${instagramReady?`<button data-action="instagramStart" data-handle="${h}">${p.oauth?'Reconnect':'Connect Instagram'}</button>`:''}
    <button data-action="removeGlobal" data-handle="${h}">Remove page</button></div>
   </details>`;
  }
  area.innerHTML=`<section class="library">
   <div class="line"><h2>Fanpage library <span class="count">${links.length}</span></h2>
   <div class="photo-stack">${links.slice(0,5).map(p=>`<div title="@${esc(p.handle)}">${avatar(p.handle,p.photo,esc)}</div>`).join('')}</div>
   <button data-action="list">Refresh</button></div>
   ${instagramReady?'<form data-op="instagramStart"><input required name="handle" maxlength="31" placeholder="@username" aria-label="Instagram username"><button class="primary">Connect Instagram</button></form>':'<p>Instagram login is unavailable.</p>'}
   <details><summary>Add a manual page</summary><form data-op="addGlobal"><input required name="handle" maxlength="31" placeholder="@username" aria-label="Manual page username"><button>Add page</button></form></details>
   ${links.some(p=>p.previous.length)?'<p role="note">Previous sharing needs review. Open Manage on each page to grant access.</p>':''}
   </section>
   <section><div class="line"><h2>Fanpage reel performance</h2>
   <select aria-label="Performance period" id="admin-range">
    <option value="overall">Overall</option><option value="1">Today</option><option value="yesterday">Yesterday</option>
    <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="custom">Custom dates</option>
   </select></div>
   <div class="line custom-period" hidden>
    <label>From<input type="date" max="${today}" value="${from||period('7',today)[0]}" required></label>
    <label>To<input type="date" max="${today}" value="${to||today}" required></label>
   </div>
   <div class="performance-results"></div>
   <details class="account-insights"><summary>Account Insights</summary><p>Account-wide daily figures, including activity on older content. Manual daily entries remain here.</p><div class="account-results"></div></details>
   ${links.some(p=>p.status?.startsWith('Partial'))?'<p role="note">Some Instagram metrics are unavailable. A dash means no value was reported. Earlier successful readings are retained. Check each page for details.</p>':''}
   ${manual.length?`<p>Enter totals for one day in India time. Followers are the total audience on that date.</p>
   <form data-op="save"><label>Instagram handle<select name="handle" required>${manual.map(p=>`<option value="${esc(p.handle)}">@${esc(p.handle)}</option>`).join('')}</select></label>
   <label>Date<input name="day" type="date" required max="${today}" value="${today}"></label>
   ${['Followers','Views','Likes','Comments'].map(k=>`<label>${k}<input type="number" min="0" required name="${k.toLowerCase()}"></label>`).join('')}
   <button class="primary">Save record</button></form>`:''}
   </section>`;
  loadAvatars(area.querySelector('.library'));
  const picker=area.querySelector('#admin-range');
  const custom=area.querySelector('.custom-period');
  const [start,end]=custom.querySelectorAll('input');
  const results=area.querySelector('.performance-results');
  picker.value=range;
  function draw(){
   range=picker.value;
   custom.hidden=range!=='custom';
   if(!custom.hidden){
    if(!start.validity.valid||!end.validity.valid||start.value>end.value){
     results.textContent='Choose a valid date range ending today or earlier.';
     return;
    }
    from=start.value;
    to=end.value;
   }
   const [first,lastDay]=custom.hidden?period(range,today):[from,to];
   const summary=summarizeReels(reels,links.map(p=>p.handle),first,lastDay);
   results.innerHTML=performanceTable(summary,esc,true,p=>{
    const page=links.find(x=>x.handle===p);
    return `<div class="page-tools"><span>${page.manual?'Manual':page.syncing?'Syncing…':esc(page.status||'Waiting for sync')}${page.checked?' · '+new Date(page.checked).toLocaleString():''}</span>
     ${!page.manual&&!page.syncing?`<button data-action="instagramSync" data-handle="${esc(p)}">Sync now</button>`:''}
     ${controls(p)}</div>`;
   },photos,true);
   enableBreakdowns(results);
   const account=area.querySelector('.account-results');
   account.innerHTML=performanceTable(summarize(records,links.map(p=>p.handle),first,lastDay),esc,true,null,photos);
   enableBreakdowns(account);
  }
  picker.onchange=start.onchange=end.onchange=draw;
  draw();
 }
 area.addEventListener('toggle',e=>{
  const handle=e.target.dataset.page;
  if(!handle)return;
  if(e.target.open)expanded=handle;
  else if(expanded===handle)expanded='';
 },true);
 area.onsubmit=e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target)),action=e.target.dataset.op;
  if(action==='grant'&&!confirm('Share all analytics for @'+data.handle+' with '+data.email+'?'))return;
  if(action==='save'){
   for(const key of ['followers','views','likes','comments'])data[key]=Number(data[key]);
   if(records.some(r=>r.handle===data.handle&&r.day===data.day)&&!confirm('Replace the existing daily record?'))return;
  }
  update(action,data);
 };
 area.onclick=e=>{
  const {action,email,index,handle}=e.target.dataset;
  if(!action)return;
  if(action==='removeGlobal'&&!confirm('Remove @'+handle+', its login and all viewer access? Historical data will be kept.'))return;
  if(action==='revoke'&&!confirm('Revoke access to @'+handle+' for '+email+'?'))return;
  if(action==='remove'){
   const row=records[index];
   if(confirm('Remove this manual record?'))update(action,{handle:row.handle,day:row.day});
   return;
  }
  update(action,{email,handle});
 };
 update();
}
