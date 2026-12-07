import test from 'node:test'
import assert from 'node:assert/strict'
import {peekaaReport} from '../server/peekaa-report.js'

test('the storefront report uses the server identity and keeps its independent credential',async t=>{
 const env=process.env
 process.env={...env,PEEKAA_SYNC_EMAIL:'fixture@example.test',PEEKAA_SYNC_PASSWORD:'fixture',
  PEEKAA_WALLET_PUBLIC_KEY:'fixture',PEEKAA_REPORT_TOKEN:'report-fixture'}
 t.after(()=>{process.env=env})
 const fetch=t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.includes('/auth/'))return Response.json({access_token:'fixture'})
  assert.ok(url.endsWith('/saqina_server_sales_report'))
  assert.equal(options.headers.Authorization,'Bearer fixture')
  assert.equal(options.headers['x-saqina-report'],'report-fixture')
  assert.equal(options.cache,'no-store')
  return Response.json([{id:'fixture-order'}])
 })
 assert.deepEqual(await peekaaReport(),[
  {id:'fixture-order',source:'Peekaa',buyer:'Peekaa',fulfilment:'Managed in Peekaa'}
 ])
 delete process.env.PEEKAA_REPORT_TOKEN
 assert.equal(await peekaaReport(),null)
 assert.equal(fetch.mock.callCount(),2)
})
