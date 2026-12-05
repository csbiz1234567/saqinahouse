import {customerProgress} from './customer-progress.js';
import {eligibleBenefits,voucherTotals,testOilPrice} from '../src/voucher-terms.js';
import {syncTestWallet} from './test-wallet.js';
import postgres from 'postgres';
import Stripe from 'stripe';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

export const origin='https://saqina-house.vercel.app';
const key=process.env.STRIPE_TEST_SECRET_KEY||'';
export const stripe=/^(sk|rk|rkcs)_test_/.test(key)?new Stripe(key):null;
const db=process.env.SHOP_DATABASE_URL;
const sql=db&&postgres(db,{ssl:{rejectUnauthorized:true,ca:readFileSync(new URL('./supabase-root.crt',import.meta.url),'utf8')},prepare:false,max:2,idle_timeout:10,connect_timeout:8});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
export async function memberFor(req){
  const ticket=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-saqina-member='))?.slice('__Host-saqina-member='.length);
  if(!ticket)fail('Sign in with Peekaa to continue.',401);
  const r=await fetch('https://www.peekaa.asia/api/saqina-membership',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'verify',ticket}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)fail('Please sign in with Peekaa again.',r.status===401?401:503);
  const {member}=await r.json();if(!member?.id)fail('Membership unavailable.',401);
  return member;
}
export async function listOrders(member,dbClient=sql){
  const pending=await dbClient`select id from saqina.test_orders where member=${member} and state='paid' and peekaa_used_at is null limit 5`;
  await Promise.allSettled(pending.map(o=>syncTestWallet(sql,o.id)));
  return (await dbClient`select id,voucher,period,label,qty,subtotal,total,state,peekaa_used_at,fulfilment,timeline,parcels from saqina.test_orders where member=${member} order by created_at desc`).map(customerProgress);
}
export async function applyEvent(s,dbClient=sql){
  if(s.livemode!==false||s.mode!=='payment'||s.metadata?.shop!=='saqina-hosted-test')return;
  await dbClient.begin(async tx=>{
    const [o]=await tx`select * from saqina.test_orders where id=${s.metadata.order} for update`;
    if(!o||s.id!==o.session_id||s.currency!=='sgd'||s.amount_total!==o.total||s.amount_subtotal!==o.subtotal||s.total_details?.amount_discount!==o.subtotal-o.total)throw Error('Test order mismatch');
    if(o.state!=='pending')return;
    if(s.payment_status==='paid'||(s.payment_status==='no_payment_required'&&o.total===0)){
      await tx`update saqina.test_orders set state='paid',paid_at=now() where id=${o.id}`;
    }else if(s.status==='expired'||s.asyncFailed)await tx`update saqina.test_orders set state='expired' where id=${o.id}`;
  });
  await syncTestWallet(dbClient,s.metadata.order);
}
export async function checkout(member,body){
  const items=body?.items;
  if(items?.length!==1||items[0].id!=='sqn-test-oil'||!Number.isInteger(items[0].qty)||items[0].qty<1||items[0].qty>99)fail('Use the sandbox face oil for test checkout.');
  const v=eligibleBenefits(member.wallet).find(item=>item.id===body.voucherId);
  if(!v)fail('The selected test voucher is unavailable.');
  const qty=items[0].qty,period=v.expires||'ever';
  const {subtotal,total}=voucherTotals(qty,v);
  if(body.expectedTotal!==undefined && body.expectedTotal!==total)fail('Your discount changed. Refresh your bag and review the total.',409);
  const {data:[price]}=await stripe.prices.list({lookup_keys:['saqina-test-oil'],active:true,limit:1});
  if(!price||price.livemode!==false||price.currency!=='sgd'||price.unit_amount!==testOilPrice||price.type!=='one_time')fail('Test price unavailable.',503);
  const [o]=await sql`insert into saqina.test_orders(id,member,voucher,period,label,percent,qty,subtotal,total)
    values(${randomUUID()},${member.id},${v.id},${period},${v.label},${v.percent},${qty},${subtotal},${total})
    on conflict(member,voucher,period) where state in ('pending','paid') do update set member=excluded.member returning *`;
  if(o.state==='paid')fail('You have already used this test voucher.');
  if(o.session_id){
    const s=await stripe.checkout.sessions.retrieve(o.session_id);
    if(s.status==='expired'){await applyEvent(s);return checkout(member,body);}
    if(s.status==='complete'){await applyEvent(s);return {url:origin+'/#test-order/'+o.id};}
    if(o.qty!==qty)fail('An open checkout already reserves this voucher. Restore the original quantity of '+o.qty+' or wait for it to expire.');
    if(s.livemode!==false || s.amount_total!==total || s.currency!=='sgd')fail('Checkout total mismatch.',409);
    return {order:o.id,url:s.url};
  }
  if(o.qty!==qty || o.total!==total)fail('An existing checkout has different terms.',409);
  const coupon=await stripe.coupons.create({percent_off:v.percent,name:v.label,duration:'once',max_redemptions:1},{idempotencyKey:'voucher-'+o.id});
  const s=await stripe.checkout.sessions.create({mode:'payment',allowed_payment_method_types:['card','paynow'],line_items:[{price:price.id,quantity:qty}],discounts:[{coupon:coupon.id}],metadata:{shop:'saqina-hosted-test',order:o.id},success_url:receiptUrl(o.id),cancel_url:origin+'/#bag'},{idempotencyKey:'checkout-'+o.id});
  if(s.livemode!==false||s.amount_total!==total)throw Error('Unexpected checkout total');
  await sql`update saqina.test_orders set session_id=${s.id} where id=${o.id}`;
  return {order:o.id,url:s.url};
}

// Stripe substitutes this placeholder after checkout. Keep it out of HTTP URLs and logs.
export const receiptUrl=id=>origin+'/#test-order/'+id+'?receipt={CHECKOUT_SESSION_ID}';
export async function testReceipt({order,receipt},dbClient=sql){
 if(typeof order!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(order)
    ||typeof receipt!=='string'||!/^cs_test_[a-zA-Z0-9]{24,180}$/.test(receipt))fail('Receipt unavailable.',404);
 // Only the verified payment handler can set paid. Never grant account access.
 const [row]=await dbClient`select id,state,qty,subtotal,total,label,peekaa_used_at,fulfilment,timeline,parcels
  from saqina.test_orders where id=${order} and session_id=${receipt}
  and created_at > now()-interval '48 hours'`;
 if(!row)fail('Receipt unavailable.',404);
 return customerProgress(row);
}

// Demo-only read model. Never post test payments into the merchant's revenue ledger.
export async function demoSales(dbClient=sql){
 return dbClient`select id,paid_at,qty,subtotal,total,percent,fulfilment,peekaa_used_at is not null as redeemed
 from saqina.test_orders where state='paid' and paid_at is not null and session_id like 'cs\\_test\\_%'
 and member=(select member from saqina.test_orders where id='c094a5e1-8b35-4663-b32c-b1afdd25add9' and state='paid')
 order by paid_at desc,id`
}
