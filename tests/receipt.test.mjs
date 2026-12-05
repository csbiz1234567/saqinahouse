import test from 'node:test'
import assert from 'node:assert/strict'
import {testReceipt,receiptUrl} from '../server/hosted-test-orders.js'
const order='12345678-abcd-4321-aaaa-123456789abc',receipt='cs_test_'+'A'.repeat(50)
test('Stripe return requests a single sandbox receipt without Peekaa login',async()=>{
 assert.equal(receiptUrl(order),'https://saqina-house.vercel.app/#test-order/'+order+'?receipt={CHECKOUT_SESSION_ID}')
 for(const state of ['pending','paid']){
 const db=async(parts,...args)=>{
  assert.deepEqual(args,[order,receipt])
  assert.match(parts.join('?'),/where id=\? and session_id=\?/)
  assert.match(parts.join('?'),/48 hours/)
  assert.doesNotMatch(parts[0],/member|email|select \*/)
  return [{id:order,state}]
 }
 assert.equal((await testReceipt({order,receipt},db)).state,state)
 }
})
test('missing, live, expired or mismatched session cannot unlock an order',async()=>{
 for(const token of [undefined,order,receipt.replace('test','live'),receipt+'x']){
  await assert.rejects(testReceipt({order,receipt:token},async()=>[]),{status:404})
 }
})
