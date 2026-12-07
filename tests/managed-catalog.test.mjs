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

test('SQN catalogue prices survive live inventory rows with pending checkout prices', () => {
  const oils = [
    ['sqn-lumiere', 12800],
    ['sqn-cell-repair', 19800]
  ];
  const catalog = managedCatalog(oils.map(([catalog_key]) => ({
    id: 'inventory-' + catalog_key, catalog_key, price: null, available: 0, visible: true
  })));
  for (const [id, price] of oils) {
    const oil = catalog.find(product => product.id === id);
    assert.equal(oil.catalogPrice, price);
    assert.equal(oil.price, null);
    assert.equal(oil.catalogOnly, true);
  }
  assert.equal(catalog.find(product => product.id.startsWith('youxi-')).catalogPrice, undefined);
});
