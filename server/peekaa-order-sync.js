// Production Stripe events only. The order and the verified member come from Saqina.
const project='https://gadpooereceldfpfxsod.supabase.co';
export async function peekaaServerHeaders(){
 const credentials={email:process.env.PEEKAA_SYNC_EMAIL,password:process.env.PEEKAA_SYNC_PASSWORD};
 const headers={'Content-Type':'application/json',apikey:process.env.PEEKAA_PUBLISHABLE_KEY||process.env.PEEKAA_WALLET_PUBLIC_KEY};
 if(!credentials.email||!credentials.password||!headers.apikey)throw Error('Peekaa staff connection pending');
 const login=await fetch(project+'/auth/v1/token?grant_type=password',{method:'POST',headers,body:JSON.stringify(credentials),signal:AbortSignal.timeout(8000)});
 if(!login.ok)throw Error('Peekaa staff login unavailable');
 const {access_token}=await login.json();
 if(!access_token)throw Error('Peekaa staff login unavailable')
 return {...headers,Authorization:'Bearer '+access_token}
}
export async function syncReady(){
 const response=await fetch(project+'/rest/v1/rpc/saqina_sync_ready',{method:'POST',headers:await peekaaServerHeaders(),body:'{}',signal:AbortSignal.timeout(8000)})
 return response.ok && await response.json()===true
}
export async function sendPeekaaEvent(event){
 const response=await fetch(project+'/rest/v1/rpc/sync_saqina_order',{method:'POST',headers:await peekaaServerHeaders(),body:JSON.stringify({
 p_order:event.order_id,p_refund:event.refund_id,p_amount:event.amount,p_time:event.occurred_at,p_member:event.peekaa_member,p_buyer:event.buyer,p_email:event.refund_id?null:event.buyer_email
 }),signal:AbortSignal.timeout(10000)});
 if(!response.ok||!/^[a-f0-9-]{36}$/i.test(await response.json()))throw Error('Peekaa sale reconciliation pending');
}
export async function syncEvent(sql,key){
 const [event]=await sql`select e.*,o.peekaa_member,o.buyer,o.buyer_email from saqina.peekaa_events e join saqina.orders o on o.id=e.order_id where e.event_key=${key} and e.synced_at is null`;
 if(!event)return;
 await sendPeekaaEvent(event);
 await sql`update saqina.peekaa_events set synced_at=now() where event_key=${key}`;
}

// Separate from live sales. Peekaa independently checks the demo receipt and membership.
export async function redeemDemo(payload){
 return fetch(project+'/rest/v1/rpc/saqina_demo_redeem',{
  method:'POST',headers:await peekaaServerHeaders(),body:JSON.stringify(payload),signal:AbortSignal.timeout(8000)
 });
}
export async function demoReady(){
 const response=await fetch(project+'/rest/v1/rpc/saqina_demo_check',{method:'POST',headers:await peekaaServerHeaders(),body:'{}',signal:AbortSignal.timeout(8000)})
 return response.ok && await response.json()===true
}

export async function redeemTestWallet(payload){
 const token=process.env.PEEKAA_TEST_WRITER
 if(!token)throw Error('Peekaa test wallet credential unavailable')
 return fetch(project+'/rest/v1/rpc/saqina_server_test_redeem',{
  method:'POST',headers:{...await peekaaServerHeaders(),'x-saqina-test-writer':token},
  body:JSON.stringify(payload),signal:AbortSignal.timeout(8000),cache:'no-store'
 })
}
