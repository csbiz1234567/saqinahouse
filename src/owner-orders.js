import {steps,remaining,fulfilmentLabel,buyerLabel,parcelTrackingUrl} from './fulfilment.js'
import {searchTerms} from './language.js'

const localDate=new Intl.DateTimeFormat('en-SG',{timeZone:'Asia/Singapore',day:'numeric',month:'short',year:'numeric'})
const date=value=>value&&Number.isFinite(Date.parse(value))?localDate.format(new Date(value)):''
const isRefunded=o=>o.refunded_cents>0&&o.refunded_cents>=o.total
const isPaid=o=>o.payment==='Paid'&&!isRefunded(o)
const done=status=>['Delivered','Returned','Cancelled','Closed'].includes(status)
const open=o=>isPaid(o)&&!done(o.fulfilment)
const pickup=o=>o.method==='Pickup'
const activeParcel=o=>open(o)&&o.parcels.some(p=>!done(p.status))
const hasIssue=o=>open(o)&&o.parcels.some(p=>p.status==='Delivery exception')
const needsPacking=o=>open(o)&&['Awaiting stock','Packing','Ready to ship'].includes(o.fulfilment)&&remaining(o).length>0

// A split order can still need packing while the courier has its first parcel.
// Only outstanding units count toward the next delivery deadline.
function deadline(o){
 if(!open(o)||o.method!=='Delivery')return Infinity
 return o.items.reduce((earliest,i)=>{
  const due=Date.parse(i.delivery?.through||i.due)
  if(!Number.isFinite(due)||due>=earliest)return earliest
  const finished=o.parcels.reduce((n,p)=>n+(done(p.status)?p.units[i.id]||0:0),0)
  return finished<i.qty?due:earliest
 },Infinity)
}

export function orderGroups(orders,tests,testOnly){
 if(testOnly)return {'Stripe test':tests}
 const now=Date.now()
 const sorted=orders.map(o=>{
  const due=deadline(o)
  const priority=hasIssue(o)||due<now?0:needsPacking(o)?1:open(o)?2:o.payment==='Pending'?3:4
  return {o,due,priority}
 }).sort((a,b)=>a.priority-b.priority||a.due-b.due)
 const all=sorted.map(row=>row.o)
 return {
  All:all,
  Dispatch:all.filter(needsPacking),
  Travelling:all.filter(o=>!pickup(o)&&activeParcel(o)),
  Pickup:all.filter(o=>pickup(o)&&activeParcel(o)),
  Pending:all.filter(o=>o.payment==='Pending'),
  Overdue:sorted.filter(row=>row.due<now).map(row=>row.o),
  Closed:all.filter(o=>done(o.fulfilment)||isRefunded(o)||['Expired','Failed','Refunded'].includes(o.payment)),
  'Stripe test':tests
 }
}

const filters={All:'All orders',Dispatch:'To prepare',Travelling:'With courier',Pickup:'Ready for pickup',Pending:'Unpaid',Overdue:'Overdue',Closed:'Closed','Stripe test':'Test orders'}
export function orderView(options){
 const {groups,queue,query='',E,testOnly}=options
 const tabs=Object.keys(groups).filter(k=>!['Overdue','Stripe test'].includes(k)||queue===k||groups[k].length)
 return `<div class="oo-filters">
  <label for="order-search">Find an order</label>
  <input type="search" id="order-search" value="${E(query)}" autocomplete="off" placeholder="Order number, customer, item or tracking">
  ${testOnly?'':`<div class="oo-tabs" role="group" aria-label="Filter orders">${tabs.map(k=>
   `<button type="button" data-do="queue:${k}" aria-pressed="${k===queue}"><span>${filters[k]}</span> <b>${groups[k].length}</b></button>`).join('')}</div>`}
 </div>
 ${queue==='Stripe test'?'<p class="oo-warning">Test orders only. Do not pack or send anything.</p>':''}
 <div id="order-list">${orderList(options)}</div>`
}

