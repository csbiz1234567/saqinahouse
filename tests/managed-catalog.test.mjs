import test from 'node:test';
import assert from 'node:assert/strict';
import {managedCatalog} from '../src/managed-catalog.js';
import {menuCatalog} from '../src/menu-catalog.js';

test('inventory edits keep catalogue links, category and display order', () => {
  const key='sqn-cell-repair';
  const edit={id:'inventory-row',catalog_key:key,name:'Edited oil',photo:'/new.jpg',price:null,available:3};
  const catalog=managedCatalog([edit]);
  assert.deepEqual(catalog.map(p=>p.id),menuCatalog.map(p=>p.id));
  const p=catalog.find(p=>p.id===key);
  assert.equal(p.name,edit.name);
  assert.equal(p.photo,edit.photo);
  assert.equal(p.category,'Face oils');
  assert.equal(p.catalogOnly,true);
  assert.equal(managedCatalog([{...edit,price:2000}]).find(p=>p.id===key).catalogOnly,false);
});
