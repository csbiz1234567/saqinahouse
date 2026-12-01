import Stripe from 'stripe';
import {testVoucherCheckout} from '../server/test-voucher-checkout.js';
export default async function handle(req,res){
  res.setHeader('Cache-Control','no-store');
  const key=process.env.STRIPE_TEST_SECRET_KEY||'';
  if(!/^(sk|rk)_test_/.test(key))return res.status(503).json({error:'Stripe test checkout is awaiting setup.'});
  const origin='https://'+req.headers.host;
  if(req.method!=='POST'||req.headers.origin!==origin)return res.status(403).end();
  const ticket=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('__Host-saqina-member='))?.split('=')[1];
  if(!ticket)return res.status(401).json({error:'Sign in with Peekaa to use a voucher.'});
  try{
    const check=await fetch('https://www.peekaa.asia/api/saqina-membership',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'verify',ticket}),signal:AbortSignal.timeout(12000)});
    if(!check.ok)return res.status(check.status===401?401:503).json({error:'Your Peekaa wallet could not be verified.'});
    const {member}=await check.json();
    const result=await testVoucherCheckout({stripe:new Stripe(key),member,items:req.body?.items,voucherId:req.body?.voucherId,origin});
    return res.json(result);
  }catch(e){return res.status(400).json({error:e.type?'Stripe test checkout could not be created.':e.message});}
}
