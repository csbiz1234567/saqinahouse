import {test} from 'node:test'
import assert from 'node:assert/strict'
import {syncEvent,syncReady} from '../server/peekaa-order-sync.js'

test('worker acknowledges only a confirmed sale and sends only necessary contact data',async t=>{
 process.env.PEEKAA_SYNC_EMAIL='fixture@example.test'
 process.env.PEEKAA_SYNC_PASSWORD='fixture'
 process.env.PEEKAA_WALLET_PUBLIC_KEY='fixture'
 const event={order_id:'order',buyer:'buyer',buyer_email:'buyer@example.test',amount:3200,peekaa_member:null,refund_id:null,occurred_at:new Date(),destination:'private'}
 let sent,ack=0,ok=false
 const sql=async ([q])=>q.startsWith('select')?[event]:++ack
 t.mock.method(globalThis,'fetch',async(url,req)=>{
  if(url.includes('/auth/'))return Response.json({access_token:'fixture'})
  if(url.endsWith('saqina_sync_ready'))return Response.json(true)
  sent=JSON.parse(req.body)
  return ok?Response.json('12345678-1234-1234-1234-123456789012'):new Response(null,{status:503})
 })
 assert.equal(await syncReady(),true)
 await assert.rejects(syncEvent(sql,'sale:order'))
 assert.equal(ack,0)
 ok=true
 await syncEvent(sql,'sale:order')
 assert.equal(ack,1)
 assert.equal(sent.p_buyer,'buyer')
 assert.equal(sent.p_email,event.buyer_email)
 assert.ok(!JSON.stringify(sent).includes('private'))
 event.refund_id='re_test'
 await syncEvent(sql,'refund:re_test')
 assert.equal(sent.p_email,null)
 assert.equal(ack,2)
})