function matches(o,term){
 const phone=String(o.recipient_phone||'').replace(/\D/g,'')
 const values=[o.id,o.recipient_name,o.recipient_phone,phone,o.buyer_email,buyerLabel(o),o.destination,
  ...o.items.flatMap(i=>[searchTerms(i),i.catalog_key,i.variant,i.size]),...o.parcels.flatMap(p=>[p.courier,p.tracking])]
 const text=values.join(' ').toLowerCase()
 return term.trim().toLowerCase().replace(/^#/,'').split(/\s+/).every(word=>text.includes(word))
}

export function orderList(options){
 const {groups,queue,query='',testOnly,btn}=options
 const rows=groups[queue]||[]
 const list=query.trim()?rows.filter(o=>matches(o,query)):rows
 if(!list.length){
  const empty=query.trim()?'No matching orders':rows.length===0&&queue==='All'?'No orders yet':'Nothing in this list'
  const hint=query.trim()?'Try another name or clear the search.':queue==='All'?'New purchases will appear here. Paid orders that need attention come first.':''
  return `<div class="oo-empty" role="status"><h3>${empty}</h3>${hint?`<p>${hint}</p>`:''}
   ${!testOnly&&queue!=='All'?btn('See all orders','queue:All'):''}</div>`
 }
 return `<div class="oo-count" role="status">${list.length} matching</div>`+list.map(o=>orderCard(o,options)).join('')
}

function actionLabel(o,stage){
 switch(stage){
  case 'Packing':return 'Start packing'
  case 'Ready to ship':return 'Mark as packed'
  case 'Shipped':return pickup(o)?'Ready for pickup':'Add tracking & mark sent'
  case 'Delivered':return pickup(o)?'Mark as collected':'Mark as delivered'
  case 'Returned':return 'Return to stock'
  case 'Cancelled':return 'Cancel order'
  case 'Delivery exception':return 'Report delivery issue'
  case 'In transit':return 'Mark in transit'
  case 'Out for delivery':return 'Mark out for delivery'
 }
}

function allowed(o,p){
 if(o.payment!=='Paid'||o.fulfilment==='Cancelled'||(!p&&!needsPacking(o)))return []
 const choices=steps[p?.status||o.fulfilment]||[]
 return choices.filter(next=>{
  if(isRefunded(o))return !!p&&next==='Returned'
  if(next==='Cancelled')return !o.parcels.length
  return !pickup(o)||!['In transit','Out for delivery','Delivery exception'].includes(next)
 })
}

function actions(o,p,{btn,E}){
 const choices=allowed(o,p)
 if(!choices.length)return ''
 const main=p?(p.status==='Delivery exception'?'In transit':'Delivered'):choices[0]
 const secondary=choices.filter(k=>k!==main)
 const button=(k,cls)=>btn(E(actionLabel(o,k)),E('order:'+o.id+':'+k+':'+(p?.id||'')),cls)
 return `<div class="oo-actions">${choices.includes(main)?button(main,'primary'):''}
  ${secondary.length?`<details class="oo-more"><summary>More actions</summary>
   <div>${secondary.map(k=>button(k,['Cancelled','Returned'].includes(k)?'oo-danger':'')).join('')}</div>
  </details>`:''}</div>`
}

function itemName(i,E){
 const variant=[i.size,i.variant].filter(v=>v&&!String(i.name).includes(v)).join(' · ')
 return '<span>'+E(i.name)+'</span>'+(variant?'<small translate="no">'+E(variant)+'</small>':'')
}

function lineItems(items,E){
 return '<ul class="oo-items">'+items.map(i=>`<li><span>${itemName(i,E)}</span><strong>× ${E(i.qty)}</strong></li>`).join('')+'</ul>'
}

function shortages(o,{stockById,E,btn}){
 if(o.sandbox||!needsPacking(o)||!stockById)return ''
 return remaining(o).map(i=>{
  const product=stockById.get(i.id)
  if(!product||product.physical>=i.qty)return ''
  return '<div class="oo-shortage"><span>'+E(i.name)+'</span> · <span>'+product.physical+' on hand</span> · <span>'+i.qty+' needed</span>'+
   (product.incoming?btn('Receive incoming stock','stock:'+E(i.id)+':Receive'):btn('Update stock','stock:'+E(i.id)))+'</div>'
 }).join('')
}

function orderCard(o,options){
 const {E,money}=options
 const due=deadline(o),late=due<Date.now()
 const who=o.recipient_name||buyerLabel(o),phone=o.recipient_phone||''
 const number=phone.replace(/[\s-]/g,'')
 const paid=isRefunded(o)?'Refunded':o.payment
 const paymentMethod=o.payment_method&&({paynow:'PayNow',card:'Card'}[o.payment_method]||o.payment_method)
 const partialRefund=o.refunded_cents>0&&!isRefunded(o)
 const state=o.sandbox&&o.fulfilment==='Delivered'?'Completed':fulfilmentLabel(o,o.fulfilment)
 const parcelItems=p=>o.items.filter(i=>p.units[i.id]).map(i=>({...i,qty:p.units[i.id]}))
 const showDestination=open(o)&&o.destination
 return `<article class="oo-order" data-order-id="${E(o.id)}">
  <div class="oo-row">
   <h3><span translate="no">${E(who)}</span></h3><strong>${money(o.total)}</strong>
  </div>
  <div class="oo-meta"><span>#${E(o.id.slice(0,8))}</span><span>${date(o.created||o.created_at)}</span>
   <span>${E(o.method)}</span>${paymentMethod?`<span>${E(paymentMethod)}</span>`:''}</div>
  <div class="oo-badges">
   <span class="${isPaid(o)?'oo-paid':'oo-hold'}"><b>Payment</b> · <b>${E(paid)}</b></span>
   ${o.payment==='Paid'&&state?`<span>${E(state)}</span>`:''}
   ${Number.isFinite(due)?`<span class="${late?'oo-hold':''}"><b>${late?'Overdue':'Due'}</b> · ${date(new Date(due).toISOString())}</span>`:''}
  </div>
  ${o.payment==='Pending'?'<p class="oo-warning">Wait for payment before packing.</p>':''}
  ${partialRefund?`<p class="oo-warning">Partially refunded · ${money(o.refunded_cents)} <span>Check the items before proceeding.</span></p>`:''}
  ${isRefunded(o)?'<p class="oo-warning">Fully refunded. Do not send any more items.</p>':''}
  ${hasIssue(o)?'<p class="oo-warning">Contact the courier before updating this parcel.</p>':''}
  ${showDestination?`<p class="oo-address"><span translate="no">${E(o.destination)}</span></p>`:''}
  ${open(o)&&phone?(/^\+?\d{7,15}$/.test(number)?`<a class="oo-tel" href="tel:${E(number)}"><span>Call</span> · ${E(phone)}</a>`:`<span translate="no">${E(phone)}</span>`):''}
  ${!o.parcels.length||needsPacking(o)?
    (o.parcels.length?'<strong>Still to prepare</strong>':'')+lineItems(remaining(o),E)+shortages(o,options)+actions(o,null,options):''}
  ${o.parcels.map((p,index)=>{
   const url=!pickup(o)&&parcelTrackingUrl(p.trackingUrl)
   return `<div class="oo-parcel" data-key="parcel-${E(p.id)}">
    <strong>${pickup(o)?'Pickup':'Parcel'} ${index+1} · ${E(fulfilmentLabel(o,p.status))}</strong>
    ${!pickup(o)?`<p translate="no">${E([p.courier,p.tracking].filter(Boolean).join(' · '))}</p>`:''}
    ${url?`<a href="${E(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Track parcel</a>`:''}
    ${lineItems(parcelItems(p),E)}${actions(o,p,options)}
   </div>`
  }).join('')}
  <details class="oo-history"><summary>Order details & history</summary>
   <p translate="no">#${E(o.id)}</p>
   ${who!==buyerLabel(o)?`<p translate="no">${E(buyerLabel(o))}</p>`:''}
   ${!showDestination&&o.destination?`<p translate="no">${E(o.destination)}</p>`:''}
   ${!open(o)&&phone?`<p translate="no">${E(phone)}</p>`:''}
   ${o.items.map(i=>`<p><span>${E(i.name)}</span> × ${E(i.qty)} · ${money(i.price)} each${!pickup(o)&&i.eta?' · '+E(i.eta):''}</p>`).join('')}
   <p>${(o.history||[]).map(h=>`<span>${E(fulfilmentLabel(o,h.stage))}</span>`).join(' → ')}</p>
   ${o.parcels.map((p,index)=>(p.timeline||[]).map(e=>`<p>${pickup(o)?'Pickup':'Parcel'} ${index+1} · ${E(fulfilmentLabel(o,e.next))} · ${E(e.at)} <span translate="no">${E([e.actor,e.evidence].filter(Boolean).join(' · '))}</span></p>`).join('')).join('')}
  </details>
 </article>`
}

export function orderDialog({o,next,parcel='',modal,input,E,stockById}){
 const p=o?.parcels.find(x=>x.id===parcel)
 if(!o||(parcel&&!p)||!allowed(o,p).includes(next))return
 const send=next==='Shipped',collect=pickup(o)
 const toSend=send?remaining(o):[]
 const label=actionLabel(o,next)
 const help={
  Packing:'Check stock and set these items aside.',
  'Ready to ship':'Confirm that all the items are packed.',
  Shipped:collect?'Set these items aside for collection. Stock will be deducted.':'Confirm courier handoff. Stock will be deducted.',
  Delivered:collect?'Confirm that the customer collected these items.':'Confirm that the customer received this parcel.',
  Returned:'Only confirm after receiving all the items back. Stock will increase.',
  Cancelled:'This releases the reserved items and cancels the order.',
  'In transit':'Confirm the courier has the parcel.',
  'Out for delivery':'Confirm the courier is delivering the parcel today.',
  'Delivery exception':'Confirm that the courier reported a delivery issue.'
 }
 const destructive=['Cancelled','Returned'].includes(next)
 const items=p?o.items.filter(i=>p.units[i.id]).map(i=>({...i,qty:p.units[i.id]})):remaining(o)
 let body=`<div class="oo-review"><strong translate="no">${E(o.recipient_name||buyerLabel(o))}</strong>
  ${p?.tracking?`<p translate="no">${E(p.tracking)}</p>`:''}
  ${o.sandbox?'<p class="oo-warning">Test orders only. Do not pack or send anything.</p>':''}
  <p>${help[next]}</p>${send?'':lineItems(items,E)}</div>`
 if(send){
  if(!collect)body+=input('Courier','courier','','text','required maxlength="500"')+
    input('Tracking number','tracking','','text','required maxlength="500"')+
    input('Tracking link (optional)','trackingUrl','','url','maxlength="2000" placeholder="https://"')
  body+='<p>Change quantities only for a split order. Enter 0 for items going later.</p>'+
   toSend.map(i=>{
    const limit=Math.min(i.qty,(o.sandbox?null:stockById?.get(i.id)?.physical)??i.qty)
    const hint=limit<i.qty?' · <span>'+limit+' on hand</span>':''
    return input(itemName(i,E)+' · <span>Qty '+E(i.qty)+'</span>'+hint,E(i.id),i.qty,'number','required inputmode="numeric" step="1" min="0" max="'+E(limit)+'"')
   }).join('')
 }
 if(next==='Delivered')body+=input(collect?'Pickup confirmation or reference':'Delivery proof or reference','evidence','','text','required maxlength="500"')+'<p>Only the shop team can see this reference.</p>'
 if(destructive)body+='<p class="oo-warning">This does not issue a refund. Check Stripe separately.</p><label class="oo-confirm"><input type="checkbox" name="confirmed" required> <span>I understand the stock change.</span></label>'
 modal(`<span>${E(label)}</span> · #${E(o.id.slice(0,8))}`,body,E(send&&!collect?'Confirm dispatch':label),f=>{
  const units=Object.fromEntries(toSend.map(i=>[i.id,Number(f[i.id])]))
  const courier=send&&collect?'Pickup':f.courier?.trim()
  const tracking=f.tracking?.trim(),trackingUrl=f.trackingUrl?.trim(),evidence=f.evidence?.trim()
  if(send&&!collect&&(!courier||!tracking))throw Error('Enter the courier and tracking number.')
  if(trackingUrl&&!parcelTrackingUrl(trackingUrl))throw Error('Enter a valid HTTPS tracking link.')
  if(send&&(!toSend.some(i=>units[i.id]>0)||toSend.some(i=>!Number.isInteger(units[i.id])||units[i.id]<0||units[i.id]>i.qty)))throw Error('Choose at least one item and check the quantities.')
  if(!o.sandbox&&toSend.some(i=>units[i.id]>stockById?.get(i.id)?.physical))throw Error('Check the stock on hand before sending.')
  if(next==='Delivered'&&!evidence)throw Error('Enter a confirmation or proof reference.')
  if(destructive&&!f.confirmed)throw Error('Confirm the stock change to continue.')
  return {kind:'Order',sandbox:!!o.sandbox,id:o.id,next,parcel,previous:o.parcels,from:o.fulfilment,courier,tracking,trackingUrl,evidence,units}
 })
}
