import {redeemDemo} from './peekaa-order-sync.js';
export async function syncTestWallet(sql,id){
 const [o]=await sql`select id,member,voucher,period,percent,exists(
 select 1 from saqina.test_orders prior where prior.id='c094a5e1-8b35-4663-b32c-b1afdd25add9'
 and prior.state='paid' and prior.member=o.member
 ) as demo from saqina.test_orders o where id=${id} and state='paid' and paid_at is not null and peekaa_used_at is null`
 if(!o)return
 const payload={p_order:o.id,p_member:o.member,p_voucher:o.voucher,p_period:o.period}
 const r=process.env.SAQINA_DEMO_REDEEM==='enabled' && o.demo && [10,15,20].includes(Number(o.percent))
 ? await redeemDemo(payload)
 : await fetch('https://gadpooereceldfpfxsod.supabase.co/rest/v1/rpc/saqina_test_redeem',{
 method:'POST',signal:AbortSignal.timeout(8000),
 headers:{'Content-Type':'application/json',apikey:process.env.PEEKAA_WALLET_PUBLIC_KEY,'x-saqina-test-writer':process.env.PEEKAA_TEST_WRITER},
 body:JSON.stringify(payload)})
 if(!r.ok)throw Error('Test wallet sync pending')
 const stamp=await r.json()
 if(!Number.isFinite(Date.parse(stamp)))throw Error('Missing redemption receipt')
 await sql`update saqina.test_orders set peekaa_used_at=${stamp} where id=${id} and state='paid' and paid_at is not null and peekaa_used_at is null`
}
