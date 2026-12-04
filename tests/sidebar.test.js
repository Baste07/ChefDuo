import test from 'node:test';
import assert from 'node:assert/strict';
import {isSidebarExpanded,isSidebarRouteActive} from '../admin/sidebar.js';

test('desktop sidebar starts collapsed and expands on hover, focus or pin',()=>{
  assert.equal(isSidebarExpanded(),false);
  assert.equal(isSidebarExpanded({hovered:true}),true);
  assert.equal(isSidebarExpanded({focused:true}),true);
  assert.equal(isSidebarExpanded({pinned:true}),true);
  assert.equal(isSidebarExpanded({focused:true,forcedCollapsed:true}),false);
});

test('mobile sidebar starts open and follows the explicit toggle',()=>{
  assert.equal(isSidebarExpanded({mobile:true}),true);
  assert.equal(isSidebarExpanded({mobile:true,mobileCollapsed:true}),false);
  assert.equal(isSidebarExpanded({mobile:true,mobileCollapsed:false}),true);
});

test('sidebar route highlights remain correct for every tested route',()=>{
  for(const route of ['','categories','categories/new','categories/example/edit'])
    assert.equal(isSidebarRouteActive(route.startsWith('categories')?'categories':route,route),true,route);
  for(const route of ['products','products/new','products/example/edit'])
    assert.equal(isSidebarRouteActive('products',route),true,route);
  for(const route of ['promotions','audit-logs','admins','settings'])
    assert.equal(isSidebarRouteActive(route,route),true,route);
  assert.equal(isSidebarRouteActive('categories','products'),false);
  assert.equal(isSidebarRouteActive('products','categories/new'),false);
});
