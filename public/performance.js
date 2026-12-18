export function period(range,today){
 const ago=n=>new Date(Date.parse(today)-n*86400000).toISOString().slice(0,10);
 if(range==='yesterday')return [ago(1),ago(1)];
 if(range==='overall')return ['',today];
 return [range==='month'?today.slice(0,8)+'01':ago(Number(range)-1),today];
}

const metrics=['followers','views','likes','comments'];
const labels=['Followers','Views','Likes','Comments'];
export function sum(rows,key){
 return rows.some(r=>r[key]!=null)?rows.reduce((n,r)=>n+Number(r[key]??0),0):null;
}
export function summarize(records,handles=[],from='',to='9999-12-31'){
 const grouped=new Map(handles.map(handle=>[handle,[]]));
 records.forEach((r,index)=>{
  if(r.day<from||r.day>to)return;
  if(!grouped.has(r.handle))grouped.set(r.handle,[]);
  grouped.get(r.handle).push({...r,index});
 });
 const pages=Array.from(grouped,([handle,rows])=>{
  rows.sort((a,b)=>b.day.localeCompare(a.day));
  const snapshot=rows.find(r=>r.followers!=null);
  return {handle,rows,followers:snapshot?.followers,asOf:snapshot?.day,
   views:sum(rows,'views'),likes:sum(rows,'likes'),comments:sum(rows,'comments')};
 }).sort((a,b)=>(b.views??-1)-(a.views??-1)||a.handle.localeCompare(b.handle));
 const totals=Object.fromEntries(metrics.map(k=>[k,sum(pages,k)]));
 if(pages.some(p=>p.followers==null))totals.followers=null;
 return {pages,totals};
}

const fmt=n=>n==null?'&mdash;':Number(n).toLocaleString('en-IN');
const date=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export function avatar(handle,photo,escape){
 const initials=handle.replace(/[._]/g,'').slice(0,2).toUpperCase()||'IG';
 const image=typeof photo==='string'&&photo.startsWith('https://')?
  `<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${escape(photo)}">`:'';
 return `<span class="avatar" aria-hidden="true">${escape(initials)}${image}</span>`;
}
export function loadAvatars(root){
 for(const image of root.querySelectorAll('.avatar img')){
  image.onload=()=>image.classList.add('loaded');
  if(image.complete&&image.naturalWidth)image.onload();
 }
}
export function performanceTable({pages,totals},escape,admin=false,tools=null,photos={}){
 if(!pages.length)return '<p>No fanpages for this period.</p>';
 const cells=(row,summary=false)=>metrics.map((key,i)=>`<td data-label="${labels[i]}">${fmt(row[key])}${summary&&i===0&&row.asOf?'<span>As of '+date(row.asOf)+'</span>':''}</td>`).join('');
 const headings=labels.map(label=>'<th scope="col">'+label+'</th>').join('');
 const rows=pages.map((p,i)=>{
  const name='@'+escape(p.handle);
  const label=avatar(p.handle,photos[p.handle],escape)+name;
  const days=p.rows.map(r=>`<tr><th scope="row">${date(r.day)}</th>${cells(r)}<td>${escape(r.source)} ${admin&&r.source==='Manual'?'<button type="button" data-index="'+r.index+'" data-action="remove">Remove</button>':''}</td></tr>`).join('');
  return `<tr class="page-summary"><th scope="row">${days?`<button type="button" class="page-toggle" aria-expanded="false" aria-controls="days-${i}">${label}</button>`:label}
   <span>${days?p.rows.length+' day'+(p.rows.length===1?'':'s')+' recorded':'No records'}</span>${tools?tools(p.handle):''}</th>${cells(p,true)}</tr>
   ${days?`<tr id="days-${i}" class="page-days" hidden><td colspan="5"><div class="scroll"><table aria-label="Daily breakdown for ${name}"><thead><tr><th>Date (IST)</th>${headings}<th>Source</th></tr></thead><tbody>${days}</tbody></table></div></td></tr>`:''}`;
 }).join('');
 return `<p>Choose a fanpage to see daily figures. Followers use the latest count in this period. Other totals include recorded activity only. A dash means unavailable.</p>
 <div class="scroll"><table class="performance"><thead><tr><th scope="col">Fanpage</th>${headings}</tr></thead>
 <tbody>${rows}</tbody><tfoot><tr><th scope="row">Total</th>${cells(totals)}</tr></tfoot></table></div>`;
}
export function enableBreakdowns(root){
 loadAvatars(root);
 for(const button of root.querySelectorAll('.page-toggle')){
  button.onclick=()=>{
   const row=root.querySelector('#'+button.getAttribute('aria-controls'));
   row.hidden=!row.hidden;
   button.setAttribute('aria-expanded',String(!row.hidden));
  };
 }
}
