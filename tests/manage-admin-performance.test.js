import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {loadAdminPageData} from '../admin/manage-admin-load.js';

const delay=(ms,value,fail=false)=>new Promise((resolve,reject)=>setTimeout(()=>fail?reject(new Error('mock request failed')):resolve(value),ms));
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];

test('Manage Admin keeps authorization before page data and exposes skeleton before loading completes',async()=>{
  const source=await readFile(new URL('../admin/app.js',import.meta.url),'utf8');
  const start=source.indexOf('async function manageAdmins(');
  const end=source.indexOf('\nfunction inviteAdmin()',start);
  const route=source.slice(start,end);
  assert.ok(route.indexOf('Only an active Owner')<route.indexOf('loadAdminPageData('));
  assert.ok(route.indexOf("main.append(seats,list,activity)")<route.indexOf('loadAdminPageData('));
  assert.match(route,/onRosterError:showRosterError/);
  assert.match(route,/onActivityError:showActivityError/);
  assert.match(route,/onRoster:data=>\{\s*if\(!isCurrent\(\)\)return;/);
  assert.match(route,/onActivity:rows=>\{if\(!isCurrent\(\)\)return;/);
  assert.match(route,/onRoster:callbacks\.onRoster/);
  assert.match(route,/onActivity:callbacks\.onActivity/);
  assert.match(route,/const loadActivity=async\(\)=>result\(await client\.from\("admin_audit_logs"\)/);
  assert.match(source,/ensureAccess\(route==='admins'\)/);
  const css=await readFile(new URL('../admin/admin.css',import.meta.url),'utf8');
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.admin-skeleton\{animation:none/);
});

test('roster and activity reads start independently and failures stay section-local',async()=>{
  const started=[];let rosterError,activityError,rosterValue,activityValue;
  await loadAdminPageData({
    loadRoster:()=>{started.push('roster');return delay(12,{members:[]});},
    loadActivity:()=>{started.push('activity');return delay(4,null,true);},
    onRoster:value=>{rosterValue=value;},onActivity:value=>{activityValue=value;},
    onRosterError:error=>{rosterError=error;},onActivityError:error=>{activityError=error;}
  });
  assert.deepEqual(started,['roster','activity']);
  assert.deepEqual(rosterValue,{members:[]});
  assert.equal(activityValue,undefined);
  assert.equal(rosterError,undefined);
  assert.match(activityError.message,/mock request failed/);
});

test('three comparable mock runs: roster is not held behind the slower activity read',async()=>{
  const baselineRoster=[],baselineFull=[],optimizedRoster=[],optimizedFull=[];
  for(let run=0;run<3;run++){
    let mark=performance.now();
    await delay(45,{members:[]});
    baselineRoster.push(performance.now()-mark);
    await delay(75,[]);
    baselineFull.push(performance.now()-mark);

    mark=performance.now();
    await loadAdminPageData({
      loadRoster:()=>delay(45,{members:[]}),loadActivity:()=>delay(75,[]),
      onRoster:()=>optimizedRoster.push(performance.now()-mark),
      onActivity:()=>optimizedFull.push(performance.now()-mark)
    });
  }
  const beforeUseful=median(baselineFull),afterRoster=median(optimizedRoster),beforeRoster=median(baselineRoster),afterFull=median(optimizedFull);
  console.log(`Manage Admin mock timings (ms, median of 3): roster-before=${beforeRoster.toFixed(1)}, old-content-visible=${beforeUseful.toFixed(1)}, optimized-roster=${afterRoster.toFixed(1)}, optimized-all-sections=${afterFull.toFixed(1)}`);
  assert.ok(afterRoster<beforeUseful-35);
  assert.ok(afterFull<beforeUseful-35);
});
