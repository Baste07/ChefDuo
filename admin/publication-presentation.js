import {catalogChanges,publicationReview,manilaDate} from './draft-review.js';
import {LABELS} from './promotions.js';
import {spiceBadge} from '../spice-level.js';
import {icon} from './icons.js';

const el=(tag,cls='',text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const money=v=>Number.isSafeInteger(v)?new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(v/100):'No base price';
const visibility=v=>({published:'Shown',hidden:'Hidden',archived:'Archived'})[v]||'Not specified';
export const itemCount=n=>n===1?'1 item to update':n?`${n} menu items will change`:'No changes to publish';

// Display only: retain the same authoritative server projection and exact version guards.
export async function verifiedPublication(drafts,{version=drafts.version,sequence=drafts.sequence,catalog=structuredClone(drafts.catalog)}={}){
 const [published,plan]=await Promise.all([drafts.published({allowUnavailable:true}),drafts.previewPublication()]);
 if(published.sequence!==sequence||plan.version!==version||plan.sequence!==sequence||drafts.version!==version||drafts.sequence!==sequence)throw Error('The draft changed. Reload before reviewing.');
 if(!plan.catalog||!Array.isArray(plan.catalog.categories)||!Array.isArray(plan.catalog.products))throw Error('Incomplete publication comparison.');
 const review=publicationReview(published.payload,catalog);
 review.visible=plan.catalog;review.changes=catalogChanges(published.payload,plan.catalog);
 if(plan.has_public_changes!==Boolean(review.changes.length))throw Error('The public comparison changed. Reload before publishing.');
 return{...review,published:published.payload,publishedDigest:published.digest,publicDigest:plan.digest,version,sequence};
}

const labels={name:'Name',price_cents:'Price',category_id:'Category',description:'Description',image:'Photograph',status:'Visibility',available:'Availability',sort_order:'Menu position',variants:'Price options',flavors:'Flavors and sauces',promotions:'Promotional label',spice_level:'Spice level',featured_order:'Featured position',slug:'Category link',legacy_key:'Product reference'};
function displayValue(field,value,catalog,row,{changedPhoto=false}={}){
 const box=el('div','publication-value');
 if(field==='spice_level'){const badge=spiceBadge(value===undefined||value===null?{}:{spice_level:value});box.append(badge||el('span','','Not specified'));return box;}
 if(field==='promotions'){
  if(!Array.isArray(value)||!value.length){box.textContent='No labels';return box;}
  for(const label of value){const line=el('div','publication-label-value'),known=Object.hasOwn(LABELS,label.type),badge=el('span','publication-label-badge'+(known?' publication-label--'+label.type.toLowerCase():''),known?LABELS[label.type]:'Unrecognized label');line.append(badge);
   const details=[];if(label.type==='NEW'&&Number.isInteger(label.duration_days))details.push(`${label.duration_days} days`);
   details.push(label.starts_at?'Starts '+manilaDate(label.starts_at):'Starts on publication');if(label.ends_at)details.push('Ends '+manilaDate(label.ends_at));
   if(label.type==='BEST_SELLER'&&Number.isInteger(label.rank))details.push('Featured position '+(label.rank+1));line.append(el('small','',details.join(' · ')));box.append(line);
  }return box;
 }
 if(field==='image'){const url=row?.image_url;box.textContent=!url?'No photograph':url==='/assets/staging-placeholder.png'||url==='/assets/product-placeholder.png'?'Default image':changedPhoto?'Replacement photograph':'Existing photograph';return box;}
 if(field==='variants'){box.textContent=Array.isArray(value)&&value.length?value.map(v=>`${v.name}: ${money(v.price_cents)}`).join(' · '):'No price options';return box;}
 if(field==='flavors'){box.textContent=Array.isArray(value)&&value.length?value.join(' · '):'None';return box;}
 if(field==='price_cents')box.textContent=money(value);
 else if(field==='status')box.textContent=visibility(value);
 else if(field==='available')box.textContent=value===false?'Unavailable':'Available';
 else if(field==='category_id')box.textContent=catalog.categories.find(c=>c.id===value)?.name||'Category unavailable';
 else if(field==='sort_order'||field==='featured_order')box.textContent=Number.isSafeInteger(value)?String(value+1):'Not placed';
 else if(field==='legacy_key')box.textContent=value?'Reference retained':'No reference';
 else box.textContent=value===undefined||value===null||value===''?'Not specified':typeof value==='string'||typeof value==='number'?String(value):'Updated details';
 return box;
}

export function publicationCards(changes,before,after,draft=after,{onUndo,canUndo=()=>false}={}){
 const list=el('div','publication-cards');list.setAttribute('aria-label','Changes to the live menu');
 // catalogChanges already groups by section + stable ID. Keep that identity explicitly.
 for(const change of changes){const old=change.before,next=change.after,type=change.type==='Edited'?'Updated':change.type,kind=change.section==='products'?'Product':'Category';
  const card=el('article','publication-card');card.dataset.itemId=next?.id||old?.id;card.dataset.itemType=kind;
  const head=el('header','publication-card-heading'),mark=el('span','publication-item-icon');mark.append(icon(kind==='Product'?'package':'layers',20));const title=el('div','publication-item-title'),name=el('h3','',change.name);title.append(name,el('span','publication-item-type',kind));head.append(mark,title,el('span','publication-change-type publication-change--'+type.toLowerCase(),type));card.append(head);
  const retained=draft?.[change.section]?.find(item=>item.id===old?.id);
  const removalReason=change.type==='Removed'&&retained?['status','available'].filter(field=>old[field]!==retained[field]).map(field=>({field,from:old[field],to:retained[field]})):[];
  const fields=change.fields.length?change.fields:change.type==='Added'?Object.keys(next).filter(f=>Object.hasOwn(labels,f)&&!['legacy_key','slug','featured_order'].includes(f)).map(field=>({field,from:undefined,to:next[field]})):removalReason;
  if(change.type==='Removed')card.append(el('p','publication-item-explanation','This item will no longer appear on your live menu. Its saved history is preserved.'));
  else if(change.type==='Added')card.append(el('p','publication-item-explanation','This item will appear on your live menu after publication.'));
  const rendered=new Set();for(const f of fields){const field=['image_url','image_path'].includes(f.field)?'image':f.field;if(rendered.has(field))continue;rendered.add(field);
   const comparison=el('section','publication-comparison');comparison.append(el('h4','',labels[field]||'Other details'));const columns=el('div','publication-values');
   for(const side of['before','after']){const cell=el('div','publication-side publication-side--'+side);cell.append(el('span','publication-side-label',side==='before'?'Before':'After'));
    if(side==='before'&&!old)cell.append(el('div','publication-value','Not on the live menu'));
    else cell.append(displayValue(field,side==='before'?f.from:f.to,side==='before'?before:after,side==='before'?old:next,{changedPhoto:side==='after'&&change.type!=='Added'}));columns.append(cell);
   }comparison.append(columns);card.append(comparison);
  }
  if(onUndo&&canUndo(change)){
   const actions=el('div','publication-item-actions'),button=el('button','publication-undo');button.type='button';button.dataset.undoItem=next?.id||old?.id;
   button.setAttribute('aria-label',`Undo changes to ${kind.toLowerCase()} ${change.name}`);button.append(icon('undo-2',18),el('span','','Undo changes'));button.addEventListener('click',()=>onUndo(change));actions.append(button);card.append(actions);
  }list.append(card);
 }return list;
}

export function hiddenContent(unpublished){
 const count=Object.values(unpublished).reduce((n,items)=>n+items.length,0);if(!count)return null;
 const details=el('details','publication-hidden'),summary=el('summary'),mark=el('span','publication-hidden-icon');mark.append(icon('eye-off',18));const title=el('span','publication-hidden-title','Not on your live menu'),badge=el('span','publication-hidden-count',String(count)),chevron=el('span','publication-chevron','⌄');chevron.setAttribute('aria-hidden','true');summary.append(mark,title,badge,chevron);details.append(summary,el('p','publication-hidden-copy','Saved in your draft. These hidden, archived or unavailable items will not be published.'));
 const rows=el('div','publication-hidden-items');for(const[section,items]of Object.entries(unpublished))for(const item of items){const row=el('div','publication-hidden-item'),copy=el('div');copy.append(el('strong','',item.name),el('span','',section==='products'?'Product':'Category'));const state=item.status==='archived'?'Archived':item.status==='hidden'?'Hidden':item.available===false?'Unavailable':'Category not shown';row.append(copy,el('span','publication-hidden-state',state));rows.append(row);}details.append(rows);return details;
}

export function menuUpdates({drafts,onReview,onRecover,feedback=null}){
 let disposed=false;const panel=el('section','panel menu-updates'),head=el('div','menu-updates-heading'),title=el('h2','','Menu updates'),state=el('span','menu-update-status');head.append(title,state);const text=el('p','menu-update-copy'),actions=el('div','actions'),review=el('button','primary','Review changes');review.type='button';review.dataset.reviewChanges='';review.addEventListener('click',onReview);actions.append(review);let recover;
 if(drafts.editingEnabled){recover=el('button','','Recover previous draft');recover.type='button';recover.addEventListener('click',onRecover);actions.append(recover);}
 panel.append(head,text,actions);if(!drafts.publishingEnabled)panel.append(el('p','notice','Publishing is currently paused. You can keep working on your draft.'));
 const set=(phase,message)=>{panel.dataset.publicationState=phase;state.replaceChildren(icon(phase==='error'?'triangle-alert':phase==='up-to-date'||phase==='success'?'circle-check':'file-pen',18),document.createTextNode(({loading:'Checking menu updates',unpublished:'Unpublished changes','up-to-date':'Up to date',publishing:'Publishing changes',success:'Successfully published',error:'Unable to verify updates'})[phase]));text.textContent=message;state.setAttribute('role',phase==='error'?'alert':'status');review.disabled=['loading','publishing'].includes(phase);if(recover)recover.disabled=phase==='publishing';};
 const setOperation=phase=>{if(!disposed)set(phase,phase==='publishing'?'Your menu updates are being published. Please wait.':'Publication could not be confirmed. Review the current menu before trying again.');};
 set('loading','Checking your saved draft against your live menu…');
 const ready=verifiedPublication(drafts).then(data=>{if(disposed)return;const count=data.changes.length,hidden=Object.values(data.unpublished).reduce((n,items)=>n+items.length,0),sameFeedback=feedback?.version===data.version&&feedback?.sequence===data.sequence;
  if(sameFeedback&&feedback.phase==='error'){setOperation('error');return;}
  if(count)set('unpublished',`${itemCount(count)}. Customers will see these updates only after publication.`);
  else if(sameFeedback&&feedback.phase==='success')set('success','Your menu changes are now live.'+(hidden?' Hidden and unavailable content remains saved in your draft.':''));
  else set('up-to-date',hidden?'Your live menu is up to date. Hidden and unavailable content remains saved in your draft.':'Your saved public menu matches what customers can see.');
 }).catch(()=>{if(!disposed)set('error','Your menu updates could not be verified. Open Review changes to check again.');});
 return{element:panel,ready,setOperation,dispose:()=>{disposed=true;}};
}
