import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testPurchase,refundPurchase,earned,wallet} from '../src/test-rewards.js';
test('partial, replayed, delivery-only and full refunds reconcile',()=>{
  const purchase=testPurchase('fixture',8500,500);
  const balance=()=>wallet([{purchase}],'fixture');
  assert.deepEqual(balance(),{points:80,stamps:1,tier:'Silver'});
  refundPurchase(purchase,'delivery',0,500);
  assert.equal(balance().points,80);
  refundPurchase(purchase,'partial',3500);
  refundPurchase(purchase,'partial',3500);
  assert.deepEqual(balance(),{points:45,stamps:0,tier:'Member'});
  assert.throws(()=>refundPurchase(purchase,'excess',4501));
  refundPurchase(purchase,'rest',4500);
  assert.deepEqual(balance(),{points:0,stamps:0,tier:'Member'});
});
test('guests never earn rewards and members have distinct balances',()=>{
  const purchase=testPurchase(null,8500,500);
  refundPurchase(purchase,'partial',1000);
  assert.deepEqual(earned(purchase),{points:0,stamps:0});
  const orders=[{purchase:testPurchase('A',4000,0)},{purchase:testPurchase('A',2000,0)},{purchase:testPurchase('B',1500,0)}];
  assert.deepEqual(wallet(orders,'A'),{points:60,stamps:0,tier:'Silver'});
});
