import{spiceValue,spiceLabel,spiceIcons}from'../spice-level.js';
export function spiceControl(item){
 const fieldset=document.createElement('fieldset');fieldset.className='product-section spice-control';
 const legend=document.createElement('legend');legend.textContent='Spice Level (optional)';
 const help=document.createElement('p');help.className='section-description';help.textContent='Choose one fixed level, or leave it not specified.';
 const choices=document.createElement('div');choices.className='spice-choices';const name='spice-'+crypto.randomUUID(),initial=spiceValue(item);
 for(const value of [null,0,1,2,3,4,5]){
  const label=document.createElement('label');label.className='spice-choice';const radio=document.createElement('input');radio.type='radio';radio.name=name;radio.value=value===null?'':String(value);radio.checked=value===initial;
  const content=document.createElement('span');content.className='spice-choice-content';if(value!==null)content.append(spiceIcons(value));const text=document.createElement('span');text.textContent=spiceLabel(value);content.append(text);label.append(radio,content);choices.append(label);
 }
 fieldset.append(legend,help,choices);return{element:fieldset,value:()=>{const selected=choices.querySelector('input:checked');return !selected||selected.value===''?null:Number(selected.value);}};
}
