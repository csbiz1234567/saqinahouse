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

});

test('blank live sizes retain the original size and unpriced extra items stay out of checkout',()=>{
 const catalog=managedCatalog([{catalog_key:'youxi-2-1',size:null,price:null},{id:'new',price:null}]);
 assert.equal(catalog.find(p=>p.id==='youxi-2-1').size,'1L');
 assert.equal(catalog.find(p=>p.id==='new').catalogOnly,true);
});

test('all listed prices survive missing inventory prices without enabling checkout',()=>{
  const products=managedCatalog(menuCatalog.map(p=>({catalog_key:p.id,price:null,available:0})));
  assert.equal(products.length,65);
  assert.ok(products.every(p=>p.catalogOnly&&Number.isInteger(p.catalogPrice)&&p.catalogPrice>0));
  for(const [key,amount] of Object.entries({'youxi-2-1':11900,'youxi-2-7':4700,'youxi-2-18':7900,'youxi-2-54':13500,'youxi-5-27':4700,'youxi-6-40':4700})){
    assert.equal(products.find(p=>p.id===key).catalogPrice,amount);
  }
});
