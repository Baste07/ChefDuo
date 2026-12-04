import {verifiedPublication,publicationCards,hiddenContent,itemCount} from './publication-presentation.js';
import {icon} from './icons.js';
import{spiceLabel}from'../spice-level.js';
import{confirmAction as decision}from'./ui-feedback.js';
import {catalogChanges,publicationReview,manilaDate} from './draft-review.js';
import {labelSummary} from './promotions.js';

const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const control=(text,run,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',async event=>{if(b.disabled)return;try{await run(event);}catch(error){const status=b.closest('dialog')?.querySelector('.draft-dialog-status');if(status){status.setAttribute('role','alert');status.textContent=safeError(error);}}});return b;};
const textValue=v=>v===null||v===undefined?'None':String(v);
const visibility=v=>({published:'Shown',hidden:'Hidden',archived:'Archived'})[v]||textValue(v);
const price=v=>Number.isSafeInteger(v)?new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(v/100):'Price options';
let pendingRecovery=false;
let pendingDeletion=false;
function resolvedReview(published,draft,visible){const review=publicationReview(published,draft);if(!visible||!Array.isArray(visible.categories)||!Array.isArray(visible.products))throw Error('Incomplete publication comparison.');review.visible=visible;review.changes=catalogChanges(published,visible);return review;}
function appendUnpublished(container,unpublished){
 const count=Object.values(unpublished).reduce((n,rows)=>n+rows.length,0);if(!count)return;
 const section=el('details','draft-unpublished'),heading=el('summary','','Not on your live menu');heading.append(el('span','draft-count',String(count)));const list=el('ul');
 for(const[kind,rows]of Object.entries(unpublished))for(const item of rows){const label=item.status==='archived'?'Archived':item.status==='hidden'?'Hidden':item.available===false?'Unavailable':'Not live';list.append(el('li','',`${label} ${kind==='products'?'product':'category'}: ${item.name}`));}section.append(heading,list);container.append(section);
}
function fieldText(field,before,after){
 const {from,to}=field;const arrow=(label,a,b)=>`${label}: ${a} → ${b}`;
 if(field.field==='spice_level')return arrow('Spice level',spiceLabel(from),spiceLabel(to));
 if(field.field==='promotions')return arrow('Labels',labelSummary(from),labelSummary(to));
 if(field.field==='price_cents')return arrow('Price',price(from),price(to));
 if(field.field==='status')return arrow('Visibility',visibility(from),visibility(to));
 if(field.field==='available')return arrow('Availability',from===false?'Unavailable':'Available',to===false?'Unavailable':'Available');
 if(field.field==='category_id'){const name=(c,id)=>c.categories.find(x=>x.id===id)?.name||'Previous category';return arrow('Category',name(before,from),name(after,to));}
 if(field.field==='name')return arrow('Name',textValue(from),textValue(to));
 if(field.field==='sort_order')return arrow('Position',Number(from)+1,Number(to)+1);
 return({variants:'Price options updated',image_url:'Photo updated',image_path:'Photo updated',description:'Description updated',flavors:'Flavours and sauces updated',featured_order:'Featured placement updated',slug:'Category link updated',legacy_key:'Product reference updated'})[field.field]||'Details updated';
}
function changeList(changes,before,after){
 const list=el('ul','draft-change-list');
 for(const c of changes){const row=el('li','draft-change');const title=el('div','draft-change-title');const kind=c.type==='Edited'?'Updated':c.type;
  title.append(el('span','draft-change-badge '+kind.toLowerCase(),kind),el('strong','',c.name));row.append(title,el('span','draft-item-kind',c.section==='products'?'Product':'Category'));
  const lines=[...new Set(c.fields.map(f=>fieldText(f,before,after)))];if(lines.length){const fields=el('ul','draft-field-list');for(const line of lines)fields.append(el('li','',line));row.append(fields);}list.append(row);
 }return list;
}
function frame(modal,title,subtitle,current){
 const {d,f}=modal(title);d.classList.add('draft-dialog');f.classList.add('draft-dialog-form');f.addEventListener('submit',event=>event.preventDefault());const h=f.querySelector('h2');const header=el('header','draft-dialog-header'),intro=el('div');intro.append(h,el('p','muted',subtitle));header.append(intro,el('span','draft-current',`Current: Draft ${current}`));
 const body=el('div','draft-dialog-body'),footer=el('footer','draft-dialog-footer');f.replaceChildren(header,body,footer);const status=el('p','draft-dialog-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');body.append(status);return{d,f,h,header,body,footer,status};
}
function safeError(error){
 if(/archive.*before|not archived/i.test(error.message))return 'This draft would remove an item that must be archived first.';
 if(/conflict|stale|changed|refresh/i.test(error.message))return 'The draft changed. Close this window and reload before trying again.';
 return error.message||'This draft could not be reviewed. Choose another version or reload.';
}

export async function openPublicationReview({drafts,guard,modal,onCommitted,onDraftChanged=async()=>{},notify,onStateChange=()=>{}}){
 guard();let version=drafts.version,sequence=drafts.sequence,catalog=structuredClone(drafts.catalog),review=null;
 const previous=document.activeElement,ui=frame(modal,'Review changes','Review your updates before publishing to your live menu.',version);
 ui.d.classList.add('publication-review-dialog');ui.header.querySelector('.draft-current')?.remove();ui.header.firstChild.className='publication-header-copy';const mark=el('span','publication-header-icon');mark.append(icon('file-pen',24));ui.header.prepend(mark);
 let busy=false,locked=false;const originalClose=ui.d.close.bind(ui.d);ui.d.close=(...args)=>{if(!busy)originalClose(...args);};
 const close=control('Close',()=>ui.d.close()),closeIcon=control('',()=>ui.d.close(),'publication-close');closeIcon.append(icon('x',20));closeIcon.setAttribute('aria-label','Close review changes');ui.header.append(closeIcon);
 ui.d.addEventListener('close',()=>{if(!previous?.isConnected)document.querySelector('[data-review-changes]')?.focus({preventScroll:true});},{once:true});
 function controls(){close.disabled=closeIcon.disabled=busy;publish.disabled=busy||locked||!review?.changes.length||!drafts.publishingEnabled;refresh.disabled=busy;for(const button of ui.body.querySelectorAll('[data-undo-item]'))button.disabled=busy||locked;ui.d.toggleAttribute('aria-busy',busy);if(busy)ui.d.setAttribute('aria-busy','true');}
 const refresh=control('Refresh preview',async()=>{if(busy)return;busy=true;controls();try{guard();await drafts.read();await onDraftChanged();await load();notify('Preview refreshed. Check the current draft before continuing.');}catch{locked=true;ui.status.setAttribute('role','alert');ui.status.textContent='The current draft could not be verified. Reload before continuing.';}finally{busy=false;controls();closeIcon.focus();}},'publication-refresh');refresh.hidden=true;
 async function undo(change){
  if(busy||locked)return;try{guard();}catch{locked=true;refresh.hidden=false;ui.status.setAttribute('role','alert');ui.status.textContent='Your access must be checked. Reload or sign in before Undo.';controls();closeIcon.focus();return;}const id=change.after?.id||change.before?.id,kind=change.section;
  if(drafts.version!==version||drafts.sequence!==sequence){locked=true;refresh.hidden=false;ui.status.textContent='This preview is out of date. Refresh preview before Undo.';controls();return;}
  busy=true;controls();let attempted=false,confirmed=false;
  try{
   const message=`Undo pending customer-visible changes to this ${kind==='products'?'product':'category'}: “${change.name}”? This restores the item to its last published state without publishing anything.`+(change.type==='Added'?' This item has never been published and will remain hidden in your draft; its images and history are preserved.':'');
   if(!await decision({title:'Undo changes to '+change.name+'?',message,confirm:'Undo changes',cancel:'Cancel'}))return;
   guard();if(drafts.version!==version||drafts.sequence!==sequence)throw Object.assign(Error('Stale preview'),{code:'40001'});
   attempted=true;ui.status.textContent='Undoing item changes…';
   for(const button of ui.body.querySelectorAll('[data-undo-item]'))if(button.dataset.undoItem===id)button.lastChild.textContent='Undoing…';
   const result=await drafts.undoItem(kind,id,{version,sequence,publishedDigest:review.publishedDigest,reviewDigest:review.publicDigest});
   confirmed=true;await onDraftChanged();await load();ui.status.textContent=result.no_op?'No pending changes were undone. The current preview is shown.':'Item changes undone in your draft. Nothing was published.';notify(ui.status.textContent);
  }catch(error){
   locked=true;refresh.hidden=false;ui.status.setAttribute('role','alert');
   ui.status.textContent=confirmed?'Undo was saved, but the refreshed preview could not be verified. Refresh preview before continuing.':error.code==='40001'?'This preview is out of date. Refresh preview before another attempt.':error.code==='42501'?'Undo is blocked by an item, image or category dependency safeguard. Resolve the conflict, then refresh the preview.':attempted?'Undo was not confirmed. Refresh preview to check the current draft before trying again.':'Undo could not start. Refresh the preview before continuing.';
  }finally{busy=false;controls();if(attempted||locked)closeIcon.focus();else [...ui.body.querySelectorAll('[data-undo-item]')].find(button=>button.dataset.undoItem===id)?.focus();}
 }
 const publish=control('Publish changes',async()=>{
  if(publish.disabled||busy||locked)return;guard();if(drafts.version!==version||drafts.sequence!==sequence){locked=true;refresh.hidden=false;ui.status.textContent='The draft changed. Refresh the preview before publishing.';controls();return;}
  busy=true;controls();
  try{
   if(!await decision({title:'Publish menu changes?',message:'Customers will see the changes in this review on your live menu.',confirm:'Publish changes',cancel:'Keep reviewing'}))return;
   guard();if(drafts.version!==version||drafts.sequence!==sequence)throw Error('The draft changed.');
   publish.textContent='Publishing…';onStateChange('publishing');await drafts.publish();await onCommitted();busy=false;ui.d.close();notify('Menu changes published.');
  }catch{locked=true;refresh.hidden=false;onStateChange('error');ui.status.setAttribute('role','alert');ui.status.textContent='Publication was not confirmed. Refresh preview and check your live menu before trying again.';publish.textContent='Publish changes';}
  finally{busy=false;controls();}
 },'primary');publish.disabled=true;
 const actions=el('div','publication-footer-actions');actions.append(refresh,close,publish);ui.footer.append(el('p','publication-footer-copy','Your changes become visible to customers only after publication.'),actions);ui.status.textContent='Checking your menu…';closeIcon.focus();
 ui.d.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const controls=[...ui.d.querySelectorAll('button,[href],input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')].filter(n=>!n.disabled&&n.getClientRects().length);if(!controls.length)return;const first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}});
 async function load(){
  version=drafts.version;sequence=drafts.sequence;catalog=structuredClone(drafts.catalog);
  review=await verifiedPublication(drafts,{version,sequence,catalog});if(!ui.d.open)return;
  locked=false;refresh.hidden=true;ui.status.removeAttribute('role');ui.status.setAttribute('role','status');ui.status.textContent='';ui.body.replaceChildren(ui.status);
  const summary=el('section','publication-summary');summary.append(el('h3','',itemCount(review.changes.length)),el('p','',review.changes.length?'Only the customer-visible changes below will be published.':'Your saved public menu matches what customers can see.'));ui.body.append(summary);
  if(review.changes.length)ui.body.append(publicationCards(review.changes,review.published,review.visible,catalog,{onUndo:undo,canUndo:change=>drafts.editingEnabled&&(change.section!=='categories'||drafts.categoryEditing)&&(change.type!=='Edited'||change.fields.some(f=>['name','description','category_id','price_cents','variants','flavors','image_url','image_path','status','available','sort_order','featured_order','promotions','spice_level'].includes(f.field)))}));
  const hidden=hiddenContent(review.unpublished);if(hidden)ui.body.append(hidden);
  if(!drafts.publishingEnabled&&review.changes.length)ui.status.textContent='Publishing is currently paused.';controls();
 }
 try{await load();}catch(error){locked=true;refresh.hidden=false;ui.status.setAttribute('role','alert');ui.status.textContent=safeError(error);controls();}
 return ui;
}

