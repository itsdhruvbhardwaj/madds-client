import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarize,period,performanceTable} from '../public/performance.js';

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
