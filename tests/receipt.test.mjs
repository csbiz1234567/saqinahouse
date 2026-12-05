import test from 'node:test';
import assert from 'node:assert/strict';
import {testReceipt,receiptUrl} from '../server/hosted-test-orders.js';
import {createHandler} from '../api/test-voucher.js';
const order='12345678-abcd-4321-aaaa-123456789abc',receipt='cs_test_'+'A'.repeat(50);
const member={id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'};
test('new Stripe return links contain only the order ID, with account sign-in required',()=>{
 for(const origin of ['https://saqinahouse.com','https://saqina-house.vercel.app']){
  assert.equal(receiptUrl(order,origin),origin+'/#test-order/'+order);
 }
});
test('receipt proof alone, missing membership and a different verified account cannot unlock an order',async()=>{
 let calls=0;
 const db=async(parts,...args)=>{calls++;assert.deepEqual(args,[order,receipt,member.id]);assert.match(parts.join('?'),/where id=\? and session_id=\? and member=\?/);return []};
 await assert.rejects(testReceipt({order,receipt},db),{status:401});assert.equal(calls,0);
 await assert.rejects(testReceipt({order,receipt},db,member),{status:404});
 for(const token of [undefined,order,receipt.replace('test','live')])await assert.rejects(testReceipt({order,receipt:token},db,member),{status:404});
});
test('every test order and checkout action verifies Peekaa before reading or creating anything',async()=>{
 let calls=0;
 const handler=createHandler({payments:{},verifyMember:async()=>{throw Object.assign(Error('Sign in with Peekaa'),{status:401})},readReceipt:()=>calls++,readOrders:()=>calls++,startCheckout:()=>calls++});
 for(const [method,body] of [['GET',{}],['POST',{action:'receipt',order,receipt}],['POST',{items:[{}]}]]){
  const res={setHeader(){},status(n){this.code=n;return this},json(v){this.body=v},end(){}};
  await handler({method,headers:{host:'saqinahouse.com',origin:'https://saqinahouse.com'},body},res);
  assert.equal(res.code,401);assert.equal(calls,0);
 }
});
