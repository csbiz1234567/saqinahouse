import test from 'node:test';
import assert from 'node:assert/strict';
import {splitBag,bagPage,deliveryError,decideMethod,quantityControls} from '../src/shopping-bag.js';
import {ordersView,checkoutResult} from '../src/customer-view.js';

const oil={id:'oil',name:'Oil',available:3,price:3200};
const held={id:'held',name:'Other product',available:0,price:9000};
const settings={delivery_enabled:true,pickup_enabled:true,rate:500,pickup:'Studio',returns:'Ask the shop'};
const options={ready:[{...oil,qty:2}],saved:[{...held,qty:1}],bag:{oil:2,held:1},settings,offer:{vip:false,percent:10},requests:'',help:'',wallet:'',login:'<button>Sign in</button>'};
test('Incomplete products, oversold lines and paused checkout do not enter a purchase',()=>{
 const products=[oil,held,{...oil,id:'price',price:0},{...oil,id:'catalog',catalogOnly:true}];
 const bag={oil:2,held:1,price:1,catalog:1};
 const {ready,saved}=splitBag(products,bag,false);
 assert.deepEqual(ready,[{...oil,qty:2}]);
 assert.deepEqual(saved.map(p=>p.id),['held','price','catalog']);
 assert.deepEqual(splitBag(products,bag,true).ready,[]);
 assert.deepEqual(splitBag([oil],{oil:4},false).saved,[{...oil,qty:4}]);
 for(const qty of [0,1.5,-1,'4',100])assert.deepEqual(splitBag([oil],{oil:qty},false),{ready:[],saved:[]});
 assert.match(quantityControls(oil,3),/Increase quantity of Oil" disabled/);
});
test('A paused store accepts enquiry quantities above stock, without changing purchase limits',()=>{
 const paused=bagPage({...options,ready:[],saved:[{...oil,qty:3}],bag:{oil:3},paused:true});
 assert.doesNotMatch(paused,/Increase quantity of Oil" disabled|<form/);
 assert.match(quantityControls(oil,99,true),/Increase quantity of Oil" disabled/);
 assert.match(quantityControls(oil,3,false),/Increase quantity of Oil" disabled/);
});
test('Sign-in appears once, address waits for sign-in, totals and discount exclude saved lines',()=>{
 const html=bagPage(options);
 assert.equal(html.match(/Sign in/g).length,1);
 assert.doesNotMatch(html,/name="recipient"|Continue to payment/);
 assert.match(html,/S\$57\.60/);assert.match(html,/−S\$6\.40/);
 assert.doesNotMatch(html,/S\$90\.00/);
 assert.match(html,/Saved for later/);
 const paid=bagPage({...options,member:{id:'customer'}});
 assert.match(paid,/name="recipient"/);assert.match(paid,/Continue to payment/);
 assert.doesNotMatch(paid,/Sign in/);
 assert.doesNotMatch(bagPage({...options,ready:[]}),/<form|Sign in|Continue to payment/);
});
test('Only enabled fulfilment methods are offered and pickup does not collect an address',()=>{
 const pickup={...settings,delivery_enabled:false};
 assert.equal(decideMethod(pickup),'Pickup');
 assert.equal(decideMethod({...settings,pickup_enabled:false}),'Delivery');
 assert.doesNotMatch(bagPage({...options,settings:pickup,member:{id:'customer'}}),/name="addressPostal"|value="Delivery"/);
 assert.equal(deliveryError({method:'Pickup'}),undefined);
});
test('An invalid contact, postal code or blank street leads to the first field that needs correction',()=>{
 const data={method:'Delivery',recipient:'Test Shopper',phone:'+65 8700 0007',addressPostal:'000000',addressStreet:'Demo street'};
 assert.equal(deliveryError(data),undefined);
 for(const [field,value] of [['recipient',' '],['phone','123'],['addressPostal','0000'],['addressStreet',' ']])assert.equal(deliveryError({...data,[field]:value})[0],field);
});
const pending={id:'active-order',payment:'Pending',method:'Pickup',total:3200,can_resume:true};
test('A success redirect alone cannot confirm payment or invite a second payment',()=>{
 const html=ordersView([pending],false,false,{id:pending.id,outcome:'success'});
 assert.match(html,/Checking payment/);assert.match(html,/Payment processing/);
 assert.doesNotMatch(html,/Payment received|Resume payment|Awaiting payment/);
 assert.equal(pending.can_resume,true);
 assert.equal(checkoutResult(undefined,'success'),'');
 assert.doesNotMatch(ordersView([pending],false,false,{id:'other',outcome:'success'}),/Checking payment/);
});
test('An interrupted checkout offers a safe resume, but a processing or paid one never does',()=>{
 const returned={id:pending.id,outcome:'cancel'};
 const html=ordersView([pending],false,false,returned);
 assert.match(html,/Payment not completed/);assert.match(html,/Resume payment/);
 const processing=ordersView([{...pending,processing:true}],false,false,returned);
 assert.match(processing,/Checking payment/);assert.doesNotMatch(processing,/Resume payment/);
 const paid=ordersView([{...pending,payment:'Paid'}],false,false,returned);
 assert.match(paid,/Payment received/);assert.doesNotMatch(paid,/Resume payment/);
 assert.match(checkoutResult({...pending,payment:'Expired'},'success'),/Return to bag/);
 assert.equal(checkoutResult({...pending,payment:'Paid',refunded_cents:3200},'success'),'');
});
