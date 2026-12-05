import {testReceipt,checkout,listOrders,memberFor,origin,stripe} from '../server/hosted-test-orders.js';
export default async function handle(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(!stripe)return res.status(503).json({error:'Test checkout is unavailable.'});
  if(!['POST','GET'].includes(req.method))return res.status(405).end();
  if(req.method==='POST'&&req.headers.origin!==origin)return res.status(403).end();
  try{
    if(req.method==='POST'&&req.body?.action==='receipt')return res.json({order:await testReceipt(req.body)});
    const member=await memberFor(req);
    return res.json(req.method==='GET'?{orders:await listOrders(member.id)}:await checkout(member,req.body));
  }catch(e){return res.status(e.status||503).json({error:e.status?e.message:'Test checkout could not be reached. Please retry.'});}
}
