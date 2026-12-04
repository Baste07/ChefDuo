import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adminRoute} from '../admin/navigation.js';
import {createPhotoState} from '../admin/photo-state.js';

const base=new URL('https://chefduo-admin.pages.dev/admin/');
test('category editor create and edit URLs resolve to the registered page',()=>{
 assert.equal(adminRoute(new URL('categories/new/',base),base),'categories/new');
 assert.equal(adminRoute(new URL('categories/new/?id=9b05d1f4-87ba-40f1-900c-4a5f615d09f4',base),base),'categories/new');
 assert.equal(adminRoute(new URL('categories/unknown/',base),base),null);
});
test('category photo upload state uses category wording and does not save data itself',async()=>{
 const state=createPhotoState({subject:'category',validate:async()=>{},upload:async()=> 'https://example.invalid/photo.png',preview:async()=> 'blob:preview'});
 await state.select({});
 assert.equal(state.snapshot.phase,'ready');
 assert.equal(state.snapshot.message,'Photo ready. Save category to keep your changes.');
 assert.equal(await state.selectedURL(),'https://example.invalid/photo.png');
 assert.equal(state.remove(),true);
 assert.equal(state.snapshot.message,'Photo removed. Save category to keep your changes.');
 state.dispose();
});
test('product photo state retains its existing default wording',async()=>{
 const state=createPhotoState({validate:async()=>{},upload:async()=> 'https://example.invalid/photo.png',preview:async()=> 'blob:preview'});
 await state.select({});
 assert.equal(state.snapshot.message,'Photo ready. Save product to keep your changes.');
 state.dispose();
});
