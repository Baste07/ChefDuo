// Matches the native Supabase strongest required-character groups. This is UI
// validation, not a substitute for separately approved hosted Auth enforcement.
import{fieldError}from'./ui-feedback.js';
export const symbols="!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";
export const rules=[['length','Use at least 12 characters.',v=>Array.from(v).length>=12],['upper','Add one uppercase letter.',v=>/[A-Z]/.test(v)],['lower','Add one lowercase letter.',v=>/[a-z]/.test(v)],['number','Add one number.',v=>/[0-9]/.test(v)],['symbol','Add one special character.',v=>[...v].some(c=>symbols.includes(c))]];
export const passwordBytes=value=>new TextEncoder().encode(value).length;
export const maximumPasswordBytes=72;
export const tooLongMessage='This password is too long. Shorten it to fit the 72-byte limit. Accented letters and emoji can use extra space.';
export const passwordValid=value=>passwordBytes(value)<=maximumPasswordBytes&&rules.every(([, ,test])=>test(value));
export function passwordRequirements({form,password,confirm,submit}){
 const list=document.createElement('ul');list.className='password-requirements';list.id='requirements-'+crypto.randomUUID();list.setAttribute('aria-label','Password requirements');
 const rows=rules.map(([key,text,test])=>{const li=document.createElement('li');li.dataset.rule=key;list.append(li);return{li,text,test};});
 const summary=document.createElement('p');summary.className='password-summary';summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');
 (password.closest('label')||password.parentElement).after(list,summary);password.setAttribute('aria-describedby',[password.getAttribute('aria-describedby'),list.id].filter(Boolean).join(' '));
 form.noValidate=true;password.minLength=12;password.required=confirm.required=true;password.autocomplete=confirm.autocomplete='new-password';let touched=false,confirmationTouched=false;
 function refresh(){
  const active=password.value.length>0;
  for(const{li,text,test}of rows){const passed=test(password.value);li.dataset.state=!active?'neutral':passed?'valid':'invalid';li.textContent=(!active?'○':passed?'✓':'✕')+' '+text;}
  const overLimit=passwordBytes(password.value)>maximumPasswordBytes;
  password.setCustomValidity(overLimit?tooLongMessage:'');
  fieldError(password,overLimit?tooLongMessage:'');
  const valid=passwordValid(password.value),matching=!!confirm.value&&password.value===confirm.value;summary.textContent=active&&valid?'All password requirements met.':'';
  if(confirmationTouched||confirm.value){fieldError(confirm,confirm.value&&!matching?'Your new passwords do not match.':'');let output=document.getElementById(confirm.id+'-error');if(output&&matching){output.textContent='✓ Passwords match';output.classList.add('is-match');}else output?.classList.remove('is-match');}
  if(submit&&!submit.dataset.busy)submit.disabled=!valid||!matching||!![...form.querySelectorAll('input[required]')].find(i=>i!==password&&i!==confirm&&!i.disabled&&!i.value);
  return valid&&matching;
 }
 const input=()=>{touched=true;refresh();},confirmInput=()=>{confirmationTouched=true;refresh();};
 password.addEventListener('input',input);confirm.addEventListener('input',confirmInput);form.addEventListener('input',refresh);form.addEventListener('change',refresh);
 form.addEventListener('reset',()=>queueMicrotask(()=>{touched=confirmationTouched=false;password.setCustomValidity('');confirm.setCustomValidity('');fieldError(password,'');fieldError(confirm,'');refresh();}));
 form.addEventListener('submit',event=>{if(!refresh()){event.preventDefault();event.stopImmediatePropagation();fieldError(!passwordValid(password.value)?password:confirm,passwordBytes(password.value)>maximumPasswordBytes?tooLongMessage:!passwordValid(password.value)?'Complete the password requirements below.':'Your new passwords do not match.');(!passwordValid(password.value)?password:confirm).focus();}},true);
 refresh();return{refresh,valid:()=>passwordValid(password.value)&&password.value===confirm.value&&!!confirm.value};
}
