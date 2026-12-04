const el=(tag,cls='',text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
let pendingDecision=null;
export function openDialog(title){
 const previous=document.activeElement,d=el('dialog','chef-dialog'),f=el('form'),h=el('h2','',title);f.noValidate=true;h.id='chef-dialog-'+crypto.randomUUID();d.setAttribute('aria-labelledby',h.id);f.append(h);d.append(f);document.body.append(d);
 let closing=false;const close=d.close.bind(d);d.close=value=>{if(closing)return;closing=true;close(value);};
 d.addEventListener('cancel',event=>{event.preventDefault();d.close();});
 d.addEventListener('close',()=>{d.remove();if(previous?.isConnected)previous.focus({preventScroll:true});},{once:true});d.showModal();return{d,f};
}
export function confirmAction({title='Discard changes?',message='Your unsaved changes will be discarded.',confirm='Discard changes',cancel='Keep editing',danger=false}={}){
 if(pendingDecision)return Promise.resolve(false);
 const {d,f}=openDialog(title),copy=el('p','',message),actions=el('div','feedback-actions'),keep=el('button','button',cancel),accept=el('button',danger?'danger':'primary',confirm);
 keep.type=accept.type='button';copy.id='decision-'+crypto.randomUUID();d.setAttribute('aria-describedby',copy.id);actions.append(keep,accept);f.append(copy,actions);
 pendingDecision=d;let result=false;keep.onclick=()=>d.close();accept.onclick=()=>{if(accept.disabled)return;accept.disabled=true;result=true;d.close();};f.onsubmit=e=>e.preventDefault();keep.focus();
 return new Promise(resolve=>d.addEventListener('close',()=>{pendingDecision=null;resolve(result);},{once:true}));
}
export function fieldError(input,message){
 if(!input.id)input.id='field-'+crypto.randomUUID();let output=document.getElementById(input.id+'-error');
 if(!output){output=el('span','field-feedback');output.id=input.id+'-error';output.setAttribute('aria-live','polite');(input.closest('label')||input.parentElement).append(output);const ids=new Set((input.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));ids.add(output.id);input.setAttribute('aria-describedby',[...ids].join(' '));}
 output.textContent=message||'';if(message)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');return output;
}
export function validateForm(form,{focus=true}={}){
 let first;for(const input of form.querySelectorAll('input,select,textarea')){if(input.disabled||!input.willValidate)continue;let message='';const v=input.validity;
 if(!v.valid)message=v.valueMissing?'Complete this field.':v.typeMismatch?'Enter a valid '+(input.type==='email'?'email address.':'value.'):v.tooShort?'Use at least '+input.minLength+' characters.':v.rangeUnderflow?'Use a value of at least '+input.min+'.':v.rangeOverflow?'Use a value no greater than '+input.max+'.':v.customError?input.validationMessage:input.autocomplete==='one-time-code'?'Enter the numeric code from your verification email.':'Check this field’s format.';
 fieldError(input,message);if(message&&!first)first=input;}
 if(first&&focus)first.focus();return !first;
}
export function installInlineValidation(root=document){
 const prepare=()=>root.querySelectorAll('form').forEach(f=>{f.noValidate=true;});prepare();const observer=new MutationObserver(prepare);observer.observe(root.body||root,{childList:true,subtree:true});
 const invalid=e=>{e.preventDefault();fieldError(e.target,e.target.validity.customError?e.target.validationMessage:e.target.validity.valueMissing?'Complete this field.':'Check this field’s format.');};
 const submit=e=>{if(!validateForm(e.target)){e.preventDefault();e.stopImmediatePropagation();}};
 const input=e=>{if(e.target.matches?.('input,select,textarea')&&e.target.hasAttribute('aria-invalid'))fieldError(e.target,'');};
 const reset=e=>queueMicrotask(()=>e.target.querySelectorAll('input,select,textarea').forEach(i=>fieldError(i,'')));
 root.addEventListener('invalid',invalid,true);root.addEventListener('submit',submit,true);root.addEventListener('input',input,true);root.addEventListener('reset',reset);
 return()=>{observer.disconnect();root.removeEventListener('invalid',invalid,true);root.removeEventListener('submit',submit,true);root.removeEventListener('input',input,true);root.removeEventListener('reset',reset);};
}
