import {period,summarize,performanceTable,enableBreakdowns} from './performance.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const callback=new URLSearchParams(location.search);
if(location.pathname==='/admin'&&(callback.has('code')||callback.has('error')))history.replaceState(null,'','/admin');

export function openAdmin(root,user){
 root.innerHTML=`<small>MADDS CLIENT / ADMIN</small>
 <div class="line"><h1>Client projects</h1><a href="/">Switch portal</a></div>
 <p>Signed in as ${esc(user.email)}</p>
 <p role="status"></p><div class="workspace"></div>`;
 const status=root.querySelector('[role=status]'),area=root.querySelector('.workspace');
 let range='overall',from='',to='';
 let projects=[],current,records=[];
 async function api(action,data={}){
  const response=await fetch('/api/client-management',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({campaign:current?.id,...data,action,idToken:await user.getIdToken()})});
  const result=await response.json();
  if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});
  return result;
 }
 async function update(action,data={}){
  if(area.inert)return;
  area.inert=true;
  status.textContent='Loading…';
  try{
   let message='';
   if(action==='instagramStart'){
    const {url,state}=await api(action,data);
    sessionStorage.setItem('instagramLogin',JSON.stringify({state,campaign:data.campaign===null?null:current.id}));
    location.assign(url);
    return;
   }
   if(action==='instagramSync'){
    await api(action,data);
    message='Sync requested. Use Refresh to check the latest result.';
    action='list';
   }
   const created=action==='create';
   if(action==='projects'||created){
    const index=await api(action,data);
    projects=index.projects;
    current=created?projects.find(p=>p.id===index.campaign):projects[0];

    if(!created&&(callback.has('code')||callback.has('error'))){
     const pending=JSON.parse(sessionStorage.getItem('instagramLogin')||'null');
     sessionStorage.removeItem('instagramLogin');
     const project=projects.find(p=>p.id===pending?.campaign);
     const code=callback.get('code'),state=callback.get('state');
     callback.delete('code');callback.delete('error');
     if((!project&&pending?.campaign!==null)||!code||!state||pending.state!==state)message='Instagram connection cancelled or expired. Please try again.';
     else{
      current=project||current;
      try{
       const result=await api('instagramFinish',{code,state,campaign:pending.campaign});
       message=!project?'Connected @'+result.handle+' to the library.': 'Connected @'+result.handle+'. Sync started. Refresh to check progress.';
      }catch(error){message=error.message}
     }
    }
    data={};
    action='list';
   }
   if(action==='addGlobal'||action==='removeGlobal'){
    await api(action,data);
    message=action==='addGlobal'?'Fanpage saved in the library.':'Removed from library.';
    action='list';data={};
   }
   if(!current){
    area.innerHTML=libraryPanel(await api('library'))+createForm(true);
    status.textContent=message;
    return;
   }
   const result=await api(action,data);
   if(action==='assignPage'&&result.links.some(p=>p.handle===data.handle&&p.oauth)){
    try{
     await api('instagramSync',data);
     message='Page assigned. Sync requested. Refresh to see results.';
    }catch{message='Page assigned. Select Sync now to retry.'}
   }
   if(action==='updateDates'){
    current.start_date=data.start_date;
    current.end_date=data.end_date;
    message='Dates saved. Select Sync now for each fanpage, then Refresh to see the results.';
   }
   if(action==='rename')current.label=data.title.trim();
   records=result.rows;
   render(result);
   status.textContent=message?message:created?'Project created. Add fanpages, then share access.':action==='list'?'':action==='connect'?'Connected. The next scheduled sync will import this page.':'Changes saved.';
  }catch(error){
   status.textContent=error.message;
   if(action==='list'||[401,403].includes(error.status))area.replaceChildren();
  }finally{area.inert=false}
 }
 function createForm(open=false){
  return `<section class="new-project"><details ${open?'open':''}>
   <summary>+ Create project</summary>
   <p>Start a private reporting project. You can share it after adding fanpages.</p>
   <form data-op="create">
    <label>Project name<input required name="title" maxlength="160" placeholder="Summer campaign"></label>
    <label>Client name<input required name="client" maxlength="160" placeholder="Name or company"></label>
    <label>Start date<input type="date" name="start_date" required></label>
    <label>End date<input type="date" name="end_date" required></label>
    <label class="wide">Description (optional, admin only)<textarea name="description" maxlength="2000" rows="3"></textarea></label>
    <button class="primary">Create project</button>
   </form></details></section>`;
 }
 function libraryPanel({library=[],instagramReady}){
  return `<section><details ${current?'':'open'}><summary>Fanpage library (${library.length})</summary>
   <p>Connect once, then add the page to any project. Only assigned projects receive insights.</p>
   ${instagramReady?'<form data-op="globalLogin"><input required name="handle" maxlength="31" placeholder="@username" aria-label="Global Instagram username"><button class="primary">Connect Instagram</button></form>':'<p>Instagram login is unavailable.</p>'}
   <details><summary>Add a manual page</summary><form data-op="addGlobal"><input required name="handle" maxlength="31" placeholder="@username" aria-label="Manual page username"><button>Add to library</button></form></details>
   ${library.map(p=>`<div class="line entry"><div><b>@${esc(p.handle)}</b> · ${p.connected?'Instagram':'Manual'}<br>
    <span>${projects.filter(x=>p.projects.includes(x.id)).map(x=>esc(x.title)).join(', ')||'Unassigned'}</span></div>
    ${instagramReady?`<button data-action="globalLogin" data-handle="${esc(p.handle)}">${p.connected?'Reconnect':'Connect Instagram'}</button>`:''}
    ${!p.projects.length?`<button data-action="removeGlobal" data-handle="${esc(p.handle)}">Remove from library</button>`:''}</div>`).join('')}
  </details></section>`;
 }
 function render({today,access,links,instagramReady,library=[]}){
  const available=library.filter(p=>!links.some(l=>l.enabled&&l.handle===p.handle&&(!l.manual||!p.connected)));
  const manual=links.filter(p=>p.manual&&p.enabled);
  const last=current.end_date&&current.end_date<today?current.end_date:today;
  area.innerHTML=`
   ${libraryPanel({library,instagramReady})}
   ${createForm()}
   <section><div class="line"><h2>Project</h2><select aria-label="Project">${projects.map(p=>`<option value="${p.id}" ${p===current?'selected':''}>${esc(p.title)} · #${p.id}</option>`).join('')}</select><button data-action="list">Refresh</button></div>
   <p><b>${esc(current.client)}</b> &nbsp; ${esc(current.start_date||'No start date')} — ${esc(current.end_date||'No end date')}</p>
   <details><summary>Edit project dates</summary>
   <p>Sync covers today and the previous six days in India within these dates. Existing records stay visible. Imported data is shared with clients who have project access.</p>
   <form data-op="updateDates">
    <label>Start date<input type="date" name="start_date" required value="${esc(current.start_date)}"></label>
    <label>End date<input type="date" name="end_date" required min="${esc(current.start_date)}" value="${esc(current.end_date)}"></label>
    <button class="primary">Save dates</button>
   </form></details>
   <p>${esc(current.description)}</p>
   <form data-op="rename"><label>Client-facing title<input required maxlength="160" name="title" value="${esc(current.label||current.title)}"></label><button>Save title</button></form></section>
   <div class="columns"><section><h2>Instagram fanpages</h2>
   ${available.length?`<form data-op="assignPage"><label>From fanpage library<select required name="handle"><option value="">Choose a page</option>
    ${available.map(p=>`<option value="${esc(p.handle)}">@${esc(p.handle)} · ${p.connected?'Instagram':'Manual'}</option>`).join('')}</select></label>
    <button class="primary">Add to project</button></form>`:''}
   <p>Use the Facebook profile that manages this fanpage in Meta Business Suite. Select the matching Instagram account during login. Project clients can see imported metrics.</p>
   ${instagramReady?`<form data-op="instagramStart"><input name="handle" aria-label="Instagram account to authorize" required maxlength="31" placeholder="@username"><button class="primary">Connect Instagram</button></form>`:
    '<p role="note">Instagram login needs Meta app credentials and an HTTPS callback on the server. Manual reporting is available.</p>'}
   <details><summary>Add a page for manual reporting</summary>
   <form data-op="addPage"><input name="handle" aria-label="Instagram username" placeholder="@fanpage" required maxlength="31"><button class="primary">Add fanpage</button></form></details>
   ${links.map(p=>`<div class="line entry"><div>@${esc(p.handle)}<br><span>${p.manual?'Manual reporting':p.enabled?esc(p.status||'Awaiting sync'):'Available to connect'} ${p.checked?new Date(p.checked).toLocaleString():''}</span></div>
   ${p.enabled&&!p.manual?'<button data-action="instagramSync" data-handle="'+esc(p.handle)+'">Sync now</button>':''}
   ${p.oauth&&instagramReady?'<button data-action="instagramStart" data-handle="'+esc(p.handle)+'">Reconnect</button>':''}
   <button data-action="${p.enabled?'disconnect':'connect'}" data-handle="${esc(p.handle)}">${p.enabled?'Remove from project':'Connect'}</button></div>`).join('')||'<p>No fanpages yet.</p>'}
   </section><section><h2>Share project (${access.length})</h2>
   <p>Each Google account can view and export this project's reports. Share the client portal link after granting access.</p>
   <form data-op="grant"><input required type="email" aria-label="Google email" name="email" placeholder="client@example.com"><button class="primary">Grant access</button></form>
   <button data-action="copy">Copy client portal link</button>
   ${access.map(({email})=>`<div class="line entry"><span>${esc(email)}</span><button data-action="revoke" data-email="${esc(email)}">Revoke</button></div>`).join('')||'<p>Private · No client access yet.</p>'}
   </section></div>
   <section><div class="line"><h2>Fanpage performance</h2>
   <select aria-label="Performance period" id="admin-range">
    <option value="overall">Overall</option><option value="1">Today</option><option value="yesterday">Yesterday</option>
    <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="custom">Custom dates</option>
   </select></div>
   <div class="line custom-period" hidden>
    <label>From<input type="date" max="${today}" value="${from||period('7',today)[0]}" required></label>
    <label>To<input type="date" max="${today}" value="${to||today}" required></label>
   </div>
   <div class="performance-results"></div>
   ${links.some(p=>p.status?.startsWith('Partial'))?'<p role="note">Some Instagram metrics are unavailable. A dash means no value was reported. Earlier successful readings are retained. Check the fanpage status above for details.</p>':''}
   ${manual.length&&(!current.start_date||last>=current.start_date)?`<p>Enter totals for one day in India time. Followers are the total audience on that date.</p>
   <form data-op="save"><label>Instagram handle<select name="handle" required>${manual.map(p=>`<option value="${esc(p.handle)}">@${esc(p.handle)}</option>`).join('')}</select></label>
   <label>Date<input name="day" type="date" required min="${esc(current.start_date)}" max="${last}" value="${last}"></label>
   ${['Followers','Views','Likes','Comments'].map(k=>`<label>${k}<input type="number" min="0" required name="${k.toLowerCase()}"></label>`).join('')}
   <button class="primary">Save record</button></form>`:''}
   </section>`;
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
   const summary=summarize(records,links.filter(p=>p.enabled).map(p=>p.handle),first,lastDay);
   results.innerHTML=performanceTable(summary,esc,true);
   enableBreakdowns(results);
  }
  picker.onchange=start.onchange=end.onchange=draw;
  draw();
 }
 area.onchange=e=>{
  if(e.target.name==='start_date')e.target.form.elements.end_date.min=e.target.value;
  if(e.target.matches('select[aria-label="Project"]')){
   current=projects.find(p=>p.id===Number(e.target.value));
   update('list');
  }
 };
 area.onsubmit=e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target));
  if(e.target.dataset.op==='globalLogin')return update('instagramStart',{...data,campaign:null});
  if(e.target.dataset.op==='assignPage'&&!confirm('Share @'+data.handle+' metrics with clients of '+current.title+'?'))return;
  if(e.target.dataset.op==='instagramStart'&&!confirm('Save '+data.handle+' in the library and share insights with clients of '+current.title+'?'))return;
  if(e.target.dataset.op==='save'){
   for(const key of ['followers','views','likes','comments'])data[key]=Number(data[key]);
   data.handle=data.handle.trim().replace(/^@/,'').toLowerCase();
   if(records.some(r=>r.handle===data.handle&&r.day===data.day)&&!confirm('Replace the existing daily record?'))return;
  }
  update(e.target.dataset.op,data);
 };
 area.onclick=e=>{
  const {action,email,index,handle}=e.target.dataset;
  if(!action)return;
  if(action==='copy'){
   const url=location.origin+'/client';
   if(!navigator.clipboard){status.textContent=url;return}
   navigator.clipboard.writeText(url).then(()=>status.textContent='Client link copied.',()=>status.textContent=url);
   return;
  }
  if(action==='globalLogin'||action==='instagramStart'){
   if(confirm('Authorize @'+handle+' for the library and all projects using its connection?'))update('instagramStart',{handle,campaign:null});
   return;
  }
  if(action==='removeGlobal'&&!confirm('Remove @'+handle+' and its saved login from the library?'))return;
  if(action==='disconnect'&&!confirm('Stop reporting for @'+handle+'? Existing records remain visible. Other projects are unaffected.'))return;
  if(action==='remove'){
   const row=records[index];
   if(confirm('Remove this manual record?'))update(action,{handle:row.handle,day:row.day});
   return;
  }
  if(action==='revoke'&&!confirm('Revoke campaign access for '+email+'?'))return;
  if(action==='connect'&&!confirm('Share account metrics for @'+handle+' with clients of '+current.title+'?'))return;
  update(action,{email,handle});
 };
 update('projects');
}
