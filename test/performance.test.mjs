import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarize,summarizeReels,period,performanceTable,reelTable,reelScopeOptions,chartSeries} from '../public/performance.js';

test('reel totals match individual reels across fanpages and exclude account Insights',()=>{
 const reels=[
  {handle:'fan',day:'2026-12-18',views:'1172',likes:89,comments:24,link:'https://www.instagram.com/reel/one/'},
  {handle:'fan',day:'2026-12-19',views:328,likes:11,comments:0,link:'https://www.instagram.com/reel/two/'},
  {handle:'other',day:'2026-12-19',views:null,likes:2,comments:1,link:'https://www.instagram.com/reel/three/'},
  {handle:'fan',day:'2026-12-17',views:5000,likes:200,comments:50,link:'https://www.instagram.com/reel/older/'}
 ];
 const summary=summarizeReels(reels,['fan','other','empty'],'2026-12-18','2026-12-19');
 assert.deepEqual(summary.totals,{reels:3,views:1500,likes:102,comments:25});
 assert.equal(summary.pages[0].views,1500);
 assert.equal(summary.pages.find(page=>page.handle==='other').views,null);
 assert.equal(summary.pages.find(page=>page.handle==='empty').reels,0);
 const html=performanceTable(summary,String,false,null,{},true);
 assert.match(html,/1,500/);
 assert.match(html,/1,172/);
 assert.match(html,/Open reel/);
 assert.doesNotMatch(html,/Followers|5,000/);
});

test('six daily records become two expandable fanpages without summing followers',()=>{
 const rows=[[33,21,3,0],[805,2,0,0],[32,1304,163,22],[null,40,0,0],[null,12,3,0],[null,82,1,0]]
  .map(([followers,views,likes,comments],i)=>({handle:i%2?'viralltushar':'tusharcoded',day:'2026-12-'+(18-Math.floor(i/2)),followers,views,likes,comments,source:i===3?'Manual':'Instagram'}));
 const summary=summarize(rows);
 assert.deepEqual(summary.totals,{followers:838,views:1461,likes:170,comments:22});
 assert.equal(summary.pages.length,2);
 assert.equal(summary.pages[0].views,1337);
 const range=period('yesterday','2026-12-18');
 const yesterday=summarize(rows,[],...range);
 assert.equal(yesterday.totals.views,1344);
 assert.equal(yesterday.totals.followers,null);
 assert.match(performanceTable(yesterday,String,true),/data-index="3"/);
 assert.doesNotMatch(performanceTable(yesterday,String),/Remove/);
 assert.deepEqual(period('7','2026-01-01'),['2025-12-26','2026-01-01']);
});
test('missing readings and zero counts stay distinct',()=>{
 const {totals}=summarize([{handle:'demo',day:'2026-12-17',views:null,likes:0,comments:null}]);
 assert.equal(totals.views,null);
 assert.equal(totals.likes,0);
});

test('every added account has management controls even before the first sync',()=>{
 const summary=summarize([],['first','second']);
 const admin=performanceTable(summary,String,true,h=>'Manage '+h);
 assert.match(admin,/Manage first/);
 assert.match(admin,/Manage second/);
 assert.doesNotMatch(performanceTable(summary,String),/Manage/);
});

test('fanpages show initials with an optional profile image',()=>{
 const summary=summarize([],['demo']);
 assert.match(performanceTable(summary,String),/>DE<\/span>/);
 assert.match(performanceTable(summary,String,false,null,{demo:'https://example.com/photo'}),/src="https:\/\/example.com\/photo"/);
});

test('individual reel table includes the page photo, linked reel, metrics, and matching totals',()=>{
 const reel={handle:'fan',media:'1',day:'2026-12-19',views:400,likes:12,comments:3,link:'https://www.instagram.com/reel/example/'};
 const report={reels:[reel],photos:{fan:'https://example.com/photo'}};
 const html=reelTable(report,summarizeReels(report.reels).totals,String);
 assert.match(html,/Fanpage \/ Reel/);
 assert.match(html,/@fan/);
 assert.match(html,/https:\/\/example.com\/photo/);
 assert.match(html,/Total \(1 reels\)/);
 assert.match(html,/<td>400<\/td>/);
});
test('reel scope excludes individual selection and chart distinguishes zero from missing history',()=>{
 assert.doesNotMatch(reelScopeOptions,/specific/i);
 assert.match(reelScopeOptions,/Latest 5 reels/);
 const data=chartSeries([{day:'2026-12-19',views:182},{day:'2026-12-20',views:0}],'2026-12-17','2026-12-20');
 assert.deepEqual(data.entries,[['2026-12-17',null],['2026-12-18',null],['2026-12-19',182],['2026-12-20',0]]);
 assert.match(data.note,/19 Dec 2026/);
 assert.match(data.note,/2 days without measured view gains/);
 assert.match(chartSeries([],'2026-12-01','2026-12-19').note,/No measured reel view gains/);
});
