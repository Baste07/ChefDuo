import {historicalChanges} from './activity-changes.js';
export function readableTime(value,{dateOnly=false}={}){
  if(!value)return 'Date unavailable';const date=new Date(value);if(!Number.isFinite(date.getTime()))return 'Date unavailable';
  const day=new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'Asia/Manila'}).format(date);
  return dateOnly?day:day+' at '+new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:'Asia/Manila'}).format(date);
}
const role=value=>value==='owner'?'Super Admin':value==='admin'?'Admin':'account role';
export function describeActivity(row,options={}){
  const action=String(row.action||'').toUpperCase(),entity=String(row.entity_type||'').split('.').pop(),before=row.before_value||{},after=row.after_value||{};
  if(action==='DRAFT_ITEM_UNDO')return {title:'Item changes undone',summary:'Pending customer-visible changes for one item were undone in the draft. Nothing was published.',tone:'draft'};
  if(action==='DRAFT_SAVE'){const version=Number.isInteger(row.version)?row.version:Number.isInteger(after.version)?after.version:null;return {title:'Menu draft saved',summary:(row.actor_id&&row.actor_id===options.viewer?.id?'You saved changes to the menu':'Changes were saved to the menu')+(version!==null?' as Draft '+version:'')+'. Saving a draft does not publish it to customers.',tone:'draft'};}
  if(['DRAFT_RESTORE','RESTORE'].includes(action))return {title:'Restored a previous draft',summary:'A previous draft was restored for review. This did not publish the menu.',tone:'draft'};
  if(action==='PUBLISH')return {title:'Menu update published',summary:'The published menu was updated. This event records a publication.',tone:'published'};
  if(['RESTORE_PUBLISH','DRAFT_RESTORE_PUBLISH'].includes(action))return {title:'Draft restored and published',summary:'This event records a draft restoration and publication.',tone:'published'};
  if(action==='PRIVATE_IMAGE_VERIFIED')return {title:'Photo uploaded and verified',summary:'A photo was checked and is ready to use in a draft.',tone:'photo'};
  if(entity==='admin_members'){
    if(action==='INSERT')return {title:'Added an administrator',summary:'An administrator account was added to the access list.',tone:'access'};
    if(action==='DELETE'||['REVOKE','REVOKED'].includes(action)||action==='UPDATE'&&after.status==='revoked'&&before.status!==after.status)return {title:'Removed admin access',summary:'This account no longer has administrator access.',tone:'warning'};
    if(action==='UPDATE'){
      if(before.enabled===true&&after.enabled===false)return {title:'Admin access paused',summary:'Access was disabled for this administrator.',tone:'warning'};
      if(before.enabled===false&&after.enabled===true)return {title:'Admin access restored',summary:'Access was enabled for this administrator.',tone:'access'};
      if(after.status==='disabled'&&before.status!==after.status)return {title:'Disabled admin access',summary:'Administrator access was paused for this account.',tone:'warning'};
      if(after.status==='active'&&['disabled','revoked'].includes(before.status))return {title:'Restored admin access',summary:'This account can access the Admin system again.',tone:'access'};
      if(before.role&&after.role&&before.role!==after.role)return {title:'Changed administrator role',summary:'The account role changed from '+role(before.role)+' to '+role(after.role)+'.',tone:'access'};
      return {title:'Updated admin access',summary:'An administrator account’s access information changed.',tone:'access'};
    }
  }
  if(entity==='admin_invitations'){
    if(action==='INSERT')return {title:'Created an admin invitation',summary:'An invitation record was prepared. This does not confirm email delivery.',tone:'access'};
    if(action==='DELETE')return {title:'Removed an admin invitation',summary:'An invitation record was removed.',tone:'warning'};
    if(action==='UPDATE'){
      const labels={sent:['Invitation email requested','The email request was submitted. Delivery is not confirmed here.'],failed:['Invitation request failed','The invitation needs attention before it can be completed.'],accepted:['Invitation accepted','The recipient completed the invitation.'],revoked:['Invitation canceled','This invitation can no longer be accepted.'],provisioning:['Preparing an invitation','The invitation is being prepared.']};
      if(before.status!==after.status&&labels[after.status])return {title:labels[after.status][0],summary:labels[after.status][1],tone:after.status==='failed'||after.status==='revoked'?'warning':'access'};
      return {title:'Updated an admin invitation',summary:'An invitation’s information changed.',tone:'access'};
    }
  }
  const item=entity==='menu_categories'?'category':entity==='menu_products'?'product':null;
  if(item&&['INSERT','UPDATE','DELETE'].includes(action))return {title:({INSERT:'Added a ',UPDATE:'Updated a ',DELETE:'Removed a '})[action]+item,summary:((after.name||before.name)?'“'+(after.name||before.name)+'” — ':'')+'The '+item+' information changed.',tone:'draft'};
  return {title:'Activity recorded',summary:'An earlier administrative action was recorded. A fuller description is unavailable for this event.',tone:'neutral'};
}
export function actorName(row,{viewer,actors=[]}={}){
  if(row.actor_id&&row.actor_id===viewer?.id)return 'You';
  const known=actors.find(a=>row.actor_id&&a.user_id===row.actor_id);if(known?.display_name||known?.name||known?.email)return known.display_name||known.name||known.email;
  return row.actor_id?'Administrator':'Actor not recorded';
}
export function activityChanges(row){
  if(row.details&&['available','unavailable'].includes(row.details.status)){
    const safe=value=>value===null?null:typeof value==='string'&&!/https?:\/\/|[a-f0-9]{8}-[a-f0-9-]{27}|[a-f0-9]{64}/i.test(value)?value.slice(0,200):'Not recorded';
    const d=row.details;
    const list=d.status==='available'&&Array.isArray(d.changes)?d.changes.slice(0,201).map(x=>({label:safe(x.label)||'Change',before:safe(x.before),after:safe(x.after)})):[{label:'Change details',before:null,after:'Detailed changes are unavailable for this older activity.'}];
    if(!list.length)list.push({label:'Menu contents',before:null,after:'No product or category differences in the recorded snapshots.'});
    if(d.truncated)list.push({label:'Additional changes',before:null,after:'This event contains more changes than can be shown here.'});
    if(row.action==='DRAFT_RESTORE')list.push({label:'Restored source draft',before:null,after:'The source draft number was not recorded.'});
    if(d.effect==='published')list.push({label:'Customer menu',before:null,after:'Published by this event.'});
    if(d.effect==='draft_only')list.push({label:'Customer menu',before:null,after:'Draft changes only; this event did not publish them.'});
    return list;
  }
  const historical=historicalChanges(row);if(historical)return historical;
  if(['DRAFT_SAVE','DRAFT_RESTORE','RESTORE'].includes(String(row.action||'').toUpperCase()))return [{label:'Change details',before:null,after:'Detailed changes are unavailable for this older activity.'},{label:'Customer menu',before:null,after:'This draft operation did not publish the menu.'},...(Number.isInteger(row.version)?[{label:'Saved draft',before:null,after:'Draft '+row.version}]:[])];
  const before=row.before_value&&typeof row.before_value==='object'?row.before_value:{},after=row.after_value&&typeof row.after_value==='object'?row.after_value:{};
  const changes=[],add=(label,from,to)=>changes.push({label,before:from,after:to});
  if(row.action==='DRAFT_SAVE'&&Number.isInteger(row.before_version)&&Number.isInteger(row.after_version))add('Draft', 'Previous draft: '+row.before_version,'New draft: '+row.after_version);
  const text=value=>typeof value==='string'?value.slice(0,180):value===null?'None':String(value);
  const status=value=>({active:'Active',disabled:'Disabled',revoked:'Access removed',invited:'Invited',hidden:'Hidden',published:'Published',archived:'Archived',sent:'Email requested',accepted:'Accepted',failed:'Needs attention',provisioning:'Preparing'})[value]||'Updated status';
  for(const [key,label] of [['version','Draft version'],['draft_version','Draft version'],['sequence','Published revision']])if(Object.hasOwn(before,key)&&Object.hasOwn(after,key)&&before[key]!==after[key])add(label,text(before[key]),text(after[key]));
  if(!changes.length&&row.action==='DRAFT_SAVE'&&Number.isInteger(row.version))add('Saved as',null,'Draft '+row.version);
  const catalog=value=>{for(const candidate of [value,value.catalog,value.payload])if(candidate&&Array.isArray(candidate.products)&&Array.isArray(candidate.categories))return candidate;return null;};
  const oldCatalog=catalog(before),newCatalog=catalog(after);
  if(oldCatalog&&newCatalog){
    for(const [key,noun] of [['products','Product'],['categories','Category']]){
      const oldRows=new Map(oldCatalog[key].map(r=>[r.id,r])),newRows=new Map(newCatalog[key].map(r=>[r.id,r]));
      const added=[...newRows.values()].filter(r=>!oldRows.has(r.id)),removed=[...oldRows.values()].filter(r=>!newRows.has(r.id));
      const names=rows=>rows.length===1?rows[0].name||noun:rows.length+' '+(key==='categories'?'categories':'products');
      if(added.length)add(added.length===1?noun+' added':key==='categories'?'Categories added':'Products added',null,names(added));
      if(removed.length)add(removed.length===1?noun+' removed':key==='categories'?'Categories removed':'Products removed',names(removed),'Removed from draft');
      let reordered=0;const updated=[];
      for(const [id,next] of newRows){const old=oldRows.get(id);if(!old)continue;
        if(old.sort_order!==next.sort_order)reordered++;
        const fields=key==='products'?['name','description','status','available','category_id','price_cents','variants','flavors','image_url','image_path']:['name','description','status','image_url','image_path'];
        if(fields.some(field=>JSON.stringify(old[field])!==JSON.stringify(next[field])))updated.push(next);
      }
      if(updated.length)add(updated.length===1?noun+' updated':key==='categories'?'Categories updated':'Products updated',null,names(updated));
      if(reordered)add(key==='categories'?'Category order':'Product arrangement',null,reordered+' item'+(reordered===1?'':'s')+' repositioned');
    }
  }else{
    for(const [key,label] of [['name','Name'],['description','Description'],['role','Role'],['status','Status'],['enabled','Access enabled'],['available','Available'],['price_cents','Price'],['sort_order','Position']]){
      if(!Object.hasOwn(before,key)&&!Object.hasOwn(after,key)||JSON.stringify(before[key])===JSON.stringify(after[key]))continue;
      const display=value=>value===undefined?'Not set':key==='role'?role(value):key==='status'?status(value):['enabled','available'].includes(key)?value===true?'Yes':value===false?'No':'Not set':key==='price_cents'?Number.isInteger(value)?new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(value/100):'No fixed price':key==='sort_order'?Number.isInteger(value)&&value>=0?String(value+1):'Not set':text(value);
      add(label,display(before[key]),display(after[key]));
    }
    if(before.image_url!==after.image_url&&(before.image_url||after.image_url))add('Photo',before.image_url?'Previous photo':'No photo',!after.image_url||after.image_url==='/assets/product-placeholder.png'?'No photo':'Updated photo');
    for(const [key,label] of [['variants','Pricing options'],['flavors','Flavors and sauces']])if(JSON.stringify(before[key])!==JSON.stringify(after[key])&&(Object.hasOwn(before,key)||Object.hasOwn(after,key)))add(label,null,'Updated');
  }
  if(changes.length>12)return [...changes.slice(0,11),{label:'Additional changes',before:null,after:'More changes were recorded in this event.'}];
  return changes.length?changes:[{label:'Summary',before:null,after:'No further change information is available for this event.'}];
}
export function activityEntry(row,options={}){
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const description=describeActivity(row,options),entry=el('article','activity-entry activity-card');entry.dataset.tone=description.tone;
  const title=el('h3','activity-title',description.title),summary=el('p','activity-summary',description.summary),meta=el('div','activity-meta');
  const time=el('time','',readableTime(row.occurred_at));if(row.occurred_at&&Number.isFinite(new Date(row.occurred_at).getTime()))time.dateTime=new Date(row.occurred_at).toISOString();time.title='Philippine time (Asia/Manila)';
  const who=el('span','activity-actor'),when=el('span');who.append(el('span','activity-meta-label','Who'),document.createTextNode(actorName(row,options)));when.append(el('span','activity-meta-label','When'),time);meta.append(who,when);
  const toggle=el('button','activity-expand'),toggleText=el('span','','Show details'),icon=el('span','activity-expand-icon','+');toggle.type='button';icon.setAttribute('aria-hidden','true');toggle.append(toggleText,icon);
  const panel=el('div','activity-change-panel');panel.id='activity-'+crypto.randomUUID();panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',panel.id);
  const list=el('dl','activity-change-list');for(const change of activityChanges(row)){const item=el('div','activity-change-item'),value=el('dd');
    if(change.before!==null&&change.before!==undefined)value.append(el('span','activity-before',change.before),el('span','activity-change-arrow','→'));
    value.append(el('span','activity-after',change.after));item.append(el('dt','',change.label),value);list.append(item);
  }
  // Full audit records remain unchanged in the authorized backend. Raw records
  // are deliberately not rendered in everyday Admin or Overview activity cards.
  panel.append(el('h4','','What changed'),list);let motion,serial=0;
  toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true',token=++serial;motion?.cancel();toggle.setAttribute('aria-expanded',String(open));toggleText.textContent=open?'Hide details':'Show details';icon.textContent=open?'−':'+';
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||!panel.animate){panel.hidden=!open;return;}
    panel.hidden=false;motion=panel.animate(open?[{opacity:0,transform:'translateY(-3px)'},{opacity:1,transform:'none'}]:[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-3px)'}],{duration:open?180:150,easing:'ease-out'});
    motion.finished.then(()=>{if(token===serial)panel.hidden=!open;}).catch(()=>{});
  });
  entry.append(title,summary,meta,toggle,panel);return entry;
}
