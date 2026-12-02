import {applyEvent,stripe} from '../server/hosted-test-orders.js';
export const config={api:{bodyParser:false}};
export default async function handle(req,res){
  if(req.method!=='POST')return res.status(405).end();
  const chunks=[];let size=0;
  for await(const c of req){size+=c.length;if(size>524288)return res.status(413).end();chunks.push(c);}
  let e;
  try{e=stripe.webhooks.constructEvent(Buffer.concat(chunks),req.headers['stripe-signature'],process.env.STRIPE_TEST_WEBHOOK_SECRET);}
  catch{return res.status(400).end();}
  if(e.livemode===false&&['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'].includes(e.type)){
    try{await applyEvent({...e.data.object,asyncFailed:e.type==='checkout.session.async_payment_failed'});}catch{return res.status(500).end();}
  }
  return res.status(200).end();
}
