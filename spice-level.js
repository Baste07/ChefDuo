// Persisted unset is an absent key; zero is explicitly Not Spicy.
export const spiceLabels=['Not Spicy','Mild','Medium','Spicy','Extra Spicy','Extreme'];
export function spiceValue(row){
 if(!Object.hasOwn(row||{},'spice_level'))return null;
 const value=row.spice_level;
 if(!Number.isInteger(value)||value<0||value>5)throw Error('Spice level must be an integer from 0 to 5, or not specified.');
 return value;
}
export function spiceLabel(value){return value===undefined||value===null?'Not specified':spiceLabels[spiceValue({spice_level:value})];}
export function validateSpiceCatalog(catalog){
 if(!Array.isArray(catalog?.products)||!Array.isArray(catalog?.categories))throw Error('Invalid spice catalog shape.');
 for(const row of catalog.products)spiceValue(row);
 if(catalog.categories.some(row=>Object.hasOwn(row||{},'spice_level')))throw Error('Spice level is only available for products.');
}
export function spiceIcons(value,doc=document){
 const icons=doc.createElement('span');icons.className='spice-icons';icons.setAttribute('aria-hidden','true');
 for(let i=0;i<(value===0?1:value);i++){
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('focusable','false');
  const shape=doc.createElementNS(svg.namespaceURI,'path');
  shape.setAttribute('d',value===0?'M20 3C11 2 3 7 4 14c1 6 10 8 14 1 2-4 2-8 2-12ZM6 18 16 8':'M16 7c-2-2-5-1-6 2-1 4-4 7-8 8 6 4 14 0 17-6 1-3 0-4-3-4Z');
  shape.setAttribute('fill',value===0?'none':'currentColor');shape.setAttribute('stroke','currentColor');shape.setAttribute('stroke-width','1.7');shape.setAttribute('stroke-linecap','round');shape.setAttribute('stroke-linejoin','round');svg.append(shape);
  if(value!==0){const stem=doc.createElementNS(svg.namespaceURI,'path');stem.setAttribute('d','M16 7c-1-2 0-4 3-5');stem.setAttribute('fill','none');stem.setAttribute('stroke','currentColor');stem.setAttribute('stroke-width','2');stem.setAttribute('stroke-linecap','round');svg.append(stem);}
  icons.append(svg);
 }
 return icons;
}
export function spiceBadge(row,doc=document){
 const value=spiceValue(row);if(value===null)return null;
 const badge=doc.createElement('span');badge.className='spice-badge spice-badge--'+value;badge.setAttribute('aria-label','Spice level: '+spiceLabel(value));
 const label=doc.createElement('span');label.textContent=spiceLabel(value);badge.append(spiceIcons(value,doc),label);return badge;
}
