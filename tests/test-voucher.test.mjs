import test from 'node:test';
import assert from 'node:assert/strict';
import {testVoucherCheckout} from '../server/test-voucher-checkout.js';
test('test checkout uses merchant prices and a verified member voucher',async()=>{
 const member={id:'customer',wallet:{benefits:[{id:'v1',available:true,label:'Tier voucher',percent:10}]}};
 const requests=[];
 const stripe={prices:{list:async q=>{assert.deepEqual(q.lookup_keys,['saqina-test-oil']);return {data:[{id:'price_fixture',livemode:false,currency:'sgd',type:'one_time'}]};}},
 coupons:{retrieve:async()=>{throw Object.assign(Error(),{code:'resource_missing'})},create:async c=>{requests.push(c);return {...c,livemode:false,valid:true}}},
 checkout:{sessions:{create:async s=>{requests.push(s);return {livemode:false,url:'https://checkout.stripe.com/test-fixture'}}}}};
 const args={stripe,member,items:[{id:'oil',qty:2,price:1}],voucherId:'v1',origin:'https://saqina-house.vercel.app'};
 await testVoucherCheckout(args);
 assert.deepEqual(requests[1].allowed_payment_method_types,['card','paynow']);
 assert.equal(requests[0].percent_off,10);assert.equal(requests[0].max_redemptions,1);
 assert.deepEqual(requests[1].discounts,[{coupon:requests[0].id}]);assert.deepEqual(requests[1].line_items,[{price:'price_fixture',quantity:2}]);
 await assert.rejects(testVoucherCheckout({...args,voucherId:'someone-elses'}));
 await assert.rejects(testVoucherCheckout({...args,items:[]}));
 stripe.coupons.retrieve=async()=>({livemode:false,valid:false,percent_off:10});
 await assert.rejects(testVoucherCheckout(args),/no longer/);
});
