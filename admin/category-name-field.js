import {categoryNameError} from './category-names.js';

// Keep validity enforced from opening, but reveal errors only after interaction.
export function categoryNameField(input,categories,id){
  function validate(reveal=true){
    const message=categoryNameError(categories,input.value,id);
    input.setCustomValidity(message);
    if(message&&reveal)input.setAttribute('aria-invalid','true');
    else input.removeAttribute('aria-invalid');
    return !message;
  }
  input.addEventListener('input',()=>validate());
  input.addEventListener('blur',()=>validate());
  input.addEventListener('invalid',()=>validate());
  validate(false);
  return ()=>validate();
}
