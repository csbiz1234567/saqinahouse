import {createHash} from 'node:crypto';

export async function testVoucherCheckout({stripe,member,items,voucherId,origin}){
  const benefit=member.wallet?.benefits?.find(b=>b.id===voucherId && b.available);
  if(!benefit || !(benefit.percent>0 && benefit.percent<=100) || (benefit.expires && Date.parse(benefit.expires)<=Date.now()))throw Error('This voucher is unavailable.');
  if(!Array.isArray(items)||items.length<1||items.length>40)throw Error('Review your bag.');
  const seen=new Set();
  const lines=[];
  for(const {id,qty} of items){
    if(typeof id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(id)||seen.has(id)||!Number.isInteger(qty)||qty<1||qty>99)throw Error('Review your bag.');
    seen.add(id);
    const {data}=await stripe.prices.list({lookup_keys:['saqina-test-'+id],active:true,limit:1});
    const price=data[0];
    if(!price || price.livemode!==false || price.currency!=='sgd'||price.type!=='one_time')throw Error('A test price is missing for an item in your bag.');
    lines.push({price:price.id,quantity:qty});
  }
  const couponId='sqn_'+createHash('sha256').update(JSON.stringify([member.id,benefit.id,benefit.expires])).digest('hex').slice(0,32);
  let coupon;
  try{coupon=await stripe.coupons.retrieve(couponId);}catch(err){
    if(err.code!=='resource_missing')throw err;
    coupon=await stripe.coupons.create({id:couponId,percent_off:Number(benefit.percent),duration:'once',max_redemptions:1,
      name:String(benefit.label).slice(0,40),...(benefit.expires?{redeem_by:Math.floor(Date.parse(benefit.expires)/1000)}:{})},{idempotencyKey:couponId});
  }
  if(coupon.livemode!==false || !coupon.valid || coupon.percent_off!==Number(benefit.percent))throw Error('This test voucher is no longer available.');
  const checkout=await stripe.checkout.sessions.create({mode:'payment',allowed_payment_method_types:['card','paynow'],line_items:lines,discounts:[{coupon:couponId}],
    metadata:{shop:'saqina-test',voucher:couponId},success_url:origin+'/#account',cancel_url:origin+'/#bag'});
  if(checkout.livemode!==false||!checkout.url)throw Error('Test checkout unavailable.');
  return {url:checkout.url};
}
