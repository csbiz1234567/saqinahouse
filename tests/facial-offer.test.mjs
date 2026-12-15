import test from 'node:test';
import assert from 'node:assert/strict';
import {estimate,offerMeter,facialPrompt} from '../src/facial-offer.js';
const p={id:'sqn-lumiere',category:'Face oils',name:'Lumière Face Oil',price:12500,available:6};
const bag=n=>({[p.id]:n});
test('one-bill estimate follows quantities, caps at threshold and applies member prices',()=>{
 assert.deepEqual(estimate([p],bag(3),{percent:0}),{amount:37500,remaining:12500});
 assert.deepEqual(estimate([p],bag(4),{percent:0}),{amount:50000,remaining:0});
 assert.deepEqual(estimate([p],bag(4),{percent:20,vip:true}),{amount:40000,remaining:10000});
 assert.match(offerMeter([p],bag(6),{percent:0},String),/value="50000".*max="50000"/);
});
test('saved, out of stock, unrelated and non-face products do not increase spend',()=>{
 for(const patch of [{catalogOnly:true},{available:1},{id:'test'},{price:null},{name:'Body cream'},{category_key:'dressings'}]){
  const item={...p,...patch};
  assert.equal(estimate([item],{[item.id]:2},{percent:0}),null);
 }
 assert.equal(facialPrompt({...p,id:'test'}),'');
 assert.match(facialPrompt(p),/facials\/offer/);
});
