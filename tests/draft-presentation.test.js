import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recoveryLabel} from '../admin/draft-review.js';
import {describeActivity,activityChanges} from '../admin/activity-display.js';
import {verifiedPublication} from '../admin/publication-presentation.js';
import {CatalogDrafts} from '../admin/catalog-drafts.js';
import {readFileSync} from 'node:fs';

const version=119, sequence=27;
const emptyCatalog={categories:[],products:[]};

test('recovery choices use dated descriptions instead of revision numbers',()=>{
  const label=recoveryLabel({source_version:version,event_version:118,snapshot_side:'before',source_action:'DRAFT_SAVE',recorded_at:'2026-11-15T10:50:30Z'});
  assert.match(label,/Draft before a saved change/);
  assert.match(label,/Nov 15, 2026/);
  assert.match(label,/PHT/);
  assert.doesNotMatch(label,/Draft\s+\d+/);
});

test('activity summary is reassuring while detailed activity retains version data',()=>{
  const row={action:'DRAFT_SAVE',version,actor_id:'owner-1',before_value:{},after_value:{}};
  const summary=describeActivity(row,{viewer:{id:'owner-1'}});
  assert.equal(summary.title,'Draft changes saved');
  assert.match(summary.summary,/not live until publication/);
  assert.doesNotMatch(summary.summary,/119/);
  const details=activityChanges(row);
  assert.ok(details.some(item=>item.after==='Draft 119'));
});

test('administrator-facing draft labels stay plain while internal identifiers remain available',()=>{
  const app=readFileSync(new URL('../admin/app.js',import.meta.url),'utf8');
  const dialogs=readFileSync(new URL('../admin/draft-dialogs.js',import.meta.url),'utf8');
  const promotions=readFileSync(new URL('../admin/promotions-page.js',import.meta.url),'utf8');
  assert.match(app,/Changes saved/);
  assert.match(app,/Saved as a draft\. These changes are not live until you publish\./);
  assert.match(app,/drafts\.version/);
  assert.match(dialogs,/draft-current','Current draft/);
  assert.match(dialogs,/dataset\.sourceVersion=String\(snapshot\.source_version\)/);
  assert.doesNotMatch(dialogs,/Draft \$\{snapshot\.source_version\}/);
  assert.match(dialogs,/Restore these saved draft changes\?/);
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
