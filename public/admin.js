const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function openAdmin(root,user){
 root.innerHTML=`<small>MADDS CLIENT / ADMIN</small>
 <div class="line"><h1>Client projects</h1><a href="/">Switch portal</a></div>
 <p>Signed in as ${esc(user.email)}</p>
 <p role="status"></p><div class="workspace"></div>`;
 const status=root.querySelector('[role=status]'),area=root.querySelector('.workspace');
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
   const created=action==='create';
   if(action==='projects'||created){
    const index=await api(action,data);
    projects=index.projects;
    current=created?projects.find(p=>p.id===index.campaign):projects[0];
    if(!current){status.textContent='';area.innerHTML=createForm(true);return}
    data={};
    action='list';
   }
   const result=await api(action,data);
   if(action==='rename')current.label=data.title.trim();
   records=result.rows;
   render(result);
   status.textContent=created?'Project created. Add fanpages, then share access.':action==='list'?'':action==='connect'?'Connected. The next scheduled sync will import this page.':'Changes saved.';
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
 function render({today,access,links}){
  const manual=links.filter(p=>p.manual&&p.enabled);
  const last=current.end_date&&current.end_date<today?current.end_date:today;
  area.innerHTML=`
   ${createForm()}
   <section><div class="line"><h2>Project</h2><select aria-label="Project">${projects.map(p=>`<option value="${p.id}" ${p===current?'selected':''}>${esc(p.title)} · #${p.id}</option>`).join('')}</select><button data-action="list">Refresh</button></div>
   <p><b>${esc(current.client)}</b> &nbsp; ${esc(current.start_date||'No start date')} — ${esc(current.end_date||'No end date')}</p>
   <p>${esc(current.description)}</p>
   <form data-op="rename"><label>Client-facing title<input required maxlength="160" name="title" value="${esc(current.label||current.title)}"></label><button>Save title</button></form></section>
   <div class="columns"><section><h2>Instagram fanpages</h2>
   <p>Add a handle for manual reporting or connect an authorized page below for six-hourly sync.</p>
   <form data-op="addPage"><input name="handle" aria-label="Instagram username" placeholder="@fanpage" required maxlength="31"><button class="primary">Add fanpage</button></form>
   ${links.map(p=>`<div class="line entry"><div>@${esc(p.handle)}<br><span>${p.manual?'Manual reporting':p.enabled?esc(p.status||'Awaiting sync'):'Available to connect'} ${p.checked?new Date(p.checked).toLocaleString():''}</span></div>
   <button data-action="${p.enabled?'disconnect':'connect'}" data-handle="${esc(p.handle)}">${p.manual?'Remove':p.enabled?'Disconnect':'Connect'}</button></div>`).join('')||'<p>No fanpages yet.</p>'}
   </section><section><h2>Share project (${access.length})</h2>
   <p>Each Google account can view and export this project's reports. Share the client portal link after granting access.</p>
   <form data-op="grant"><input required type="email" aria-label="Google email" name="email" placeholder="client@example.com"><button class="primary">Grant access</button></form>
   <button data-action="copy">Copy client portal link</button>
   ${access.map(({email})=>`<div class="line entry"><span>${esc(email)}</span><button data-action="revoke" data-email="${esc(email)}">Revoke</button></div>`).join('')||'<p>Private · No client access yet.</p>'}
   </section></div>
   <section><h2>Daily performance</h2>
   ${manual.length&&(!current.start_date||last>=current.start_date)?`<p>Enter totals for one day in India time. Followers are the total audience on that date.</p>
   <form data-op="save"><label>Instagram handle<select name="handle" required>${manual.map(p=>`<option value="${esc(p.handle)}">@${esc(p.handle)}</option>`).join('')}</select></label>
   <label>Date<input name="day" type="date" required min="${esc(current.start_date)}" max="${last}" value="${last}"></label>
   ${['Followers','Views','Likes','Comments'].map(k=>`<label>${k}<input type="number" min="0" required name="${k.toLowerCase()}"></label>`).join('')}
   <button class="primary">Save record</button></form>`:''}
   <div class="scroll"><table><thead><tr>${['Date','Page','Followers','Views','Likes','Comments','Source','Actions'].map(s=>'<th>'+s+'</th>').join('')}</tr></thead>
   <tbody>${records.map((r,i)=>`<tr>${['day','handle','followers','views','likes','comments','source'].map(k=>'<td>'+esc(r[k]??'—')+'</td>').join('')}<td>${r.source==='Manual'?'<button data-index="'+i+'" data-action="remove">Remove</button>':'—'}</td></tr>`).join('')}</tbody></table></div>
   ${records.length?'':'<p>No records yet.</p>'}</section>`;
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
  if(action==='disconnect'&&!confirm('Stop reporting for @'+handle+'? Existing records will remain visible.'))return;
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
