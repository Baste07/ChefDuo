import {LABELS,labelState} from './promotions.js';

// Compare stable entities and actual assignments. An item's visibility is never evidence of a label publication.
const fields=['id','type','anchor','starts_at','ends_at','duration_days','rank'];
export const assignmentKey=label=>JSON.stringify(fields.map(k=>label?.[k]??null));
export const assignmentListKey=item=>JSON.stringify((item?.promotions||[]).map(assignmentKey).sort());
export function assignedEntries(draft,published,{type='all',label='all',state='all',query='',now=Date.now()}={}){
 const entries=[],needle=query.trim().toLocaleLowerCase('en');
 for(const kind of ['products','categories']){
  if(type!=='all'&&type!==kind)continue;
  const current=new Map((draft[kind]||[]).map(r=>[r.id,r])),live=new Map((published?.[kind]||[]).map(r=>[r.id,r]));
  for(const id of new Set([...current.keys(),...live.keys()])){
   const row=current.get(id),publicRow=live.get(id),item=row||publicRow;
   if(needle&&!item.name.toLocaleLowerCase('en').includes(needle))continue;
   const pending=new Map((row?.promotions||[]).map(p=>[p.type,p])),actual=new Map((publicRow?.promotions||[]).map(p=>[p.type,p]));
   const labels=[];
   for(const name of new Set([...pending.keys(),...actual.keys()])){
    const configured=pending.get(name),recorded=actual.get(name),value=configured||recorded;
    if(label!=='all'&&label!==name)continue;
    const timing=labelState(value,now);if(state!=='all'&&state!==timing)continue;
    let publication=published===null?'Published status unavailable':!configured?'Removal pending publication':!recorded?'Draft changes — Not yet published':assignmentKey(configured)===assignmentKey(recorded)?'Live':'Draft changes — Not yet published';
    // A retained expired/scheduled assignment is not a customer-visible badge.
    labels.push({type:name,name:LABELS[name]||'Label',value,timing,publication,removal:!!recorded&&!configured,canRemove:!!configured,
     timingHelp:timing==='Expired'?'Expired assignment retained; badge is not shown to customers.':timing==='Scheduled'?'Appears only after its published start time.':timing==='Starts on publication'?'Its timer starts with the next applicable publication.':''});
   }
   if(labels.length)entries.push({kind,id,item,editable:!!row,labels});
  }
 }
 return entries.sort((a,b)=>a.item.name.localeCompare(b.item.name)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
}
export function expirationText(label){
 if(label.ends_at){const n=Date.parse(label.ends_at);return Number.isFinite(n)?'Expires '+new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}).format(n):'Expiration unavailable';}
 return label.type==='NEW'?'Duration: '+label.duration_days+' days'+(!label.starts_at?' from publication':''):'No expiration';
}
