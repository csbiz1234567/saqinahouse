import {test} from 'node:test'
import assert from 'node:assert/strict'
import {orderGroups,orderList,orderView,orderDialog} from '../src/owner-orders.js'
import {orderCopy} from '../src/owner-orders-zh.js'

const E=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>'S$'+(n/100).toFixed(2)
const btn=(label,key,cls)=>`<button data-do="${key}" class="${cls}">${label}</button>`
const item={id:'cream',name:'Rose cream',size:'50 ml',variant:'Sensitive',qty:3,price:700,due:'2100-02-02T00:00:00Z'}
const order={id:'o1234567-long',recipient_name:'Demo Shopper',recipient_phone:'8700 0007',
 buyer_email:'buyer@example.test',items:[item],method:'Delivery',payment:'Paid',payment_method:'paynow',
 fulfilment:'Ready to ship',destination:'Test Lane',total:2100,parcels:[],history:[]}
const parcel={id:'p1',status:'Shipped',courier:'Test Post',units:{cream:3},tracking:'TEST123'}
const shipped={...order,fulfilment:'Shipped',parcels:[parcel]}
const html=(o,query='')=>orderList({groups:orderGroups([o],[]),queue:'All',query,E,money,btn})
function dialog(o,next,parcel=''){
 let result
 const input=(label,name)=>'<label>'+label+'<input name="'+name+'"></label>'
 orderDialog({o,next,parcel,E,money,input,modal:(title,body,save,submit)=>{result={title,body,save,submit}}})
 return result
}

test('the queue puts outstanding late units first and keeps split orders in both work lists',()=>{
 const split={...order,parcels:[{...parcel,units:{cream:2}}],items:[{...item,due:'2020-01-01'}]}
 const done={...split,fulfilment:'Delivered',parcels:[{...parcel,status:'Delivered'}]}
 const pickup={...shipped,method:'Pickup'}
 const pending={...order,payment:'Pending'}
 const groups=orderGroups([done,order,pending,pickup,split],[])
 assert.equal(groups.All[0],split)
 assert.deepEqual(groups.Overdue,[split])
 assert.deepEqual(groups.Dispatch,[split,order])
 assert.deepEqual(groups.Travelling,[split])
 assert.deepEqual(groups.Pickup,[pickup])
 assert.deepEqual(groups.Pending,[pending])
 assert.deepEqual(groups.Closed,[done])
 assert.match(html(split),/Still to prepare/)
 assert.match(html(split),/× 1/)
 assert.doesNotMatch(html(split),/Cancel order/)
})

test('search by order, product, buyer, recipient, courier or tracking number and preserve private details as text',()=>{
 for(const term of ['#o123','cream','buyer@','Shopper','test post','test123','87000007','Sensitive'])assert.match(html(shipped,term),/data-order-id/)
 assert.match(html(order,'unknown'),/No matching orders/)
 assert.match(html(order),/50 ml · Sensitive/)
 const dirty={...shipped,recipient_name:'<script>',destination:'"><img>',parcels:[{...parcel,trackingUrl:'javascript:alert(1)',tracking:'<iframe>'}]}
 assert.doesNotMatch(html(dirty),/<script|<iframe|<img|javascript:/)
 assert.match(html(dirty),/&lt;script&gt;/)
 assert.match(html({...shipped,parcels:[{...parcel,trackingUrl:'https://example.test/track'}]}),/Track parcel/)
})

test('unpaid, refunded and cancelled orders cannot be packed or sent',()=>{
 for(const o of [{...order,payment:'Pending'},{...order,refunded_cents:order.total},{...order,fulfilment:'Cancelled'}]){
  assert.doesNotMatch(html(o),/data-do="order:/)
  assert.equal(dialog(o,'Shipped'),undefined)
 }
 const refunded={...shipped,refunded_cents:order.total}
 assert.doesNotMatch(html(refunded),/Mark as delivered/)
 assert.match(html(refunded),/Return to stock/)
 assert.equal(dialog(refunded,'Delivered',parcel.id),undefined)
})

test('dispatch validates quantities, courier and a safe tracking link, and sends the original revision for stale checks',()=>{
 const {submit}=dialog(order,'Shipped')
 const fields={cream:'2',courier:' Post ',tracking:' ref ',trackingUrl:'https://example.test/'}
 assert.throws(()=>submit({...fields,tracking:' '}),/tracking number/)
 assert.throws(()=>submit({...fields,trackingUrl:'http://example.test'}),/HTTPS/)
 for(const n of ['0','-1','1.5','4'])assert.throws(()=>submit({...fields,cream:n}),/quantities/)
 const payload=submit(fields)
 assert.deepEqual(payload.units,{cream:2})
 assert.equal(payload.previous,order.parcels)
 assert.equal(payload.from,order.fulfilment)
 assert.equal(payload.courier,'Post')
 assert.equal(payload.tracking,'ref')
})

test('pickup has no courier steps and confirms collection with a reference',()=>{
 const pickup={...order,method:'Pickup'}
 const send=dialog(pickup,'Shipped')
 assert.doesNotMatch(send.body,/name="tracking|name="courier/)
 assert.equal(send.submit({cream:'3'}).courier,'Pickup')
 const ready={...shipped,method:'Pickup'}
 assert.doesNotMatch(html(ready),/Mark in transit|out for delivery|Shipped/)
 assert.match(html(ready),/Mark as collected/)
 assert.equal(dialog(ready,'In transit','p1'),undefined)
 const collect=dialog(ready,'Delivered','p1')
 assert.throws(()=>collect.submit({evidence:' '}),/reference/)
 assert.equal(collect.submit({evidence:' checked '}).evidence,'checked')
})

test('stock reversals need explicit acknowledgement and refer to the correct parcel',()=>{
 assert.equal(dialog(shipped,'Returned','wrong'),undefined)
 assert.equal(dialog(shipped,'Cancelled'),undefined)
 for(const d of [dialog(shipped,'Returned','p1'),dialog(order,'Cancelled')]){
  assert.match(d.body,/does not issue a refund/)
  assert.throws(()=>d.submit({}),/stock change/)
  const payload=d.submit({confirmed:'on'})
  assert.equal(payload.parcel,payload.next==='Returned'?'p1':'')
 }
})

test('test orders stay isolated with clear warnings',()=>{
 const demo={...order,sandbox:true,id:'demo'}
 const groups=orderGroups([order],[demo],true)
 assert.deepEqual(Object.keys(groups),['Stripe test'])
 const page=orderView({groups,testOnly:true,queue:'Stripe test',E,money,btn})
 assert.match(page,/Do not pack or send/)
 assert.doesNotMatch(page,/o1234567/)
 assert.equal(dialog(demo,'Shipped').submit({cream:'1',courier:'Test',tracking:'abc'}).sandbox,true)
 assert.ok(orderCopy['Ready for pickup'])
})
test('short stock links to receiving and caps the dispatch quantity at actual units on hand',()=>{
 const stockById=new Map([['cream',{id:'cream',physical:1,incoming:2}]])
 const list=orderList({groups:orderGroups([order],[]),queue:'All',E,money,btn,stockById})
 assert.match(list,/stock:cream:Receive/)
 let submit
 orderDialog({o:order,next:'Shipped',stockById,E,input:()=>'',modal:(_title,_body,_label,save)=>{submit=save}})
 const values={tracking:'t1',courier:'Local'}
 assert.throws(()=>submit({...values,cream:'2'}),/stock on hand/)
 assert.deepEqual(submit({...values,cream:'1'}).units,{cream:1})
})
