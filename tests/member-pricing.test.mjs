import test from 'node:test';
import assert from 'node:assert/strict';
import {productOffer,merchandiseTotal,vipEligible} from '../src/member-pricing.js';
import {customerAction} from '../server/member-commerce.js';
const vip={plan_id:'7e33cc99-fd24-4d97-bcfb-c2acfa515852',active:true,starts_at:'2020-01-01',ends_at:'infinity',paid_cents:9900,discount_percent:20};
const wallet={joined:true,membership:vip};
test('membership must be paid in full, active and on the Saqina VIP plan',()=>{
 assert(vipEligible(wallet));
 for(const change of [{paid_cents:0},{paid_cents:9899},{plan_id:'other'},{active:false},{starts_at:'2999-01-01'},{ends_at:'2021-01-01'},{discount_percent:19.69}]){
  assert(!vipEligible({...wallet,membership:{...vip,...change}}));
 }
 for(const w of [null,{}, {joined:true,tier:'VIP'}, {...wallet,unavailable:true}])assert.equal(productOffer({discount:0},w).percent,0);
});
test('VIP and public offers do not compound',()=>{
 assert.equal(productOffer({discount:10},wallet).percent,20);
 assert.equal(productOffer({discount:30},wallet).percent,30);
 assert.equal(merchandiseTotal([{qty:2,price:19800}],productOffer({},wallet)),31680);
});
test('checkout independently checks membership and excludes shipping',async()=>{
 let charged,discounted,verified;
 const tx=async(parts,...values)=>{
  const sql=parts.join('');
  if(sql.includes('from saqina.settings'))return [{discount:0,rate:500,returns:'Policy'}];
  if(sql.includes('returning *'))return [{id:'oil',price:19800,name:'Oil'}];
  if(sql.includes('insert into saqina.orders'))discounted=values[4][0];
  return [];
 };
 tx.json=x=>x;
 const request={method:'POST',headers:{host:'saqinahouse.com',origin:'https://saqinahouse.com'}};
 const opts={action:'checkout',sql:{begin:fn=>fn(tx)},stripe:{checkout:{sessions:{create:async r=>{charged=r.line_items[0].price_data.unit_amount;return {url:'dummy'}}}}},origin:'mock',webhookSecret:'dummy',
  body:{total:16340,items:[{id:'oil',qty:1}],method:'Delivery',destination:'Test',wallet,discount:20},
  verifyMember:async(req,mode)=>{assert.equal(mode.identityOnly,false);return {id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',wallet:verified}}};
 await assert.rejects(customerAction(request,{json(){}},opts),/Pricing changed/);
 assert.equal(charged,undefined);
 verified=wallet;
 await customerAction(request,{json(){}},opts);
 assert.equal(charged,16340);
 assert.equal(discounted.price,15840);
 assert.equal(discounted.listPrice,19800);
});