export async function openDraftHistory({drafts,guard,modal,onCommitted,notify}){
 guard();if(pendingRecovery)throw Error('Reload to check the current draft before restoring again.');const version=drafts.version,sequence=drafts.sequence,catalog=structuredClone(drafts.catalog);const ui=frame(modal,'Draft history','Choose an earlier draft to review.',version);
 ui.d.classList.add('draft-history-dialog');
 const canPublish=drafts.publishingEnabled===true;
 const cancel=control('Cancel',()=>ui.d.close()),restore=control(canPublish?'Restore & Publish':'Restore draft',()=>confirm(canPublish));restore.className='primary';restore.disabled=true;ui.footer.append(cancel,restore);ui.status.textContent='Loading saved drafts…';
 const draftOnly=control('Restore draft only',()=>confirm(false),'draft-only-action');draftOnly.disabled=true;
 let chosen=null,reviewed=null,request=0,attempted=false,confirming=false,choices=[];
 const layout=el('div','draft-history-layout'),chooser=el('section','draft-history-chooser'),review=el('section','draft-history-review');review.setAttribute('aria-label','Changes if restored');review.setAttribute('aria-live','polite');const confirmPanel=el('section','draft-confirm-panel');confirmPanel.hidden=true;
 const returnToReview=()=>{confirming=false;confirmPanel.hidden=true;layout.hidden=false;ui.h.textContent='Draft history';ui.footer.replaceChildren(cancel,restore);restore.focus();};
 const confirm=publishMode=>{
  if(!reviewed||attempted||(publishMode?restore.disabled:draftOnly.disabled))return;guard();if(drafts.version!==version){ui.status.textContent='The draft changed. Reload before restoring.';restore.disabled=true;draftOnly.disabled=true;return;}
  const confirmedSnapshot=reviewed;confirming=true;layout.hidden=true;confirmPanel.hidden=false;ui.h.textContent=`Restore Draft ${confirmedSnapshot.source_version}?`;
  confirmPanel.replaceChildren(el('p','',publishMode?(confirmedSnapshot.has_public_changes?'This will replace your live menu with the selected version.':'Your live menu already matches this version. Your draft will be restored without creating another publication.'):'This will create a new draft using the selected version. Your live menu will not change.'));
  if(publishMode){const publicReview=resolvedReview(confirmedSnapshot.published_catalog,confirmedSnapshot.catalog,confirmedSnapshot.public_catalog);if(publicReview.changes.length){confirmPanel.append(el('h3','','Changes to your live menu'),changeList(publicReview.changes,confirmedSnapshot.published_catalog,publicReview.visible));}appendUnpublished(confirmPanel,publicReview.unpublished);}
  const draftChanges=catalogChanges(catalog,confirmedSnapshot.catalog);if(draftChanges.length){const extra=el('details','draft-unpublished');extra.append(el('summary','','Draft changes'),changeList(draftChanges,catalog,confirmedSnapshot.catalog));confirmPanel.append(extra);}
  const back=control('Cancel',returnToReview),accept=control(publishMode?'Restore & Publish':'Restore draft',async event=>{
   if(event.detail>1||attempted||!confirming||!reviewed||reviewed!==confirmedSnapshot)return;
   try{guard();if(drafts.version!==version||drafts.sequence!==sequence)throw Error('The draft changed. Reload before restoring.');}
   catch(error){ui.status.textContent=safeError(error);returnToReview();restore.disabled=true;return;}
   attempted=true;pendingRecovery=true;accept.disabled=true;back.disabled=true;cancel.disabled=true;for(const radio of choices)radio.disabled=true;ui.d.setAttribute('aria-busy','true');accept.textContent='Restoring…';
   try{let message;if(publishMode){const result=await drafts.restoreAndPublish(confirmedSnapshot);message=result.published?'Menu restored and published.':result.restored?'Draft restored. Your live menu already matches this version.':'Nothing changed. No new publication was needed.';}else{await drafts.restore(confirmedSnapshot);if(drafts.version!==version+1)throw Error('The resulting draft must be checked before continuing.');message='Draft restored. Your live menu is unchanged.';}await onCommitted();pendingRecovery=false;ui.d.close();notify(message);}
   catch(error){confirming=false;layout.hidden=false;confirmPanel.hidden=true;ui.h.textContent='Draft history';ui.footer.replaceChildren(control('Close',()=>ui.d.close()),restore);restore.disabled=true;draftOnly.disabled=true;restore.textContent='Check current draft';ui.status.setAttribute('role','alert');ui.status.textContent=safeError(error)+' The operation was not confirmed. Reload to check the draft and live menu before trying again.';}
   finally{ui.d.removeAttribute('aria-busy');}
  },'primary');ui.footer.replaceChildren(back,accept);back.focus();
 };
 const show=async snapshot=>{
  if(attempted)return;chosen=snapshot;reviewed=null;restore.disabled=true;draftOnly.disabled=true;const token=++request;review.replaceChildren(el('h3','',`Selected: Draft ${snapshot.source_version}`),el('p','muted','Loading changes…'));ui.status.textContent='';
  try{const result=await(canPublish?drafts.previewRestoreAndPublish(snapshot):drafts.previewRecovery(snapshot));if(token!==request||!ui.d.open)return;
   if(result.version!==version||drafts.version!==version||result.sequence!==sequence||result.event_id!==snapshot.event_id||result.snapshot_side!==snapshot.snapshot_side||result.digest!==snapshot.digest)throw Error('The draft changed. Reload before restoring.');
   const changes=catalogChanges(catalog,result.catalog);reviewed=result;review.replaceChildren(el('h3','',`Selected: Draft ${result.source_version}`),el('p','muted',manilaDate(result.recorded_at)));
   if(canPublish){const publicReview=resolvedReview(result.published_catalog,result.catalog,result.public_catalog);if(Boolean(publicReview.changes.length)!==result.has_public_changes)throw Error('The public comparison changed. Reload before restoring.');review.append(el('h3','','Changes to your live menu'));if(publicReview.changes.length)review.append(changeList(publicReview.changes,result.published_catalog,publicReview.visible));else review.append(el('p','muted','Your live menu already matches this version. No new publication is needed.'));appendUnpublished(review,publicReview.unpublished);const extra=el('details','draft-unpublished');extra.append(el('summary','','Changes to your draft'),changeList(changes,catalog,result.catalog));review.append(extra);}else{review.append(el('h3','','Changes if restored'),changeList(changes,catalog,result.catalog));}
   restore.disabled=!changes.length&&!result.has_public_changes;draftOnly.disabled=!changes.length;if(canPublish)review.append(draftOnly);
  }catch(error){if(token===request){review.replaceChildren(el('p','error',safeError(error)));reviewed=null;restore.disabled=true;draftOnly.disabled=true;}}
 };
 try{
  const data=await drafts.recoveryOptions();if(!ui.d.open)return ui;if(data.version!==version||drafts.version!==version||data.sequence!==sequence)throw Error('The draft changed. Reload before reviewing.');ui.status.textContent='';
  if(!Array.isArray(data.options)||!data.options.length){ui.body.append(el('p','muted','No earlier saved draft with different contents is available.'));return ui;}
  chooser.append(el('h3','','Choose a saved draft'));const search=el('input','draft-history-search');search.type='search';search.placeholder='Draft number or date';search.setAttribute('aria-label','Search saved drafts by number or date');chooser.append(search);const list=el('fieldset','draft-history-options'),legend=el('legend','sr-only','Choose a saved draft');list.append(legend);const group='draft-history-'+crypto.randomUUID();const rows=[];
  for(const[index,snapshot]of data.options.entries()){const label=el('label','draft-history-option'),radio=el('input');radio.type='radio';radio.name=group;radio.value=String(index);radio.dataset.sourceVersion=String(snapshot.source_version);const text=el('span'),date=manilaDate(snapshot.recorded_at);text.append(el('strong','',`Draft ${snapshot.source_version}`),el('small','',`${snapshot.snapshot_side==='before'?'Recorded':snapshot.source_action==='DRAFT_RESTORE'?'Restored':'Saved'} ${date}`));if(snapshot.snapshot_side==='before')text.append(el('small','',`Before Draft ${snapshot.event_version}`));label.append(radio,text);radio.addEventListener('change',()=>{if(radio.checked)show(snapshot);});choices.push(radio);rows.push({label,version:snapshot.source_version,date:`${date} ${snapshot.recorded_at.slice(0,10)}`.toLowerCase()});list.append(label);}
  const empty=el('p','muted','No saved drafts match your search.'),resultCount=el('p','muted');resultCount.setAttribute('role','status');empty.hidden=true;chooser.append(list,empty,resultCount);
  const clearSelection=()=>{++request;chosen=null;reviewed=null;restore.disabled=true;draftOnly.disabled=true;for(const radio of choices)radio.checked=false;review.replaceChildren(el('h3','','No draft selected'),el('p','muted','Select a saved draft to review its changes.'));};
  search.addEventListener('input',()=>{if(attempted)return;clearSelection();const value=search.value.trim().toLowerCase(),number=value.match(/^(?:draft\s*)?(\d+)$/);for(const row of rows)row.label.hidden=value!==''&&(number?row.version!==Number(number[1]):!row.date.includes(value));const count=rows.filter(row=>!row.label.hidden).length;empty.hidden=count!==0;resultCount.textContent=value?`${count} ${count===1?'result':'results'} · Choose a draft to review`:'';});
  layout.append(chooser,review);ui.body.append(layout,confirmPanel);clearSelection();
 }catch(error){ui.status.setAttribute('role','alert');ui.status.textContent=safeError(error);}
 return ui;
}

