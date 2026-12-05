import {testReceipt,checkout,listOrders,memberFor,stripe} from '../server/hosted-test-orders.js';
import {sameStorefrontOrigin} from '../server/shop-origin.js';

export function createHandler({payments=stripe,verifyMember=memberFor,readReceipt=testReceipt,readOrders=listOrders,startCheckout=checkout}={}){return async function handle(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(!payments)return res.status(503).json({error:'Test checkout is unavailable.'});
  if(!['POST','GET'].includes(req.method))return res.status(405).end();
  if(req.method==='POST'&&!sameStorefrontOrigin(req.headers))return res.status(403).end();
  try{
    const member=await verifyMember(req);
    if(req.method==='POST'&&req.body?.action==='receipt')return res.json({order:await readReceipt(req.body,undefined,member)});
    return res.json(req.method==='GET'?{orders:await readOrders(member.id)}:await startCheckout(member,req.body,req.headers.origin));
  }catch(e){return res.status(e.status||503).json({error:e.status?e.message:'Test checkout could not be reached. Please retry.'});}
}}
export default createHandler();
