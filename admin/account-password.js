import{passwordRequirements}from'./password-requirements.js';
import{fieldError,validateForm}from'./ui-feedback.js';
// Native Auth remains authoritative. Never infer reauthentication from session age.
export function passwordMessage(error) {
  switch(error?.code) {
    case 'current_password_invalid': case 'current_password_mismatch': return 'Your current password is incorrect.';
    case 'current_password_required': return 'Enter your current password.';
    case 'weak_password': return 'Your password does not meet the security requirements.';
    case 'same_password': return 'Choose a new password that is different from your current password.';
    // Native email reauthentication deliberately does not distinguish wrong/expired/reused.
    case 'reauthentication_not_valid': return 'That verification code is incorrect or has expired. Try again or request a new one.';
    case 'otp_expired': return 'Your verification code has expired. Request a new one.';
    case 'over_email_send_rate_limit': case 'over_request_rate_limit':
      return 'Too many requests. Please wait before trying again.';
    case 'session_not_found': case 'session_expired': case 'refresh_token_not_found': return 'Your session has ended. Sign in again before changing your password.';
    default: return "We couldn't update your password. Please try again.";
  }
}

export function accountPassword(panel,{auth,user,guard,modal,e,field,disabled=false,onSuccess=()=>{},onSignOutPending=()=>{},onSignedOut=()=>{}}) {
  const form=e('form','field-group password-form');
  const current=field('Current password','password','',true), next=field('New password','password','',true), confirm=field('Confirm new password','password','',true);
  current.input.autocomplete='current-password';next.input.autocomplete=confirm.input.autocomplete='new-password';next.input.minLength=12;
  const fields=[current,next,confirm], status=e('p','password-feedback');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.id='password-feedback';
  const submit=e('button','primary','Change password');submit.type='submit';submit.disabled=disabled;
  let completed=false, busy=false, dialog=null, pending=false, disposed=false, timer=null, cooldownUntil=0;
  function message(text,error=false){status.textContent=text;status.classList.toggle('error',error);}
  function clear(){form.reset();for(const f of fields){f.input.value='';f.input.type='password';f.input.setCustomValidity('');f.input.removeAttribute('aria-invalid');}for(const b of form.querySelectorAll('[data-password-toggle]')){b.textContent='Show';b.setAttribute('aria-pressed','false');b.setAttribute('aria-label','Show '+(b.parentElement.querySelector('input')?.name==='current-password'?'current password':b.parentElement.querySelector('input')?.name==='new-password'?'new password':'confirmation password'));}}
  function lock(){submit.disabled=disabled||busy||pending||completed||!passwordCheck.valid()||!current.input.value;for(const n of form.querySelectorAll('input,[data-password-toggle]'))n.disabled=busy||pending||completed;form.setAttribute('aria-busy',String(busy));}
  async function success(){
    completed=true;clear();message('Your password has been changed successfully.');onSuccess();lock();
    if(dialog){const previous=dialog;const closed=new Promise(resolve=>previous.addEventListener('close',resolve,{once:true}));previous.querySelectorAll('input').forEach(input=>{input.value='';input.setCustomValidity('');});previous.close();await closed;}
    if(disposed)return;
    const {d,f}=modal('Password changed successfully!');dialog=d;d.classList.add('password-success');
    const icon=e('span','password-success-icon','✓');icon.setAttribute('aria-hidden','true');f.prepend(icon);
    const copy=e('p',"","Your password has been updated. For your account's security, you'll be signed out. Please sign in again using your new password.");copy.id='password-success-description';d.setAttribute('aria-describedby',copy.id);
    const feedback=e('p','password-feedback');feedback.setAttribute('role','alert');
    const proceed=e('button','primary','Continue to sign in');proceed.type='button';
    f.append(copy,e('p','help','Other devices may remain signed in.'),feedback,proceed);f.onsubmit=event=>event.preventDefault();
    d.addEventListener('cancel',event=>{event.preventDefault();event.stopImmediatePropagation();},true);
    let leaving=false,allowClose=false;const close=d.close.bind(d);d.close=(...args)=>{if(allowClose||disposed)close(...args);};
    proceed.onclick=async()=>{if(leaving||disposed)return;leaving=true;proceed.disabled=true;proceed.setAttribute('aria-busy','true');feedback.textContent='';onSignOutPending(true);
      try{clear();const response=await auth.signOut({scope:'local'});if(response.error)throw response.error;const state=await auth.getSession();if(state.error||state.data?.session)throw Error('Unconfirmed sign-out');allowClose=true;onSignedOut();}
      catch{feedback.textContent="We couldn't confirm sign-out. Please try Continue to sign in again. Your password was changed successfully.";}
      finally{onSignOutPending(false);leaving=false;proceed.disabled=false;proceed.removeAttribute('aria-busy');}
    };
    proceed.focus();
  }
  function fail(error){message(passwordMessage(error),true);if(['current_password_invalid','current_password_mismatch','current_password_required'].includes(error?.code)){current.input.setAttribute('aria-invalid','true');current.input.focus();}}
  for(const [i,f] of fields.entries()){
    f.input.name=['current-password','new-password','confirm-new-password'][i];f.input.id='account-'+f.input.name;f.input.setAttribute('aria-describedby','password-feedback');
    const wrap=e('span','password-input'),toggle=e('button','password-toggle','Show');toggle.type='button';toggle.dataset.passwordToggle='true';toggle.setAttribute('aria-label','Show '+['current password','new password','confirmation password'][i]);toggle.setAttribute('aria-pressed','false');
    toggle.onclick=()=>{const show=f.input.type==='password';f.input.type=show?'text':'password';toggle.textContent=show?'Hide':'Show';toggle.setAttribute('aria-pressed',String(show));toggle.setAttribute('aria-label',(show?'Hide ':'Show ')+['current password','new password','confirmation password'][i]);};
    f.input.oninput=()=>{confirm.input.setCustomValidity('');f.input.removeAttribute('aria-invalid');message('');};
    wrap.append(f.input,toggle);f.label.append(wrap);form.append(f.label);
    if(i===1)form.append(e('p','help','Use a unique password of at least 12 characters.'));
  }
  form.append(status,submit);const passwordCheck=passwordRequirements({form,password:next.input,confirm:confirm.input,submit});panel.append(e('h2','','Change password'),e('p','muted','Update your password to keep your account secure.'),form);

  async function verifyEmail(){
    // Trusted Auth user read prevents a changed account/email being shown from stale UI state.
    guard();const read=await auth.getUser();if(read.error)throw read.error;
    if(read.data?.user?.id!==user.id||!read.data.user.email)throw Error('Session changed');
    return read.data.user.email;
  }
  async function openVerification(){
    const email=await verifyEmail();if(disposed)return;
    pending=true;lock();const {d,f}=modal('Verify your email');dialog=d;d.classList.add('password-verification');
    const intro=e('p','','For your security, we need to verify your identity before changing your password.'),address=e('p','password-recipient','Check your email: '+email),code=field('Verification code','text','',true);
    code.input.autocomplete='one-time-code';code.input.inputMode='numeric';code.input.name='reauthentication-code';code.input.pattern='[0-9]+';code.input.maxLength=32;code.input.spellcheck=false;
    const feedback=e('p','password-feedback');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');feedback.id='verification-feedback';code.input.setAttribute('aria-describedby',feedback.id);
    const verify=e('button','primary','Verify and change password'),resend=e('button','button','Resend verification code'),cancel=e('button','button','Cancel'),actions=e('div','password-actions');verify.type='submit';resend.type=cancel.type='button';actions.append(verify,resend,cancel);
    f.noValidate=true;f.classList.add('field-group');f.append(intro,address,code.label,feedback,actions);let sending=false,verifying=false,sent=false;
    const update=()=>{const remaining=Math.max(0,Math.ceil((cooldownUntil-Date.now())/1000));resend.disabled=sending||verifying||remaining>0;resend.textContent=remaining?'Resend in '+remaining+'s':'Resend verification code';verify.disabled=!sent||sending||verifying;cancel.disabled=verifying;code.input.disabled=verifying;};
    function feedbackText(text,error=false){feedback.textContent=text;feedback.classList.toggle('error',error);}
    async function send(){if(sending||verifying||Date.now()<cooldownUntil||disposed)return;sending=true;cooldownUntil=Date.now()+60000;update();
      try{const registered=await verifyEmail();if(registered!==email)throw Error('Session changed');const response=await auth.reauthenticate();if(response.error)throw response.error;if(!d.isConnected||disposed)return;sent=true;code.input.value='';feedbackText('Additional verification is required. Check your email for a verification code. Codes expire; use the latest email.');}
      catch(error){if(d.isConnected)feedbackText(passwordMessage(error),true);}finally{sending=false;update();}
    }
    resend.onclick=send;cancel.onclick=()=>{if(!verifying)d.close();};
    d.addEventListener('cancel',event=>{if(verifying){event.preventDefault();event.stopImmediatePropagation();}},true);
    d.addEventListener('close',()=>{clearInterval(timer);timer=null;dialog=null;pending=false;clear();lock();if(!disposed)submit.focus();},{once:true});
    code.input.oninput=()=>{code.input.setCustomValidity('');feedbackText('');};
    f.onsubmit=async event=>{event.preventDefault();if(verifying||sending||!sent||disposed)return;
      const nonce=code.input.value.trim();if(!/^[0-9]+$/.test(nonce)){fieldError(code.input,'Enter the numeric code from your verification email.');code.input.focus();return;}
      verifying=true;update();try{const registered=await verifyEmail();if(registered!==email)throw Error('Session changed');const response=await auth.updateUser({password:next.input.value,current_password:current.input.value,nonce});if(response.error)throw response.error;if(!response.data?.user||response.data.user.id!==user.id)throw Error('Unconfirmed update');if(!disposed){await success();}}
      catch(error){if(d.isConnected){feedbackText(passwordMessage(error),true);code.input.value='';code.input.focus();}}finally{verifying=false;update();}
    };
    timer=setInterval(update,1000);await send();if(d.isConnected)code.input.focus();
  }
  form.onsubmit=async event=>{event.preventDefault();if(busy||pending||completed||disabled||disposed)return;
    if(next.input.value!==confirm.input.value){fieldError(confirm.input,'Your new passwords do not match.');confirm.input.focus();return;}
    if(!passwordCheck.valid()||!validateForm(form))return;busy=true;lock();message('');
    try{guard();const response=await auth.updateUser({password:next.input.value,current_password:current.input.value});
      if(disposed)return;
      if(response.error?.code==='reauthentication_needed'){await openVerification();return;}
      if(response.error)throw response.error;
      if(!response.data?.user||response.data.user.id!==user.id)throw Error('Unconfirmed update');await success();
    }catch(error){if(!disposed)fail(error);}finally{busy=false;lock();}
  };
  const observer=new MutationObserver(()=>{if(!panel.isConnected){disposed=true;clear();clearInterval(timer);dialog?.close();observer.disconnect();}});observer.observe(document.body,{childList:true,subtree:true});
  return {form};
}
