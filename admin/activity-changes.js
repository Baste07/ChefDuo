import{spiceValue,spiceLabel}from'../spice-level.js';
const own=(o,k)=>Object.hasOwn(o||{},k);
const catalog=v=>[v,v?.catalog,v?.payload].find(x=>Array.isArray(x?.products)&&Array.isArray(x?.categories));
const label=v=>typeof v==='string'&&!/https?:\/\/|[a-f0-9]{8}-[a-f0-9-]{27}/i.test(v)?v.slice(0,180):'Unnamed item';
const status=v=>({published:'Published (draft visibility)',hidden:'Hidden',archived:'Archived'})[v]||'Not recorded';
const price=v=>Number.isInteger(v)?new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',maximumFractionDigits:2}).format(v/100):v===null?'Variant pricing':'Not recorded';
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function historicalChanges(row){
 const before=catalog(row.before_value),after=catalog(row.after_value),action=String(row.action||'').toUpperCase();
 if(!before||!after)return null;
 const changes=[];const add=(name,field,from,to)=>changes.push({label:name+' · '+field,before:from,after:to});
 for(const [key,noun] of [['products','Product'],['categories','Category']]){
  const previous=new Map(before[key].map(x=>[x.id,x])),next=new Map(after[key].map(x=>[x.id,x]));
  const categoryName=(snapshot,id)=>{const c=snapshot.categories.find(x=>x.id===id);return c?label(c.name):'Not recorded';};
  for(const item of after[key]){
   const old=previous.get(item.id),name=label(item.name);
   if(!old){add(name,noun+' added',null,'Added to the menu draft');if(key==='products'){if(own(item,'category_id'))add(name,'Category',null,categoryName(after,item.category_id));if(own(item,'price_cents'))add(name,'Price',null,price(item.price_cents));}if(own(item,'status'))add(name,'Visibility',null,status(item.status));continue;}
   for(const [field,title,display] of [['name','Name',label],['description','Description',v=>typeof v==='string'?(v?'Updated text':'Empty'):'Not recorded'],['status','Visibility',status],['available','Availability',v=>v===true?'Available':v===false?'Unavailable':'Not recorded'],['price_cents','Price',price]]){
    if((own(old,field)||own(item,field))&&!equal(old[field],item[field]))add(name,title,display(old[field]),display(item[field]));
   }
   if(key==='products'&&spiceValue(old)!==spiceValue(item))add(name,'Spice level',spiceLabel(spiceValue(old)),spiceLabel(spiceValue(item)));
   if(key==='products'&&old.category_id!==item.category_id)add(name,'Category',categoryName(before,old.category_id),categoryName(after,item.category_id));
   if(old.image_url!==item.image_url||old.image_path!==item.image_path)add(name,'Photograph',old.image_url||old.image_path?'Previous photograph':'No photograph',item.image_url||item.image_path?'Updated photograph':'No photograph');
   for(const [field,title] of [['variants','Pricing options'],['flavors','Flavors and sauces']])if(!equal(old[field],item[field]))add(name,title,null,'Updated');
   if(Number.isInteger(old.sort_order)&&Number.isInteger(item.sort_order)&&old.sort_order!==item.sort_order)add(name,'Position',String(old.sort_order+1),String(item.sort_order+1));
  }
  for(const item of before[key])if(!next.has(item.id))add(label(item.name),noun+' removed',null,'Removed from this draft; permanent deletion is not established');
 }
 if(!changes.length)changes.push({label:'Menu contents',before:null,after:'No product or category differences in the recorded snapshots.'});
 if(action==='DRAFT_RESTORE'||action==='RESTORE'){
  if(Number.isInteger(row.source_version))changes.push({label:'Restored from',before:null,after:'Draft '+row.source_version});
  changes.push({label:'Customer menu',before:null,after:'Not published by this restoration.'});
 }else if(action==='DRAFT_SAVE'||action==='DRAFT_ITEM_UNDO')changes.push({label:'Customer menu',before:null,after:action==='DRAFT_ITEM_UNDO'?'Item Undo changed this draft only; nothing was published.':'Draft changes only; this save did not publish them.'});
 return changes;
}
