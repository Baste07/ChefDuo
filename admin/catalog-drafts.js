import{validateSpiceCatalog}from'../spice-level.js';
import {applyCategoryOrder} from './category-order.js';
import {newLabel,validateLabels} from './promotions.js';
import {assertCategoryNamesUnique} from './category-names.js';
import {applyProductOrder} from './product-order.js';
import {uploadImage} from './image-upload.js';
import {parseCentavos,validateSnapshot} from '../catalog-protocol.js';
export {parseCentavos};
const tables={menu_products:'products',menu_categories:'categories'};
function orderedCatalog(catalog){
  const view=structuredClone(catalog);
  for(const key of ['products','categories'])view[key].sort((a,b)=>a.sort_order-b.sort_order||a.id.localeCompare(b.id));
  return view;
}
export class CatalogDrafts {
  constructor(client,{imageEditing=true,existingItemsOnly=false,capabilityRead=false}={}){this.client=client;this.requestImages=imageEditing;this.requestNewItems=!existingItemsOnly;this.imageEditing=false;this.existingItemsOnly=true;this.capabilityRead=capabilityRead;this.editingEnabled=false;this.publishingEnabled=false;this.newProducts=false;this.categoryEditing=false;}
  async rpc(action,payload=null){
    if(['save','restore','restore_publish','delete_item','undo_item'].includes(action)&&!this.editingEnabled)throw Error('Product draft editing is disabled.');
    if(['publish','restore_publish'].includes(action)&&!this.publishingEnabled)throw Error('Menu publishing is disabled.');
    if(action==='save'){validateSpiceCatalog(payload);assertCategoryNamesUnique(payload.categories);for(const key of['products','categories'])for(const row of payload[key])validateLabels(row.promotions||[]);}
    const {data,error}=await this.client.rpc('chefduo_catalog_admin',{p_action:action,p_expected:this.version??null,p_payload:payload});
    if(error)throw Object.assign(Error(error.message),{code:error.code});
    return data;
  }
  async read(){
    if(this.capabilityRead){
      const {data:cap,error}=await this.client.rpc('chefduo_catalog_capabilities');if(error||typeof cap?.product_editing!=='boolean')throw Error('Catalog access could not be verified.');
      this.editingEnabled=cap.product_editing===true;
      this.publishingEnabled=typeof cap.publishing==='boolean'?cap.publishing:this.editingEnabled;
      this.categoryEditing=this.editingEnabled&&(typeof cap.category_editing==='boolean'?cap.category_editing:true);
      this.newProducts=this.editingEnabled&&cap.new_products===true;
      this.imageEditing=this.requestImages&&cap.image_editing===true;
      this.existingItemsOnly=!(this.requestNewItems&&cap.new_items===true);
      if(!this.editingEnabled&&!this.publishingEnabled){
        const {data,error}=await this.client.rpc('chefduo_catalog_snapshot');if(error)throw Error('Published catalog is unavailable.');
        const published=await validateSnapshot(data,this.sequence||0);this.version=null;this.sequence=published.sequence;this.catalog=published.payload;
      }
    }
    if(this.editingEnabled||this.publishingEnabled){const r=await this.rpc('read');this.version=r.version;this.sequence=r.sequence;this.catalog=r.catalog;}
    validateSpiceCatalog(this.catalog);this.undoNeedsRefresh=false;return orderedCatalog(this.catalog);
  }
  view(){return orderedCatalog(this.catalog);}
  async save(table,payload,id,options={}){
    if(options.expectedVersion!==undefined&&options.expectedVersion!==this.version)throw Error('Draft changed. Reload before arranging items.');
    const key=tables[table];if(!key)throw Error('Unsupported catalog table');
    const catalog=structuredClone(this.catalog);
    const index=id?catalog[key].findIndex(r=>r.id===id):-1;
    if(key==='categories'&&!this.categoryEditing)throw Error('Category changes remain disabled.');
    if(key==='products'&&index<0&&!this.newProducts)throw Error('Adding products is disabled.');
    if(!this.imageEditing&&index>=0&&['image_url','image_path'].some(k=>Object.hasOwn(payload,k)&&payload[k]!==catalog[key][index]?.[k]))throw Error('Image references are locked in this release.');
    if(id&&index<0)throw Error('Refresh: draft item not found');
    const row=index<0?{id:crypto.randomUUID(),description:'',image_url:'/assets/product-placeholder.png',image_path:null,status:'published',sort_order:0,updated_at:new Date().toISOString(),...(key==='products'?{legacy_key:null,price_cents:0,variants:[],flavors:[],featured_order:null}:{}),...payload}:{...catalog[key][index],...payload};
    if(key==='products'&&Object.hasOwn(payload,'spice_level')&&payload.spice_level===null)delete row.spice_level;
    if(index<0){if(!Object.hasOwn(row,'promotions'))row.promotions=[newLabel('NEW','first_publication')];if(key==='products'&&!row.legacy_key)row.legacy_key='d1-'+row.id;catalog[key].push(row);}else catalog[key][index]=row;
    if(options.arrangement){if(key!=='products')throw Error('Product arrangement only.');applyProductOrder(catalog,{categoryId:row.category_id,ids:options.arrangement,sourceCategory:index>=0?this.catalog.products[index].category_id:null});}
    if(options.categoryArrangement){if(key!=='categories')throw Error('Category arrangement only.');applyCategoryOrder(catalog,options.categoryArrangement);}
    await this.rpc('save',catalog);await this.read();return row;
  }
  async arrangeProducts(categoryId,ids,expectedVersion){
    if(expectedVersion!==this.version)throw Error('Draft changed. Reload before arranging items.');
    if(!this.catalog.categories.some(c=>c.id===categoryId))throw Error('Category not found.');
    const next=structuredClone(this.catalog);applyProductOrder(next,{categoryId,ids});
    await this.rpc('save',next);await this.read();return this.view();
  }
  async arrangeCategories(ids,expectedVersion){
    if(!this.categoryEditing)throw Error('Category changes remain disabled.');
    if(expectedVersion!==this.version)throw Error('Draft changed. Reload before arranging categories.');
    const next=structuredClone(this.catalog);applyCategoryOrder(next,ids);
    await this.rpc('save',next);await this.read();return this.view();
  }
  async remove(table,item,confirmationName,expectedVersion=this.version){
    if(expectedVersion!==this.version)throw Error('Draft changed. Reload before deleting.');
    const kind=tables[table];if(!kind)throw Error('Unsupported catalog table');
    if(kind==='categories'&&!this.categoryEditing)throw Error('Category changes remain disabled.');
    if(confirmationName!==item.name)throw Error('Type the exact item name to confirm deletion.');
    const response=await this.rpc('delete_item',{kind,id:item.id,confirmation_name:confirmationName,expected_sequence:this.sequence});
    if(response.deleted!==true||response.id!==item.id||response.kind!==kind)throw Error('Deletion was not confirmed. Reload before trying again.');
    await this.read();if(this.version!==response.version||this.sequence!==response.sequence)throw Error('The current draft must be checked before continuing.');return response;
  }
  async undoItem(kind,id,{version,sequence,publishedDigest,reviewDigest}){
    if(this.undoPending||this.undoNeedsRefresh)throw Error('Refresh the preview before Undo.');
    if(!this.editingEnabled||kind==='categories'&&!this.categoryEditing)throw Object.assign(Error('Draft editing is disabled.'),{code:'42501'});
    if(!['products','categories'].includes(kind)||!/^[a-f0-9-]{36}$/.test(id)||!Number.isSafeInteger(version)||!Number.isSafeInteger(sequence)||version!==this.version||sequence!==this.sequence||![publishedDigest,reviewDigest].every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)))throw Object.assign(Error('Stale or invalid preview.'),{code:'40001'});
    this.undoPending=true;this.undoNeedsRefresh=true;
    try{
      const r=await this.rpc('undo_item',{kind,id,expected_sequence:sequence,published_digest:publishedDigest,review_digest:reviewDigest});
      if(typeof r?.undone!=='boolean'||r.no_op!==!r.undone||r.published!==false||r.id!==id||r.kind!==kind||r.sequence!==sequence||r.version!==version+Number(r.undone))throw Error('Undo was not confirmed. Refresh before continuing.');
      await this.read();if(this.version!==r.version||this.sequence!==sequence)throw Error('The draft changed. Refresh the preview.');return r;
    }finally{this.undoPending=false;}
  }
  async previewRestoreAndPublish(snapshot){return this.rpc('preview_restore_publish',{event_id:snapshot.event_id,snapshot_side:snapshot.snapshot_side,digest:snapshot.digest,expected_sequence:this.sequence});}
  async restoreAndPublish(snapshot){
    const version=this.version,sequence=this.sequence;
    const response=await this.rpc('restore_publish',{event_id:snapshot.event_id,snapshot_side:snapshot.snapshot_side,digest:snapshot.digest,expected_sequence:sequence,public_digest:snapshot.public_digest,promotion_protocol:1});
    if(typeof response.restored!=='boolean'||typeof response.published!=='boolean'||response.review_digest!==snapshot.public_digest||!/^[a-f0-9]{64}$/.test(response.public_digest)||response.version!==version+Number(response.restored)+Number(response.published)||response.sequence!==sequence+Number(response.published))throw Error('Restore and publication were not confirmed. Reload before trying again.');
    await this.read();if(this.version!==response.version||this.sequence!==response.sequence)throw Error('The current draft must be checked before continuing.');
    const {data,error}=await this.client.rpc('chefduo_catalog_snapshot');if(error)throw Error('The live menu could not be checked. Reload before trying again.');
    const published=await validateSnapshot(data,response.sequence);if(published.sequence!==response.sequence||published.digest!==response.public_digest)throw Error('The live menu changed. Reload before trying again.');return response;
  }
  async previewPublication(){return this.rpc('preview_publish');}
  async publish(){const r=await this.rpc('publish');await this.read();return r;}
  async events({beforeId,limit=25}={}){return this.rpc('events',{limit,...(beforeId!==undefined?{before_id:beforeId}:{})});}
  async published({allowUnavailable=false}={}){
    const {data,error}=await this.client.rpc('chefduo_catalog_snapshot');
    if(error)throw Error('The published menu could not be verified. Review was stopped.');
    const snapshot=await validateSnapshot(data,this.sequence||0);
    if(snapshot.state!=='available'&&!allowUnavailable)throw Error('The published menu is unavailable. Review was stopped.');
    return snapshot;
  }
  async recoveryOptions(){return this.rpc('recovery_options');}
  async previewRecovery(snapshot){return this.rpc('preview_restore',{event_id:snapshot.event_id,snapshot_side:snapshot.snapshot_side,digest:snapshot.digest});}
  async restore(snapshot){
    const payload=typeof snapshot==='number'?{event_id:snapshot}:{event_id:snapshot.event_id,snapshot_side:snapshot.snapshot_side,digest:snapshot.digest};
    await this.rpc('restore',payload);return this.read();
  }
  async upload(file, options){
    if(!this.imageEditing)throw Error('Image uploads and replacements are disabled.');
    return uploadImage(this.client,file,options);
  }
}
