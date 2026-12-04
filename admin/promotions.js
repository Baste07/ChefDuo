export const LABELS={NEW:'NEW',BEST_SELLER:'BEST SELLER',LIMITED_TIME:'LIMITED TIME'};
export const DEFAULT_NEW_DURATION_DAYS=14;
export function labelState(label,now=Date.now()){
 const start=label?.starts_at?Date.parse(label.starts_at):null,end=label?.ends_at?Date.parse(label.ends_at):null;
 if(!LABELS[label?.type]||(start!==null&&!Number.isFinite(start))||(end!==null&&!Number.isFinite(end)))return'Unavailable';
 if(end!==null&&end<=now)return'Expired';
 if(start===null)return'Starts on publication';
 return start>now?'Scheduled':'Active';
}
export const activeLabels=(item,now=Date.now())=>(item.promotions||[]).filter(p=>labelState(p,now)==='Active');
export const isBestSeller=(item,now=Date.now())=>activeLabels(item,now).some(p=>p.type==='BEST_SELLER');
export const assignedBestSeller=(item,now=Date.now())=>(item.promotions||[]).some(p=>p.type==='BEST_SELLER'&&!['Expired','Unavailable'].includes(labelState(p,now)));
export const newLabel=(type='NEW',anchor='publication')=>({id:crypto.randomUUID(),type,anchor,starts_at:null,ends_at:null,rank:0,...(type==='NEW'?{duration_days:DEFAULT_NEW_DURATION_DAYS}:{})});
export const manilaInput=iso=>iso?new Date(Date.parse(iso)+8*3600000).toISOString().slice(0,16):'';
export function utcInput(value){if(!value)return null;const time=Date.parse(value+':00+08:00');if(!Number.isFinite(time))throw Error('Choose a valid Philippine date and time.');return new Date(time).toISOString();}
export const labelSummary=labels=>(labels||[]).map(p=>`${LABELS[p.type]||'Label'}${p.starts_at?' · From '+new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}).format(new Date(p.starts_at)):' · Starts on publication'}${p.ends_at?' · Until '+new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}).format(new Date(p.ends_at)):p.type==='NEW'?' · '+p.duration_days+' days':''}${p.type==='BEST_SELLER'?' · Featured position '+(p.rank+1):''}`).join('; ')||'No labels';
export function validateLabels(labels){
 const types=new Set();if(!Array.isArray(labels)||labels.length>3)throw Error('Choose at most three different labels.');
 for(const p of labels){if(!LABELS[p.type]||types.has(p.type))throw Error('Each promotional label can be assigned only once.');types.add(p.type);
  if(p.type==='NEW'&&(!Number.isInteger(p.duration_days)||p.duration_days<1||p.duration_days>365))throw Error('NEW duration must be between 1 and 365 days.');
  if(p.starts_at&&p.ends_at&&Date.parse(p.ends_at)<=Date.parse(p.starts_at))throw Error('Expiration must be after the start.');
  if(p.type==='LIMITED_TIME'&&(!p.starts_at||!p.ends_at))throw Error('Choose a start and expiration for LIMITED TIME.');
 }
}
export function nextLabelBoundary(catalog,now=Date.now()){
 let next=Infinity;for(const kind of['products','categories'])for(const item of catalog[kind]||[])for(const p of item.promotions||[])for(const field of['starts_at','ends_at']){const time=Date.parse(p[field]);if(time>now)next=Math.min(next,time);}return next;
}
