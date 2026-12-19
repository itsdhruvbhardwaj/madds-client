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
export function summarizeReels(records,handles=[],from='',to='9999-12-31'){
 const {pages,totals}=summarize(records,handles,from,to);
 for(const page of pages)page.reels=page.rows.length;
 return {pages,totals:{reels:pages.reduce((n,p)=>n+p.reels,0),views:totals.views,likes:totals.likes,comments:totals.comments}};
}

const fmt=n=>n==null?'&mdash;':Number(n).toLocaleString('en-IN');
const date=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const readingTime=d=>d==='Publication'?d:d?new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' IST':'—';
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
export function performanceTable({pages,totals},escape,admin=false,tools=null,photos={},reelMode=false){
 if(!pages.length)return '<p>No fanpages for this period.</p>';
 const columns=reelMode?['reels','views','likes','comments']:metrics;
 const names=reelMode?['Reels','Views','Likes','Comments']:labels;
 const cells=row=>columns.map((key,i)=>`<td data-label="${names[i]}">${fmt(row[key])}</td>`).join('');
 const headings=names.map(label=>'<th scope="col">'+label+'</th>').join('');
 const rows=pages.map((p,i)=>{
  const name='@'+escape(p.handle);
  const label=avatar(p.handle,photos[p.handle],escape)+name;
  const id=(reelMode?'reels-':'days-')+i;
  const days=p.rows.map(r=>`<tr><th scope="row">${date(r.day)}</th>${cells(reelMode?{...r,reels:1}:r)}<td>${reelMode?`<a href="${escape(r.link)}" target="_blank" rel="noopener noreferrer">Open reel ↗</a>${r.coverage?`<span>${escape(r.coverage)} · ${escape(readingTime(r.baseline))} – ${escape(readingTime(r.updated))}</span>`:''}`:escape(r.source)} ${!reelMode&&admin&&r.source==='Manual'?'<button type="button" data-index="'+r.index+'" data-action="remove">Remove</button>':''}</td></tr>`).join('');
  return `<tr class="page-summary"><th scope="row">${days?`<button type="button" class="page-toggle" aria-expanded="false" aria-controls="${id}">${label}</button>`:label}
${tools?tools(p.handle):''}</th>${cells(p)}</tr>
   ${days?`<tr id="${id}" class="page-days" hidden><td colspan="5"><div class="scroll"><table aria-label="${reelMode?'Reels':'Daily breakdown'} for ${name}"><thead><tr><th>${reelMode?'Published':'Date'} (IST)</th>${headings}<th>${reelMode?'Post':'Source'}</th></tr></thead><tbody>${days}</tbody>${reelMode?`<tfoot><tr><th scope="row">Total</th>${cells(p)}<td></td></tr></tfoot>`:''}</table></div></td></tr>`:''}`;
 }).join('');
 return `<p>${reelMode?'Recorded gains across all reels, including older posts. Expand a fanpage to verify each reel and reading interval. A dash means insufficient readings. Totals cover available readings only.':'Choose a fanpage to see daily account-wide figures. Followers use the latest count in this period. Other totals include recorded activity only. A dash means unavailable.'}</p>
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
