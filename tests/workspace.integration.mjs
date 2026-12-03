import postgres from 'postgres'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {manage} from '../server/workspace.js'
import {due} from '../src/fulfilment.js'
const db=process.env.OWNER_TEST_DB
assert.match(db||'',/^shreview[a-z0-9]*$/)
const sql=postgres({database:db,host:'127.0.0.1',port:45483,ssl:{rejectUnauthorized:true,ca:(await import('node:fs')).readFileSync(process.env.OWNER_TEST_CA)}})
const run=b=>manage(sql,b,'test-owner')
const id=randomUUID(),buyer=randomUUID()
try{
await sql`insert into saqina.products(id,name,price,available,physical,preorder,eta) values(${id},'Integration fixture',100,0,3,false,'test')`
const product=async()=> (await sql`select * from saqina.products where id=${id}`)[0]
const reserve=async()=>sql`update saqina.products set reserved=reserved+3 where id=${id} and available>=3 returning id`
assert.equal((await Promise.all([reserve(),reserve()])).flat().length,1)
assert.equal((await product()).available,0)
const order=async()=>{
 const [o]=await sql`insert into saqina.orders(id,buyer,items,total,method,destination,terms,payment,stage) values(gen_random_uuid(),${buyer},${sql.json([{id,qty:3,price:100}])},300,'Delivery','test','{}','Paid','Pre-order confirmed') returning *`
 return o
}
let o=await order()
const change=(next,units={},parcel='',evidence='')=>({kind:'Order',from:o.fulfilment,id:o.id,previous:o.parcels,next,units,parcel,evidence,courier:'sandbox',tracking:'test'})
async function advance(...args){
 const event=change(...args)
 await run(event)
 ;[o]=await sql`select * from saqina.orders where id=${o.id}`
 await assert.rejects(run(event))
}
await advance('Cancelled')
assert.equal((await product()).available,3)
await reserve();o=await order()
await advance('Packing');await advance('Ready to ship')
await assert.rejects(run(change('Shipped',{[id]:4})))
await advance('Shipped',{[id]:1});await advance('Shipped',{[id]:2})
assert.equal((await product()).physical,0)
assert.equal((await product()).reserved,0)
const parcel=o.parcels[0].id
const scan={courier:'sandbox',tracking:'test',time:new Date(Date.now()+2000).toISOString(),eventId:'carrier-1'}
const ingest=(next,ev)=>manage(sql,change(next,{},parcel),'carrier:sandbox',ev)
await ingest('In transit',scan)
await ingest('In transit',scan)
await ingest('Delivery exception',{...scan,eventId:'old',time:new Date(0).toISOString()})
;[o]=await sql`select * from saqina.orders where id=${o.id}`
assert.equal(o.parcels[0].timeline.length,2)
await advance('Out for delivery',{},parcel)
await assert.rejects(run(change('In transit',{},parcel)))
await assert.rejects(run(change('Delivered',{},parcel)))
await advance('Delivered',{},parcel,'proof')
await advance('Returned',{},parcel)
assert.equal((await product()).physical,1)
const rev=(await product()).revision
await assert.rejects(run({kind:'Edit',rows:[{id,rev},{id:randomUUID(),rev:0}],patch:{price:200}}))
assert.equal((await product()).price,100)
await run({kind:'Edit',rows:[{id,rev}],patch:{min_days:1,max_days:3,business:true}})
assert.equal((await product()).eta,'1–3 business days')
assert.equal(due('2026-12-04T10:00:00Z',await product()),'2026-12-09T15:59:59.999Z')
assert.equal((await product()).price,100)
console.log('Concurrent reserve, cancellation, split dispatch, insufficient units, delivery proof, replay, returns, bulk rollback and ETA passed')
}finally{await sql.end()}
