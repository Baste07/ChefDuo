// Same explicit whitespace set, NFC and Unicode lowercase as the SQL helper.
const whitespace=/[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+/gu;
export function categoryNameKey(name){
  if(typeof name!=='string')return '';
  return name.replace(whitespace,' ').replace(/^ +| +$/g,'').normalize('NFC').toLowerCase();
}
export function categoryNameError(categories,name,id){
  const key=categoryNameKey(name);
  if(!key)return 'Enter a category name.';
  return categories.some(c=>c.id!==id&&categoryNameKey(c.name)===key)?'A category with this name already exists. Choose a different name.':'';
}
export function assertCategoryNamesUnique(categories){
  const keys=new Set();
  for(const category of categories){
    const key=categoryNameKey(category.name);
    if(!key)throw Error('Enter a category name.');
    if(keys.has(key))throw Error('A category with this name already exists. Choose a different name.');
    keys.add(key);
  }
}
