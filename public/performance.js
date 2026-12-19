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
export const reelScopeOptions='<option value="all">All reels</option><option value="latest">Latest reel</option><option value="latest5">Latest 5 reels</option>';
export function reelScopeNote(scope,unranked=[]){
 const description=scope==='latest'?'Newest reel per fanpage as of the end date.':scope==='latest5'?'Five newest reels per fanpage as of the end date.':'All reels, including older posts.';
 return description+(unranked.length?' Exact publication order is unavailable for '+unranked.length+' fanpage(s). Sync again to update it.':'');
}
export function chartSeries(gainDays,from,to){
 const days=new Map(gainDays.map(row=>[row.day,row.views]));
 const count=1+(Date.parse(to)-Date.parse(from))/86400000;
 const entries=count>366?[...days.entries()].sort(([a],[b])=>a.localeCompare(b)):Array.from({length:count},(_,i)=>{
  const day=new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10);
  return [day,days.get(day)??null];
 });
 const available=entries.filter(([,value])=>value!=null);
 const first=available[0]?.[0];
 const missing=count-available.length;
 const note=first?'First recorded reel view gains in this range: '+date(first)+'.'+(missing?' '+missing+' day'+(missing===1?'':'s')+' without measured view gains.':''):'No measured reel view gains in this range.';
 return {entries,note};
}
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
const readingDetails=(row,escape)=>row.coverage?`<details class="reading-details"><summary>Readings</summary><span>${escape(row.coverage)} · ${escape(readingTime(row.baseline))} – ${escape(readingTime(row.updated))}</span></details>`:'';
export function reelTable({reels,photos},totals,escape){
 const cells=row=>['views','likes','comments'].map(key=>`<td>${fmt(row[key])}</td>`).join('');
 if(!reels.length)return '<p>No reels for this selection.</p>';
 return `<div class="scroll"><table class="reel-table"><thead><tr><th scope="col">Fanpage / Reel</th><th scope="col">Views</th><th scope="col">Likes</th><th scope="col">Comments</th></tr></thead><tbody>${reels.map(row=>`<tr><th scope="row"><div class="page-identity">${avatar(row.handle,photos?.[row.handle],escape)}<span>@${escape(row.handle)}</span></div><div class="reel-meta">${date(row.day)} · <a href="${escape(row.link)}" target="_blank" rel="noopener noreferrer">Open reel ↗</a>${readingDetails(row,escape)}</div></th>${cells(row)}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total (${totals.reels} reels)</th>${cells(totals)}</tr></tfoot></table></div>`;
}
export function performanceTable({pages,totals},escape,admin=false,tools=null,photos={},reelMode=false){
 if(!pages.length)return '<p>No fanpages for this period.</p>';
 const columns=reelMode?['reels','views','likes','comments']:metrics;
 const names=reelMode?['Reels','Views','Likes','Comments']:labels;
 const cells=row=>columns.map((key,i)=>`<td data-label="${names[i]}">${fmt(row[key])}</td>`).join('');
 const headings=names.map(label=>'<th scope="col">'+label+'</th>').join('');
 const rows=pages.map((p,i)=>{
  const name='@'+escape(p.handle);
  const label=`<span class="page-identity">${avatar(p.handle,photos[p.handle],escape)}<span>${name}</span></span>`;
  const id=(reelMode?'reels-':'days-')+i;
  const days=p.rows.map(r=>reelMode?`<tr><th scope="row">${date(r.day)} <div class="reel-meta"><a href="${escape(r.link)}" target="_blank" rel="noopener noreferrer">Open reel ↗</a>${readingDetails(r,escape)}</div></th>${['views','likes','comments'].map(key=>`<td>${fmt(r[key])}</td>`).join('')}</tr>`:`<tr><th scope="row">${date(r.day)}</th>${cells(r)}<td>${escape(r.source)} ${admin&&r.source==='Manual'?'<button type="button" data-index="'+r.index+'" data-action="remove">Remove</button>':''}</td></tr>`).join('');
  return `<tr class="page-summary"><th scope="row">${days?`<button type="button" class="page-toggle" aria-expanded="false" aria-controls="${id}">${label}</button>`:label}
${tools?tools(p.handle):''}</th>${cells(p)}</tr>
   ${days?`<tr id="${id}" class="page-days" hidden><td colspan="5"><div class="scroll"><table aria-label="${reelMode?'Reels':'Daily breakdown'} for ${name}"><thead><tr><th>${reelMode?'Reel':'Date'} (IST)</th>${reelMode?'<th>Views</th><th>Likes</th><th>Comments</th>':headings+'<th>Source</th>'}</tr></thead><tbody>${days}</tbody>${reelMode?`<tfoot><tr><th scope="row">Total</th>${['views','likes','comments'].map(key=>`<td>${fmt(p[key])}</td>`).join('')}</tr></tfoot>`:''}</table></div></td></tr>`:''}`;
 }).join('');
 return `<p>${reelMode?'Recorded gains for selected reels. Expand a fanpage to verify individual reels. A dash means insufficient readings.':'Expand a fanpage for daily account insights. Followers use the latest count. A dash means unavailable.'}</p>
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
