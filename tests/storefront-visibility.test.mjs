import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listedInStore} from '../src/storefront-visibility.js';
import {menuCatalog} from '../src/menu-catalog.js';
import {categoryOf} from '../src/product-categories.js';
import {memberCheckout} from '../server/member-commerce.js';

const excluded = ['youxi-5-26','youxi-8-10','youxi-8-17'];
test('hide only the three specified listings in both menu and inventory data',()=>{
  assert.deepEqual(menuCatalog.filter(p=>!listedInStore(p)).map(p=>p.id),excluded);
  for (const p of menuCatalog) {
    assert.equal(listedInStore({id:'row-id',catalog_key:p.id}),!excluded.includes(p.id));
  }
});

test('English and Chinese tea names default to Wellness',()=>{
  for(const name of ['Fu Tea','Fu Brick Tea','茯茶','茯砖茶'])assert.equal(categoryOf({name}),'wellness');
  assert.equal(categoryOf({name:'Tea Tree Cleanser'}),'cleansers');
});

test('checkout rejects a hidden inventory row before creating an order or payment',async()=>{
  const uuid='aaaa1111-1111-4111-8111-111111111111';
  for (const catalog_key of excluded) {
    const tx=async ([query])=>{
      if(query.startsWith('select * from saqina.settings'))return [{pickup:'Test'}];
      if(query.startsWith('select set_config'))return [];
      if(query.startsWith('update saqina.products'))return [{catalog_key,id:uuid,price:100}];
      assert.fail('Unexpected order write');
    };
    const options={sql:{begin:callback=>callback(tx)},stripe:{},origin:'http://localhost',webhookSecret:'test'};
    for(const id of [catalog_key,uuid]){
      await assert.rejects(memberCheckout(options,{id:uuid},{method:'Pickup',items:[{id,qty:1}],total:100}),/Availability changed/);
    }
  }
});
