import{confirmAction as decision}from'./ui-feedback.js';
import {DEFAULT_NEW_DURATION_DAYS,manilaInput,utcInput} from './promotions.js';

// A resolved automatic expiry is not evidence of a custom date. Never change data on render.
export function derivedNewExpiration(label){
 return !!label.starts_at&&!!label.ends_at&&Number.isInteger(label.duration_days)&&
  Date.parse(label.ends_at)-Date.parse(label.starts_at)===label.duration_days*86400000;
}
export function hasCustomNewDates(label){
 return (label.anchor!=='first_publication'&&!!label.starts_at)||!!label.ends_at&&!derivedNewExpiration(label);
}
export function hasCustomNewSettings(label,defaultDays=DEFAULT_NEW_DURATION_DAYS){
 return label.duration_days!==defaultDays||hasCustomNewDates(label);
}

const el=(tag,cls='',text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const action=(text,run)=>{const n=el('button','',text);n.type='button';n.onclick=run;return n;};
const field=(text,type,value)=>{const wrap=el('label'),input=el('input');input.type=type;input.value=value??'';wrap.append(el('span','',text),input);return{wrap,input};};

export function newDurationControls(label,{expanded,onChange,defaultDays=DEFAULT_NEW_DURATION_DAYS}={}){
 if(!Number.isInteger(defaultDays)||defaultDays<1||defaultDays>365)throw Error('Invalid configured NEW duration.');
 const root=el('div','new-duration'),summary=el('div','new-duration-summary'),description=el('p'),choice=el('span','new-duration-choice'),custom=action('Custom',()=>show(true));
 const panel=el('div','new-duration-custom');panel.id='new-duration-'+label.id;
 custom.setAttribute('aria-controls',panel.id);summary.append(description,choice,custom);root.append(summary,panel);
 const days=field('How many days should this label appear?','number',label.duration_days);days.input.min='1';days.input.max='365';days.input.step='1';days.input.inputMode='numeric';
 const help=el('p','help','Use 1–365 days. A custom expiration date, when set below, takes priority.');help.id=panel.id+'-help';days.input.setAttribute('aria-describedby',help.id);
 const advanced=el('details','new-duration-advanced'),advancedTitle=el('summary','','Start and expiration (optional)'),dates=el('div','promotion-fields');advanced.append(advancedTitle,dates);advanced.open=hasCustomNewDates(label);
 let start;
 if(label.anchor==='first_publication')dates.append(el('p','help',label.starts_at?'This label started with the item’s first publication. Its start cannot be changed, and its timer will not restart.':'Starts automatically when this item is first published.'));
 else {start=field('Starts (Philippine time)','datetime-local',manilaInput(label.starts_at));dates.append(start.wrap);start.input.onchange=()=>{label.starts_at=utcInput(start.input.value);changed();};}
 const end=field('Custom expiration (Philippine time)','datetime-local',manilaInput(label.ends_at));dates.append(end.wrap);
 end.input.onchange=()=>{label.ends_at=utcInput(end.input.value);changed();};
 const clearEnd=action('Use days instead of an expiration date',()=>{if(!label.ends_at)return;label.ends_at=null;end.input.value='';changed();});dates.append(clearEnd);
 const useDefault=action('Use default',async()=>{
  const customSettings=hasCustomNewSettings(label,defaultDays);
  if(customSettings&&hasCustomNewDates(label)&&!await decision({title:'Use default duration?',message:`Use the default ${defaultDays}-day duration and clear custom dates? Existing publication clocks do not restart. These changes remain unsaved until you save the draft.`,confirm:'Use default',cancel:'Keep custom settings'}))return;
  if(customSettings){label.duration_days=defaultDays;label.ends_at=null;if(label.anchor!=='first_publication')label.starts_at=null;days.input.value=String(defaultDays);end.input.value='';if(start)start.input.value=manilaInput(label.starts_at);changed();}
  advanced.open=false;show(false);custom.focus();
 });
 panel.append(days.wrap,help,advanced,useDefault);
 function changed(){updateSummary();onChange?.();}
 function updateSummary(){
  const customSettings=hasCustomNewSettings(label,defaultDays);
  description.textContent=customSettings?`Duration: ${label.duration_days} days`:`Default duration: ${defaultDays} days`;
  choice.textContent=customSettings?'Custom settings':'Default';
  choice.classList.toggle('is-custom',customSettings);clearEnd.hidden=!label.ends_at;
 }
 function show(open){expanded?.set(label.id,open);panel.hidden=!open;custom.setAttribute('aria-expanded',String(open));}
 days.input.oninput=()=>{
  // Changing days replaces only a computed duration end, never an explicit saved expiration.
  if(derivedNewExpiration(label)){label.ends_at=null;end.input.value='';}
  label.duration_days=Number(days.input.value);changed();
 };
 updateSummary();show(expanded?.get(label.id)??hasCustomNewSettings(label,defaultDays));
 return root;
}