export async function openDeleteConfirmation({drafts,guard,modal,table,item,onCommitted,notify}){
 guard();if(pendingDeletion)throw Error('Reload to check the draft before deleting another item.');const version=drafts.version,sequence=drafts.sequence;
 const category=table==='menu_categories',kind=category?'category':'product';
 const current=(category?drafts.catalog.categories:drafts.catalog.products).find(x=>x.id===item.id);if(!current||current.name!==item.name)throw Error('The item changed. Reload before deleting.');
 const ui=frame(modal,`Delete ${item.name}?`,`This will remove the ${kind} from your draft. Your live menu won't change until you publish.`,version);
 const count=category?drafts.catalog.products.filter(x=>x.category_id===item.id).length:0;
 if(count)ui.body.append(el('p','error',`This category contains ${count} ${count===1?'product':'products'}. Use Products to move them to another category before deleting it.`));
 const label=el('label','',`Type ${item.name} to confirm.`),input=el('input');input.type='text';input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocapitalize','off');input.disabled=count>0;label.append(input);ui.body.append(label);
 let attempted=false;const cancel=control('Cancel',()=>ui.d.close()),action=control(`Delete ${kind}`,async()=>{
  if(action.disabled||attempted||input.value!==item.name)return;guard();if(drafts.version!==version||drafts.sequence!==sequence)throw Error('The draft changed. Reload before deleting.');
  attempted=true;pendingDeletion=true;action.disabled=true;cancel.disabled=true;input.disabled=true;action.textContent='Deleting…';ui.d.setAttribute('aria-busy','true');
  try{await drafts.remove(table,item,input.value,version);await onCommitted();pendingDeletion=false;ui.d.close();notify(`${category?'Category':'Product'} deleted from draft. Publish when you are ready.`);}
  catch(error){ui.status.setAttribute('role','alert');ui.status.textContent=safeError(error)+' Deletion was not confirmed. Reload to check the draft before trying again.';ui.footer.replaceChildren(control('Close',()=>ui.d.close()),action);action.textContent='Check current draft';}
  finally{ui.d.removeAttribute('aria-busy');}
 },'primary danger draft-delete-action');action.disabled=true;input.addEventListener('input',()=>{action.disabled=attempted||count>0||input.value!==item.name;});ui.footer.append(cancel,action);if(!count)input.focus();else cancel.focus();return ui;
}
