import test from 'node:test';
import assert from 'node:assert/strict';
import {deliveryWindow} from '../src/fulfilment.js';
import {customerProgress} from '../server/customer-progress.js';
import {deliveryProgress,deliveryEstimate} from '../src/order-progress.js';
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
test('authenticated receipt requires the verified purchaser in addition to the original proof',async()=>{
 const member={id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'};
 const db=async(parts,...args)=>{
  assert.deepEqual(args,[id,receipt,member.id]);assert.match(parts.join('?'),/and member=\?/);return [fixture];
 };
 const order=await testReceipt({order:id,receipt},db,member);
 assert.equal(order.fulfilment,'Shipped');assert.equal(order.parcels[0].tracking,'TEST123');
 await assert.rejects(testReceipt({order:id,receipt},db),{status:401});
});

test('delivery estimates preserve Singapore dates and support existing paid orders',()=>{
 const range=deliveryWindow('2026-12-11T16:30:00Z',{min_days:1,max_days:3,business:true});
 assert.deepEqual(range,{from:'2026-12-14T15:59:59.999Z',through:'2026-12-16T15:59:59.999Z'});
 assert.equal(deliveryEstimate(range),'Estimated delivery 14 Dec 2026 – 16 Dec 2026');
 assert.equal(deliveryEstimate(null,range.through),'Estimated delivery by 16 Dec 2026');
 assert.equal(deliveryWindow('2026-12-11T16:30:00Z',{min_days:null,max_days:null}),null);
 const order={method:'Delivery',payment:'Paid',fulfilment:'Packing',items:[{name:'Synthetic oil',delivery:range}]};
 assert.match(deliveryProgress(order,String),/Estimated delivery/);
 for(const state of [{payment:'Pending'},{fulfilment:'Delivered'},{method:'Pickup'}]){
  assert.doesNotMatch(deliveryProgress({...order,...state},String),/Estimated delivery/);
 }
});

test('parcel links expose only valid HTTPS targets and retain old references',()=>{
 const order=customerProgress({parcels:[
  {tracking:'FIRST',trackingUrl:'https://courier.example/track/FIRST'},
  {tracking:'SECOND',trackingUrl:'javascript:alert(1)'},
  {tracking:'THIRD',trackingUrl:'https://user:password@courier.example/track'},
  {tracking:'LEGACY'}
 ]});
 const html=deliveryProgress(order,String);
 assert.match(html,/href="https:\/\/courier\.example\/track\/FIRST"/);
 assert.match(html,/Tracking reference: LEGACY/);
 assert.equal((html.match(/href=/g)||[]).length,1);
 assert.ok(!JSON.stringify(order).includes('password'));
});
