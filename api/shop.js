import {peekaaReport} from '../server/peekaa-report.js';
import {sandboxOwner,testOrders as readTestOrders} from '../server/sandbox-owner.js';
import {manage} from '../server/workspace.js';
import {due} from '../src/fulfilment.js';
import {syncEvent} from '../server/peekaa-order-sync.js';
import {memberFor} from '../server/hosted-test-orders.js';
import {productCategories} from '../src/product-categories.js';
import postgres from 'postgres';
import {readFileSync} from 'node:fs';
import Stripe from 'stripe';
import push from 'web-push';
import {randomUUID} from 'node:crypto';

const env=process.env;
const url='https://idfojnthnjupxerrlnal.supabase.co';
const sql=env.SHOP_DATABASE_URL && postgres(env.SHOP_DATABASE_URL,{ssl:{rejectUnauthorized:true,ca:readFileSync(new URL('../server/supabase-root.crt',import.meta.url),'utf8')},prepare:false,max:2,connect_timeout:8,idle_timeout:20});
const stripe=env.STRIPE_SECRET_KEY && new Stripe(env.STRIPE_SECRET_KEY);
const owner=env.SHOP_OWNER_UUID;
const stages=['Pre-order confirmed','Ordered overseas','In transit to Singapore','Arrived in Singapore'];
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max?n:fail('Check quantity or amount.');
const field=(s,max=300)=>typeof s==='string'&&s.length<=max?s.trim():fail('Check text fields.');
export const config={api:{bodyParser:false}};
async function notify(id,title) {
  if(!env.VAPID_PRIVATE_KEY)return;
  push.setVapidDetails(env.VAPID_SUBJECT,env.VAPID_PUBLIC_KEY,env.VAPID_PRIVATE_KEY);
  const rows=await sql`select * from saqina.subscriptions where recipient in (select buyer from saqina.orders where id=${id}) or recipient=${owner}`;
  await Promise.all(rows.map(async r=>{try{await push.sendNotification(r.subscription,JSON.stringify({title,body:'Open Saqina House for order details.'}),{timeout:5000})}catch(e){if([404,410].includes(e.statusCode))await sql`delete from saqina.subscriptions where endpoint=${r.endpoint}`}}));
}
async function payment(id,paid,saleEvent){
  return sql.begin(async tx=>{
    const [o]=await tx`select * from saqina.orders where id=${id} for update`;
    if(!o || o.stage!=='Awaiting payment')return false;
    if(saleEvent){
      if(saleEvent.data.object.currency!=='sgd'||saleEvent.data.object.amount_total!==o.total)fail('Payment amount mismatch.');
      await tx`insert into saqina.peekaa_events(event_key,order_id,amount,occurred_at) values(${'sale:'+id},${id},${o.total},to_timestamp(${saleEvent.created})) on conflict do nothing`;
    }
    const stage=paid?stages[0]:'Payment expired';
    if(!paid)await tx`select set_config('shop.reason',${'Release '+id},true)`;
    if(!paid)for(const i of o.items)await tx`update saqina.products set reserved=reserved-${i.qty} where id=${i.id}`;
    await tx`update saqina.orders set payment=${paid?'Paid':'Expired'},fulfilment=${paid?'Awaiting stock':'Cancelled'},stage=${stage} where id=${id}`;
    await tx`insert into saqina.events(order_id,stage) values(${id},${stage})`;
    return true;
  });
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 try{
 const action=req.query.action || 'catalog';
 if(req.method==='GET'&&action==='config')return res.json({voucherTest:/^(sk|rk|rkcs)_test_/.test(env.STRIPE_TEST_SECRET_KEY||''),live:!!(sql&&owner&&env.SUPABASE_PUBLISHABLE_KEY),url,key:env.SUPABASE_PUBLISHABLE_KEY||'',vapid:env.VAPID_PUBLIC_KEY||''});
 if(!sql)fail('Shop connection pending.',503);
 let chunks=[],length=0;
 for await(const chunk of req){length+=chunk.length;if(length>262144)fail('Request too large.',413);chunks.push(Buffer.from(chunk))}
 const raw=Buffer.concat(chunks);
 if(action==='webhook'&&req.method==='POST'){
   if(!stripe||!env.STRIPE_WEBHOOK_SECRET)fail('Payments unavailable.',503);
   let e;try{e=stripe.webhooks.constructEvent(raw,req.headers['stripe-signature'],env.STRIPE_WEBHOOK_SECRET)}catch{fail('Invalid signature.',400)}
   const s=e.data.object,paid=['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(e.type)&&s.payment_status==='paid';
   if(s.metadata?.shop==='saqina'&&(paid||['checkout.session.expired','checkout.session.async_payment_failed'].includes(e.type))){
     const order=s.metadata.order;
     const exportSale=paid && e.livemode===true && s.livemode===true;
     if(await payment(order,paid,exportSale?e:null))await notify(order,paid?stages[0]:'Payment expired');
     if(exportSale)await syncEvent(sql,'sale:'+order);
   }
   if(e.livemode===true && ['refund.created','refund.updated'].includes(e.type) && s.status==='succeeded' && s.payment_intent){
     const intent=await stripe.paymentIntents.retrieve(s.payment_intent);
     if(intent.metadata?.shop==='saqina' && intent.currency==='sgd' && intent.livemode===true){
       const order=intent.metadata.order,key='refund:'+s.id;
       await sql`insert into saqina.peekaa_events(event_key,order_id,refund_id,amount,occurred_at) values(${key},${order},${s.id},${s.amount},to_timestamp(${s.created})) on conflict do nothing`;
       await syncEvent(sql,'sale:'+order);
       await syncEvent(sql,key);
     }
   }
   return res.json({ok:true});
 }
 const b=raw.length?JSON.parse(raw):{};
 if(action==='sandbox-owner')return await sandboxOwner(req,res,sql,b);
 if(action==='image'){
 const [pic]=await sql`select image from saqina.photos where id=${req.query.id}`;
 if(!pic)fail('Missing photo',404);
 res.setHeader('Content-Type','image/webp');res.setHeader('X-Content-Type-Options','nosniff');return res.end(pic.image)
 }
 if(action==='catalog'&&req.method==='GET'){
   const [settings]=await sql`select * from saqina.settings`;
   return res.json({settings,products:await sql`select id,catalog_key,name,photo,price,available,eta,category_key,size,variant,description,visible,preorder from saqina.products where visible order by name`});
 }
 const auth=await fetch(url+'/auth/v1/user',{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:req.headers.authorization||''}});
 if(!auth.ok)fail('Please sign in.',401);
 const user=await auth.json();
 const admin=Boolean(user.email_confirmed_at) && (user.id===owner || (await sql`select 1 from saqina.managers where user_id=${user.id}`).length>0);
 if(action==='workspace'&&req.method==='GET'&&admin)return res.json({peekaaSales:await peekaaReport(),products:await sql`select * from saqina.products order by name`,activity:await sql`select * from saqina.activity order by id desc limit 500`});
 if(action==='orders'&&req.method==='GET'){
 const orders=await sql`select o.*,coalesce((select jsonb_agg(to_jsonb(e) order by e.id) from saqina.events e where e.order_id=o.id),'[]') as history from saqina.orders o where ${admin} or buyer=${user.id} order by created desc`;
 const testOrders=admin&&env.STRIPE_TEST_SECRET_KEY?await readTestOrders(sql):[];
 const syncQueue=admin?await sql`select event_key,order_id from saqina.peekaa_events where synced_at is null order by occurred_at limit 50`:[];
 if(!admin)for(const o of orders)for(const p of o.parcels){delete p.timeline}
 return res.json({admin,orders,testOrders,syncQueue});
 }
 if(req.method!=='POST')fail('Method unavailable.',405);
 if(action==='subscribe'){
 const endpoint=new URL(b.endpoint);
 if(endpoint.protocol!=='https:'||!['fcm.googleapis.com','web.push.apple.com','updates.push.services.mozilla.com'].includes(endpoint.hostname)||endpoint.port||endpoint.username||endpoint.password)fail('Unsupported push provider.');
 await sql`insert into saqina.subscriptions values(${endpoint.href},${user.id},${sql.json(b)}) on conflict(endpoint) do update set recipient=excluded.recipient,subscription=excluded.subscription`;
 }else if(action==='checkout'){
 if(!stripe||!env.STRIPE_WEBHOOK_SECRET||!env.SHOP_ORIGIN)fail('Checkout is awaiting payment setup.',503);
 if(!Array.isArray(b.items)||!b.items.length||b.items.length>100)fail('Check your bag.');
 if(!['Delivery','Pickup'].includes(b.method))fail('Choose a fulfilment method.');
 const id=randomUUID();
 const peekaaMemberId=/(?:^|;\s*)__Host-saqina-member=/.test(req.headers.cookie||'')?(await memberFor(req)).id:null;
 const total=await sql.begin(async tx=>{
 const [settings]=await tx`select * from saqina.settings`;
 const destination=b.method==='Delivery'?field(b.destination):settings.pickup;
 if(!destination||!settings.returns)fail('Fulfilment details are incomplete.');
 await tx`select set_config('shop.reason',${'Reserve '+id},true)`;
 const items=[];let subtotal=0;
 for(const i of [...b.items].sort((a,c)=>String(a.id).localeCompare(String(c.id)))){
 const qty=integer(i.qty,1,99);
 const [p]=await tx`update saqina.products set reserved=reserved+${qty} where visible and (id::text=${i.id} or catalog_key=${i.id}) and price is not null and available>=${qty} returning *`;
 if(!p)fail('Availability changed. Refresh your bag.');
 if(items.some(x=>x.id===p.id))fail('Combine duplicate items.');items.push({id:p.id,catalog_key:p.catalog_key,name:p.name,photo:p.photo,size:p.size,variant:p.variant,price:p.price,eta:p.eta,qty,due:due(new Date(),p),shipping:'Items may ship separately'});subtotal+=p.price*qty;
 }
 const total=Math.round(subtotal*(100-settings.discount)/100)+(b.method==='Delivery'?settings.rate:0);
 if(total<50)fail('Order total must be at least S$0.50.');
 if(total!==b.total)fail('Pricing changed. Refresh and review the total.');
 await tx`insert into saqina.orders(id,buyer,buyer_email,peekaa_member,items,total,method,destination,terms) values(${id},${user.id},${user.email||null},${peekaaMemberId},${tx.json(items)},${total},${b.method},${destination},${tx.json(settings)})`;
 return total;
 });
 let session;
 try{session=await stripe.checkout.sessions.create({mode:'payment',allowed_payment_method_types:['card','paynow'],expires_at:Math.floor(Date.now()/1000)+1860,metadata:{shop:'saqina',order:id},payment_intent_data:{metadata:{shop:'saqina',order:id}},line_items:[{quantity:1,price_data:{currency:'sgd',unit_amount:total,product_data:{name:'Saqina House pre-order '+id.slice(0,8)}}}],success_url:env.SHOP_ORIGIN+'/#orders',cancel_url:env.SHOP_ORIGIN+'/#bag'},{idempotencyKey:id})}catch(e){if(e.type==='StripeInvalidRequestError')await payment(id,false);throw e}
 return res.json({redirect:session.url,orderId:id});
 }else{
 if(!admin)fail('Owner access required.',403);
 if(action==='retry-sync'){await syncEvent(sql,field(b.key,240));return res.json({ok:true})}
 if(action==='settings'){
 await sql`update saqina.settings set rate=${integer(b.rate,0,100000)},pickup=${field(b.pickup)},returns=${field(b.returns,3000)},promo=${field(b.promo)},discount=${integer(b.discount,0,99)} where id`;
 }else if(action==='workspace'){await manage(sql,b,user.id);if(b.kind==='Order'&&!b.sandbox)await notify(b.id,b.next)}
 else fail('Unknown action.',404);
 }
 return res.json({ok:true});
 }catch(e){if(e.code==='23514')return res.status(409).json({error:'Check available stock, outstanding reservations and delivery range.'});if(!e.status)console.error('Shop request failed', {code:e.code||e.name, action:req.query.action||'catalog'});res.status(e.status||500).json({error:e.status?e.message:'Shop service unavailable. Please refresh before retrying.'})}
}
