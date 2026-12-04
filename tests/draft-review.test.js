import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalogChanges,oneStepRecovery,manilaDate,dateTimeLabel,recoveryLabel} from '../admin/draft-review.js';
import {describeActivity,activityChanges} from '../admin/activity-display.js';
import {verifiedPublication} from '../admin/publication-presentation.js';
import {CatalogDrafts} from '../admin/catalog-drafts.js';
const before = {products:[{id:'a',name:'Cheesy Rice',price_cents:2200,available:true,sort_order:26,variants:[],image_url:'x'},{id:'b',name:'Other',price_cents:5000}],categories:[{id:'c',name:'Rice',sort_order:4}]};
const after=structuredClone(before);after.products[0].price_cents=2100;
test('single price change has exactly one field difference',()=>{const c=catalogChanges(before,after);assert.equal(c.length,1);assert.deepEqual(c[0].fields,[{field:'price_cents',from:2200,to:2100}]);});
test('array ordering does not create false changes',()=>{const c=structuredClone(before);c.products.reverse();assert.deepEqual(catalogChanges(before,c),[]);});
test('added removed hidden images variants and categories appear',()=>{const c=structuredClone(before);c.products.shift();c.products.push({id:'n',name:'New',price_cents:3500});c.products[0].status='hidden';c.products[0].variants=[{name:'A',price_cents:3500}];c.products[0].image_url='new';c.categories[0].name='New Rice';const changes=catalogChanges(before,c);assert.equal(changes.length,4);assert.deepEqual(changes.map(x=>x.type),['Removed','Edited','Added','Edited']);});
test('empty or duplicate data fails closed',()=>{assert.deepEqual(catalogChanges(before,before),[]);assert.throws(()=>catalogChanges(before,{}),/unavailable/);assert.throws(()=>catalogChanges(before,{...before,products:[before.products[0],before.products[0]]}),/identities/);});
test('recovery offers only the immediately previous draft',()=>{const e=[{id:1,version:2,action:'DRAFT_SAVE',before_value:{},after_value:{}},{id:2,version:3,action:'DRAFT_SAVE',before_value:{},after_value:{}},{id:3,version:4,action:'DRAFT_RESTORE',before_value:{},after_value:{}},{id:4,version:5,action:'DRAFT_SAVE',before_value:{},after_value:{}}];assert.equal(oneStepRecovery(e,5).id,4);assert.equal(oneStepRecovery(e,4),null);});
test('Manila dates are formatted consistently',()=>{assert.match(manilaDate('2026-11-15T10:50:30+00:00'),/Nov/);assert.equal(manilaDate('invalid'),'Date unavailable');});
test('saved and recovery labels show only Manila date and time',()=>{
 assert.equal(dateTimeLabel('2026-12-04T12:30:00Z'),'Dec 4, 2026 — 8:30 PM');
 assert.equal(recoveryLabel({source_version:119,event_version:118,snapshot_side:'before',recorded_at:'2026-12-04T12:30:00Z'}),'Dec 4, 2026 — 8:30 PM');
 assert.equal(dateTimeLabel('invalid'),'Date unavailable');
});
test('saved draft activity hides technical versions from its visible label',()=>{
 const row={action:'DRAFT_SAVE',version:119,occurred_at:'2026-12-04T12:30:00Z',before_value:{version:118},after_value:{version:119}};
 const summary=describeActivity(row,{viewer:{id:'owner-1'}});
 assert.equal(summary.title,'Saved: Dec 4, 2026 — 8:30 PM');
 assert.equal(summary.summary,'');
 assert.doesNotMatch(summary.title,/Draft|version|119/);
 assert.ok(activityChanges(row).every(change=>!String(change.after||'').includes('119')));
});
test('publication preview still rejects stale draft versions and live sequences',async()=>{
 const version=119,sequence=27,catalog={categories:[],products:[]};
 const drafts={version,sequence,catalog,published:async()=>({sequence,digest:'a'.repeat(64),payload:catalog}),previewPublication:async()=>({version,sequence,digest:'b'.repeat(64),catalog,has_public_changes:false})};
 const result=await verifiedPublication(drafts);assert.equal(result.version,version);assert.equal(result.sequence,sequence);
 await assert.rejects(()=>verifiedPublication({...drafts,previewPublication:async()=>({version:version-1,sequence,digest:'b'.repeat(64),catalog,has_public_changes:false})}),/draft changed/i);
 await assert.rejects(()=>verifiedPublication({...drafts,published:async()=>({sequence:sequence-1,digest:'a'.repeat(64),payload:catalog})}),/draft changed/i);
});
test('recovery continues sending the original event, side and expected version',async()=>{
 const version=119,sequence=27,catalog={categories:[],products:[]},calls=[];
 const client={rpc:async(_name,args)=>{calls.push(args);if(args.p_action==='read')return{data:{version:version+1,sequence,catalog}};return{data:{restored:true}};}};
 const drafts=new CatalogDrafts(client);drafts.editingEnabled=true;drafts.publishingEnabled=true;drafts.version=version;drafts.sequence=sequence;
 await drafts.restore({event_id:814,snapshot_side:'before',digest:'c'.repeat(64)});
 assert.deepEqual(calls[0],{p_action:'restore',p_expected:version,p_payload:{event_id:814,snapshot_side:'before',digest:'c'.repeat(64)}});
 assert.equal(drafts.version,version+1);
});
