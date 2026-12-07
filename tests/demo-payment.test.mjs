import test from 'node:test'
import assert from 'node:assert/strict'
import {applyEvent} from '../server/hosted-test-orders.js'

test('Stripe test event routes only verified paid demo vouchers to Peekaa',async t=>{
 const original=process.env
 process.env={...original,SAQINA_DEMO_REDEEM:'enabled',PEEKAA_SYNC_EMAIL:'fixture@example.test',PEEKAA_SYNC_PASSWORD:'fixture',PEEKAA_WALLET_PUBLIC_KEY:'fixture',PEEKAA_TEST_WRITER:'writer-fixture'}
 t.after(()=>{process.env=original})
 const order={id:'test',session_id:'session',subtotal:4000,total:3400,state:'pending',demo:true,percent:15,member:'demo',voucher:'offer',period:'month'}
 const event={id:'session',mode:'payment',livemode:false,metadata:{order:'test',shop:'saqina-hosted-test'},status:'complete',currency:'sgd',amount_total:3400,amount_subtotal:4000,total_details:{amount_discount:600},payment_status:'paid'}
 const db=async parts=>{ const query=parts.join("?")
  if(query.includes('for update'))return [order]
  if(query.includes('set state='))order.state=query.includes("'paid'")?'paid':'expired'
  if(query.includes('select id,member'))return order.state==='paid'&&!order.synced?[order]:[]
  if(query.includes('set peekaa_used_at'))order.synced=true
 }
 db.begin=fn=>fn(db)
 const calls=[]
 let offline=true
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.includes('/auth/'))return Response.json({access_token:'fixture'})
  const name=url.split('/').pop()
  calls.push(name)
  assert.equal(options.headers.Authorization,'Bearer fixture')
  if(name==='saqina_server_test_redeem')assert.equal(options.headers['x-saqina-test-writer'],'writer-fixture')
  assert.deepEqual(JSON.parse(options.body),{p_order:order.id,p_member:order.member,p_voucher:order.voucher,p_period:order.period})
  return offline?new Response(null,{status:503}):Response.json(new Date().toISOString())
 })
 await applyEvent({...event,livemode:true},db)
 await applyEvent({...event,status:'open',payment_status:'unpaid'},db)
 await applyEvent({...event,payment_status:'unpaid'},db)
 await applyEvent({...event,payment_status:'no_payment_required'},db)
 assert.equal(order.state,'pending')
 assert.deepEqual(calls,[])
 await applyEvent({...event,asyncFailed:true},db)
 assert.equal(order.state,'expired')
 await applyEvent(event,db)
 assert.deepEqual(calls,[])
 order.state='pending'
 await applyEvent({...event,status:'expired',payment_status:'unpaid'},db)
 assert.equal(order.state,'expired')
 assert.deepEqual(calls,[])
 order.state='pending'
 await assert.rejects(applyEvent({...event,amount_total:4000},db),/mismatch/)
 await assert.rejects(applyEvent(event,db),/pending/)
 assert.equal(order.state,'paid')
 assert.ok(!order.synced)
 offline=false
 await applyEvent(event,db)
 await applyEvent(event,db)
 assert.ok(order.synced)
 assert.deepEqual(calls,['saqina_demo_redeem','saqina_demo_redeem'])
 order.demo=false
 order.synced=false
 await applyEvent(event,db)
 assert.equal(calls.at(-1),'saqina_server_test_redeem')
})
