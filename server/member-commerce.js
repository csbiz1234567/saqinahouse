import {listedInStore} from '../src/storefront-visibility.js';
import {productOffer,merchandiseTotal,unitPrice} from '../src/member-pricing.js';
import {randomUUID} from 'node:crypto';
import {productDelivery} from '../src/fulfilment.js';
import {customerProgress} from './customer-progress.js';
import {memberFor,memberId,sameOrigin} from './peekaa-identity.js';
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max?n:fail('Check quantity or amount.');
export async function memberOrders(sql,member){
 const id=memberId(member);
 return (await sql`select o.id,o.created,o.stage,o.payment,o.fulfilment,o.items,o.total,o.method,o.destination,o.parcels,
 coalesce((select jsonb_agg(jsonb_build_object('stage',e.stage,'created',e.created) order by e.id) from saqina.events e where e.order_id=o.id),'[]') as history
 from saqina.orders o where o.peekaa_member=${id} order by o.created desc`).map(customerProgress);
}
export async function memberCheckout({sql,stripe,webhookSecret,origin,expirePayment},member,b){
 const idMember=memberId(member);
 if(!stripe||!webhookSecret||!origin)fail('Checkout is awaiting payment setup.',503);
 if(!Array.isArray(b.items)||!b.items.length||b.items.length>100)fail('Check your bag.');
 if(!['Delivery','Pickup'].includes(b.method))fail('Choose a fulfilment method.');
 const id=randomUUID();
 const total=await sql.begin(async tx=>{
  const [settings]=await tx`select * from saqina.settings`;
  const destination=b.method==='Delivery'?typeof b.destination==='string'&&b.destination.length<=300?b.destination.trim():fail('Check delivery details.'):settings.pickup;
  if(!destination?.trim())fail('Fulfilment details are incomplete.');
  await tx`select set_config('shop.reason',${'Reserve '+id},true)`;
  const items=[];
  for(const i of [...b.items].sort((a,c)=>String(a.id).localeCompare(String(c.id)))){
   const qty=integer(i.qty,1,99);
   const [p]=await tx`update saqina.products set reserved=reserved+${qty} where visible and (id::text=${i.id} or catalog_key=${i.id}) and price is not null and available>=${qty} returning *`;
   // Check the resolved row even when a stale bag uses its UUID. Throwing rolls back the reservation.
   if(!p || !listedInStore(p))fail('Availability changed. Refresh your bag.');
   if(items.some(x=>x.id===p.id))fail('Combine duplicate items.');
   const {eta,leadTime}=productDelivery(p);
   items.push({id:p.id,catalog_key:p.catalog_key,name:p.name,photo:p.photo,size:p.size,variant:p.variant,price:p.price,eta,qty,leadTime,shipping:'Items may ship separately'});
  }
  const offer=productOffer(settings,member.wallet);
  const total=merchandiseTotal(items,offer)+(b.method==='Delivery'?settings.rate:0);
  if(total<50)fail('Order total must be at least S$0.50.');
  if(total!==b.total)fail('Pricing changed. Refresh and review the total.');
  if(offer.vip){
   for(const item of items){
    item.listPrice=item.price;
    item.price=unitPrice(item.price,offer);
   }
  }
  // Both ownership fields come from the server-verified Peekaa identity, never the browser.
  await tx`insert into saqina.orders(id,buyer,buyer_email,peekaa_member,items,total,method,destination,terms) values(${id},${idMember},${null},${idMember},${tx.json(items)},${total},${b.method},${destination},${tx.json(offer.vip?{...settings,discount:offer.percent,discountSource:'Saqina VIP'}:settings)})`;
  return total;
 });
 let session;
 try{session=await stripe.checkout.sessions.create({mode:'payment',allowed_payment_method_types:['card','paynow'],expires_at:Math.floor(Date.now()/1000)+1860,metadata:{shop:'saqina',order:id},payment_intent_data:{metadata:{shop:'saqina',order:id}},line_items:[{quantity:1,price_data:{currency:'sgd',unit_amount:total,product_data:{name:'Saqina House pre-order '+id.slice(0,8)}}}],success_url:origin+'/#orders',cancel_url:origin+'/#bag'},{idempotencyKey:id})}catch(e){if(e.type==='StripeInvalidRequestError')await expirePayment(id);throw e}
 return {redirect:session.url,orderId:id};
}
export async function customerAction(req,res,options){
 const {action,body={},sql,verifyMember=memberFor}=options;
 if(!['customer-orders','customer-subscribe','checkout'].includes(action))return false;
 if(req.method!==(action==='customer-orders'?'GET':'POST'))fail('Method unavailable.',405);
 if(req.method==='POST')sameOrigin(req);
 const member=await verifyMember(req,{identityOnly:action!=='checkout'});const id=memberId(member);
 if(!sql)fail('Shop connection pending.',503);
 if(action==='customer-orders')res.json({orders:await memberOrders(sql,member)});
 else if(action==='checkout')res.json(await memberCheckout(options,member,body));
 else {
  let endpoint;try{endpoint=new URL(body.endpoint)}catch{fail('Unsupported push provider.')}
  if(endpoint.protocol!=='https:'||!['fcm.googleapis.com','web.push.apple.com','updates.push.services.mozilla.com'].includes(endpoint.hostname)||endpoint.port||endpoint.username||endpoint.password)fail('Unsupported push provider.');
  await sql`insert into saqina.subscriptions values(${endpoint.href},${id},${sql.json(body)}) on conflict(endpoint) do update set recipient=excluded.recipient,subscription=excluded.subscription`;
  res.json({ok:true});
 }
 return true;
}
