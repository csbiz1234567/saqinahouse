import test from 'node:test';
import assert from 'node:assert/strict';
import {orderCard,ordersView,accountView} from '../src/customer-view.js';

const order={id:'abc12345',payment:'Paid',method:'Delivery',total:1400,fulfilment:'Shipped',items:[{name:'Oil',qty:1,due:'2026-12-15'}]};
test('One delivery update per event with a safe tracking link',()=>{
 const timeline=[{stage:'Shipped',at:'2026-12-11T03:00:00Z'}];
 const html=orderCard({...order,history:timeline,parcels:[{timeline,trackingUrl:'https://example.org/parcel'}]});
 assert.equal(html.match(/<time>/g).length,1);
 assert.match(html,/Estimated delivery by/);
 assert.match(html,/Track parcel/);
 assert.match(html,/S\$14.00/);
});
test('Customer and carrier text cannot create markup or executable links',()=>{
 const html=orderCard({...order,items:[{name:'<script>',qty:1}],parcels:[{trackingUrl:'javascript:alert(1)',courier:'<img>'}]});
 assert.doesNotMatch(html,/<script>|<img>|javascript:/);
 assert.doesNotMatch(accountView({name:'<img>'},'',[],false),/<img>/);
});
test('No delivery promises for cancelled, exceptional, finished or unpaid purchases',()=>{
 for(const fulfilment of ['Delivered','Returned','Closed','Cancelled','Delivery exception']){
  const html=orderCard({...order,fulfilment});
  assert.doesNotMatch(html,/Estimated delivery/);
  if(fulfilment==='Closed')assert.doesNotMatch(html,/Delivered/);
 }
 assert.match(orderCard({...order,payment:'Pending'}),/Awaiting payment/);
 assert.doesNotMatch(orderCard({...order,payment:'Pending'}),/Estimated delivery|sh-steps/);
});
test('Collection has its own progress steps',()=>{
 const html=orderCard({...order,method:'Pickup',fulfilment:'Ready for pickup'});
 assert.match(html,/Collected/);
 assert.doesNotMatch(html,/Estimated delivery|Shipped/);
});
test('Failed order reads never tell customers they have no orders',()=>{
 assert.doesNotMatch(ordersView([],true,false),/No orders yet/);
 assert.match(ordersView([],false,false),/No orders yet/);
});
