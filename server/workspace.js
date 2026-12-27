import {randomUUID} from 'node:crypto'
import {steps,remaining,parcelTrackingUrl} from '../src/fulfilment.js'
import {productCategories} from '../src/product-categories.js'
function check(ok,msg='Invalid change. Refresh and try again.'){if(!ok)throw Object.assign(Error(msg),{status:409})}
// The database stores the encoded bytes. Detect their type on both write and read.
export function photoType(bytes){
 if(bytes.length>=16&&bytes.toString('latin1',0,4)==='RIFF'&&bytes.toString('latin1',8,12)==='WEBP')return 'image/webp'
 if(bytes.length>=16&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217)return 'image/jpeg'
 return null
}
export async function manage(sql,b,actor,carrierEvent=null){
 return sql.begin(async t=>{
 const log=(action,detail)=>t`insert into saqina.activity(actor,action,details) values(${actor},${action},${t.json(detail)})`
 const {kind,id}=b
 check(['Edit','Add','Stock','Count','Order'].includes(kind))
 await t`select set_config('shop.actor',${actor},true),set_config('shop.reason',${kind},true)`
 if(kind==='Order'){
 await t`select set_config('shop.reason',${b.next+' '+id},true)`
 const [o]=b.sandbox===true?await t`select *,initcap(state) as payment from saqina.test_orders where id=${id} for update`:await t`select * from saqina.orders where id=${id} for update`
 if(b.sandbox===true&&o)o.items=[{id:'sqn-test-oil',qty:o.qty}]
 check(o?.payment==='Paid'&&o.fulfilment!=='Cancelled'&&(carrierEvent||(JSON.stringify(o.parcels)===JSON.stringify(b.previous)&&o.fulfilment===b.from)),'Order changed. Refresh before updating.')
 const p=o.parcels.find(x=>x.id===b.parcel)
 const {next,evidence='',courier='',tracking=''}=b
 check([courier,tracking,evidence].every(s=>typeof s==='string'&&s.length<=500))
 check(!b.parcel||p)
 if(carrierEvent){
 check(p&&p.courier===carrierEvent.courier&&p.tracking===carrierEvent.tracking&&carrierEvent.eventId&&Number.isFinite(Date.parse(carrierEvent.time)))
 if(p.timeline.some(e=>e.eventId===carrierEvent.eventId)||Date.parse(carrierEvent.time)<=Date.parse(p.timeline.at(-1).time||p.timeline.at(-1).at))return
 check(['In transit','Out for delivery','Delivered','Delivery exception'].includes(next))
 }
 check(steps[p?.status||o.fulfilment]?.includes(next))
 const event={...(carrierEvent?{time:carrierEvent.time,eventId:carrierEvent.eventId}:{}),next,actor,at:new Date().toISOString(),evidence}
 if(next==='Delivered')check(evidence.trim(),'Enter delivery evidence.')
 let state=next
 const move=async(i,n,r)=>{if(b.sandbox===true)return t`update saqina.test_stock set physical=physical+${n},reserved=reserved+${r} where singleton`;await t`update saqina.products set physical=physical+${n},reserved=reserved+${r} where id=${i.id}`}
 if(p){
 if(next==='Returned')for(const i of o.items)if(p.units[i.id])await move(i,p.units[i.id],0)
 p.status=next;p.timeline.push(event)
 }else if(next==='Shipped'){
 check(o.method==='Pickup'||(courier.trim()&&tracking.trim()),'Courier and tracking required.')
 const trackingUrl=parcelTrackingUrl(b.trackingUrl);
 check(b.trackingUrl===undefined||b.trackingUrl===''||trackingUrl,'Enter a valid HTTPS tracking link.');
 const units={}
 for(const i of remaining(o)){
 const n=b.units?.[i.id]??0
 check(Number.isInteger(n)&&n>=0&&n<=i.qty)
 if(n){await move(i,-n,-n);units[i.id]=n}
 }
 check(Object.keys(units).length,'Select units to dispatch.')
 o.parcels.push({id:randomUUID(),units,courier,tracking,...(trackingUrl?{trackingUrl}:{}),status:next,timeline:[event]})
 }else if(next==='Cancelled'){
 check(!o.parcels.length)
 for(const i of o.items)await move(i,0,-i.qty)
 }else check(!o.parcels.length)
 if(o.parcels.length)state=remaining(o).length?'Ready to ship':o.parcels.every(x=>x.status===o.parcels[0].status)?o.parcels[0].status:o.parcels.every(x=>['Delivered','Returned'].includes(x.status))?'Closed':'Split shipment'
 const stage=state==='Delivered'?'Completed':state
 if(b.sandbox===true){
 await t`update saqina.test_orders set parcels=${t.json(o.parcels)},fulfilment=${state},timeline=timeline||${t.json([{stage:next,actor,at:event.at}])}::jsonb where id=${id}`
 await log('Test · '+next,{id,evidence})
 return
 }
 await t`update saqina.orders set parcels=${t.json(o.parcels)},fulfilment=${state},stage=${stage} where id=${id}`
 await t`insert into saqina.events(order_id,stage) values(${id},${next})`
 await log(next,{id,parcel:b.parcel||o.parcels.at(-1)?.id||null,evidence})
 return
 }
 if(kind==='Count'){
  // One transaction for the whole shelf. A sale or another device may have
  // changed the balance since the owner counted it. Never apply a subset.
  const rows=b.rows
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=250,'Count up to 250 products at once.')
  const counts=rows.map(row=>{
   check(typeof row?.id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(row.id))
   check(Number.isInteger(row.rev)&&row.rev>=0&&row.rev<=2147483647)
   check(Number.isInteger(row.physical)&&row.physical>=0&&row.physical<=2147483647,'Enter a whole stock count.')
   return {id:row.id.toLowerCase(),rev:row.rev,physical:row.physical}
  })
  check(new Set(counts.map(x=>x.id)).size===counts.length,'Count each product only once.')
  const saved=await t`update saqina.products as product set physical=counts.physical
   from jsonb_to_recordset(${t.json(counts)}::jsonb) as counts(id uuid,rev integer,physical integer)
   where product.id=counts.id and product.revision=counts.rev
    and abs(product.physical-counts.physical) between 1 and 99999
   returning product.id`
  check(saved.length===counts.length,'Stock changed. No counts were saved.')
  return
 }
 if(kind==='Stock'){
 const n=b.qty
 check(Number.isInteger(n)&&n>0&&n<=99999&&typeof b.note==='string'&&b.note.trim()&&b.note.length<=300)
 const [a,c]=({Receive:[n,-n],Incoming:[0,n],'Reduce incoming':[0,-n],Increase:[n,0],Decrease:[-n,0]})[b.mode]||[]
 check(a!==undefined)
 await t`select set_config('shop.reason',${b.mode+' · '+b.note},true)`
 check((await t`update saqina.products set physical=physical+${a},incoming=incoming+${c} where id=${id} and revision=${b.rev} returning id`).length)
 return
 }
 const patch=b.patch
 for(const [k,v] of Object.entries(patch)){
 if(['visible','preorder','business'].includes(k))check(typeof v==='boolean')
 else if(['price','threshold','min_days','max_days'].includes(k))check(Number.isInteger(v)&&v>=(k==='price'?1:0)&&v<=100000000)
 else if(k==='category_key')check(productCategories.slice(1).some(([x])=>x===v))
 else if(k==='upload'){
 check(typeof v==='string')
 const bytes=Buffer.from(v,'base64')
 check(bytes.length<=160000&&photoType(bytes),'Choose a smaller, valid image.')
 const [pic]=await t`insert into saqina.photos(image) values(${bytes}) returning id`
 delete patch.upload;patch.photo='/api/shop?action=image&id='+pic.id
 }else check(['name','size','description','variant'].includes(k)&&typeof v==='string'&&v.length<=3000&&(k!=='name'||v.trim()))
 }
 if(kind==='Add'){
 check(patch.name?.trim(),'Enter a product name.')
 const physical=b.openingStock??0
 check(Number.isInteger(physical)&&physical>=0&&physical<=99999,'Check the opening stock.')
 await t`insert into saqina.products ${t({...patch,physical,eta:'Estimate pending',catalog_key:'sh-'+randomUUID(),available:0})}`
 }else{
 check(b.rows.length&&Object.keys(patch).length)
 for(const row of b.rows.sort((a,b)=>a.id.localeCompare(b.id)))check((await t`update saqina.products set ${t(patch)} where id=${row.id} and revision=${row.rev} returning id`).length)
 }
 })
}
