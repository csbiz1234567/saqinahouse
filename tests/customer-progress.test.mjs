import test from 'node:test';
import assert from 'node:assert/strict';
import {customerProgress} from '../server/customer-progress.js';
import {deliveryProgress,receiptProof} from '../src/order-progress.js';
import {listOrders,testReceipt} from '../server/hosted-test-orders.js';
const id='12345678-abcd-4321-aaaa-123456789abc',receipt='cs_test_'+'A'.repeat(50);
const fixture={id,state:'paid',fulfilment:'Shipped',timeline:[{stage:'Packing',at:'2026-12-05T03:00:00Z',actor:'private-staff-id'}],parcels:[{id:'private-parcel-id',courier:'Test courier',tracking:'TEST123',status:'Shipped',units:{privateProduct:1},timeline:[{next:'Shipped',at:'2026-12-05T04:00:00Z',actor:'private-staff-id',evidence:'private-proof'}]}]};
test('customer progress contains delivery status and references, never staff identity or proof',()=>{
 const view=customerProgress(fixture),json=JSON.stringify(view);
 for(const secret of ['private-staff-id','private-proof','private-parcel-id','privateProduct'])assert.ok(!json.includes(secret));
 assert.equal(view.parcels[0].tracking,'TEST123');
 assert.equal(view.parcels[0].timeline[0].stage,'Shipped');
 const html=deliveryProgress(view,v=>String(v));
 assert.match(html,/Delivery progress/);assert.match(html,/TEST123/);assert.match(html,/Packing/);
});
test('authenticated list remains scoped to the verified member and strips private event fields',async()=>{
 let calls=0;
 const db=async(parts,...args)=>{
  assert.deepEqual(args,['verified-member']);assert.match(parts.join('?'),/where member=\?/);calls++;
  return parts.join('').includes('limit 5')?[]:[fixture];
 };
 const orders=await listOrders('verified-member',db);
 assert.equal(calls,2);assert.equal(orders[0].fulfilment,'Shipped');assert.ok(!JSON.stringify(orders).includes('private-proof'));
});
test('signed-out receipt keeps exact session matching and the 48-hour limit for delivery history',async()=>{
 const db=async(parts,...args)=>{
  assert.deepEqual(args,[id,receipt]);assert.match(parts.join('?'),/where id=\? and session_id=\?/);assert.match(parts.join(''),/48 hours/);return [fixture];
 };
 const order=await testReceipt({order:id,receipt},db);
 assert.equal(order.fulfilment,'Shipped');assert.equal(order.parcels[0].tracking,'TEST123');assert.ok(!JSON.stringify(order).includes('private-proof'));
 await assert.rejects(testReceipt({order:id,receipt:'wrong'},db),{status:404});
});
test('receipt recovery requires both a valid order ID and the original test-payment proof',()=>{
 const storage=value=>({getItem:()=>value});
 assert.deepEqual(receiptProof(storage(JSON.stringify({order:id,receipt}))),{order:id,receipt});
 for(const value of [null,'broken',JSON.stringify({order:id}),JSON.stringify({order:id,receipt:'cs_live_'+'A'.repeat(50)})])assert.equal(receiptProof(storage(value)),null);
});
