import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dateTimeLabel,recoveryLabel} from '../admin/draft-review.js';
import {describeActivity,activityChanges} from '../admin/activity-display.js';
import {verifiedPublication} from '../admin/publication-presentation.js';
import {CatalogDrafts} from '../admin/catalog-drafts.js';
import {readFileSync} from 'node:fs';

const version=119, sequence=27;
const emptyCatalog={categories:[],products:[]};

test('draft timestamps use a consistent date-and-time label',()=>{
  assert.equal(dateTimeLabel('2026-12-04T12:30:00Z'),'Dec 4, 2026 — 8:30 PM');
  assert.equal(dateTimeLabel('invalid'),'Date unavailable');
});

test('recovery choices show only the recorded date and time',()=>{
  const label=recoveryLabel({source_version:version,event_version:118,snapshot_side:'before',source_action:'DRAFT_SAVE',recorded_at:'2026-11-15T10:50:30Z'});
  assert.equal(label,'Nov 15, 2026 — 6:50 PM');
  assert.doesNotMatch(label,/Draft|version|PHT|118/);
});

test('saved-draft activity shows only its date and time, not technical versions',()=>{
  const row={action:'DRAFT_SAVE',version,occurred_at:'2026-12-04T12:30:00Z',actor_id:'owner-1',before_value:{},after_value:{}};
  const summary=describeActivity(row,{viewer:{id:'owner-1'}});
  assert.equal(summary.title,'Saved: Dec 4, 2026 — 8:30 PM');
  assert.equal(summary.summary,'');
  assert.doesNotMatch(summary.title,/Draft|version|119/);
  const details=activityChanges(row);
  assert.ok(details.every(item=>!String(item.after||'').includes('Draft 119')));
});

test('administrator-facing draft labels stay plain while internal identifiers remain available',()=>{
  const app=readFileSync(new URL('../admin/app.js',import.meta.url),'utf8');
  const dialogs=readFileSync(new URL('../admin/draft-dialogs.js',import.meta.url),'utf8');
  const activity=readFileSync(new URL('../admin/activity-display.js',import.meta.url),'utf8');
  const activityChangesSource=readFileSync(new URL('../admin/activity-changes.js',import.meta.url),'utf8');
  const promotions=readFileSync(new URL('../admin/promotions-page.js',import.meta.url),'utf8');
  assert.match(app,/Saved: '\+dateTimeLabel\(savedAt/);
  assert.match(app,/recordDraftSavedAt\(\)/);
  assert.match(app,/drafts\.version/);
  assert.match(dialogs,/Recovery option: '\+recoveryLabel\(snapshot\)/);
  assert.match(dialogs,/Saved: '\+dateTimeLabel\(current\.recorded_at\)/);
  assert.match(dialogs,/dataset\.sourceVersion=String\(snapshot\.source_version\)/);
  assert.doesNotMatch(dialogs,/Draft \$\{snapshot\.source_version\}/);
  assert.match(activity,/dateTimeLabel\(row\.occurred_at\)/);
  assert.doesNotMatch(activityChangesSource,/Draft \$\{row\.source_version\}/);
  assert.match(promotions,/Compared with the live menu/);
  assert.match(promotions,/comparisonVersion/);
});

test('publication preview keeps version and published sequence checks',async()=>{
  const drafts={version,sequence,catalog:emptyCatalog,
    published:async()=>({sequence,digest:'a'.repeat(64),payload:emptyCatalog}),
    previewPublication:async()=>({version,sequence,digest:'b'.repeat(64),catalog:emptyCatalog,has_public_changes:false})};
  const result=await verifiedPublication(drafts);
  assert.equal(result.version,version);
  assert.equal(result.sequence,sequence);
  const stale={...drafts,previewPublication:async()=>({version:version-1,sequence,digest:'b'.repeat(64),catalog:emptyCatalog,has_public_changes:false})};
  await assert.rejects(()=>verifiedPublication(stale),/draft changed/i);
  const staleSequence={...drafts,published:async()=>({sequence:sequence-1,digest:'a'.repeat(64),payload:emptyCatalog})};
  await assert.rejects(()=>verifiedPublication(staleSequence),/draft changed/i);
});

test('recovery still submits the selected event and snapshot side unchanged',async()=>{
  const calls=[];
  const client={rpc:async(name,args)=>{
    calls.push(args);
    if(args.p_action==='read')return{data:{version:version+1,sequence,catalog:emptyCatalog}};
    return{data:{restored:true}};
  }};
  const drafts=new CatalogDrafts(client);
  drafts.editingEnabled=true;drafts.publishingEnabled=true;drafts.version=version;drafts.sequence=sequence;
  await drafts.restore({event_id:814,snapshot_side:'before',digest:'c'.repeat(64)});
  assert.deepEqual(calls[0],{p_action:'restore',p_expected:version,p_payload:{event_id:814,snapshot_side:'before',digest:'c'.repeat(64)}});
  assert.equal(drafts.version,version+1);
});
