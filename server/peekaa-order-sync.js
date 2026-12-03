// Production Stripe events only. The order and the verified member come from Saqina.
const project='https://gadpooereceldfpfxsod.supabase.co';
export async function sendPeekaaEvent(event){
 const credentials={email:process.env.PEEKAA_SYNC_EMAIL,password:process.env.PEEKAA_SYNC_PASSWORD};
 const headers={'Content-Type':'application/json',apikey:process.env.PEEKAA_PUBLISHABLE_KEY};
 if(!credentials.email||!credentials.password||!headers.apikey)throw Error('Peekaa staff connection pending');
 const login=await fetch(project+'/auth/v1/token?grant_type=password',{method:'POST',headers,body:JSON.stringify(credentials),signal:AbortSignal.timeout(8000)});
 if(!login.ok)throw Error('Peekaa staff login unavailable');
 const {access_token}=await login.json();
 const response=await fetch(project+'/rest/v1/rpc/sync_saqina_order',{method:'POST',headers:{...headers,Authorization:'Bearer '+access_token},body:JSON.stringify({
 p_order:event.order_id,p_refund:event.refund_id,p_amount:event.amount,p_time:event.occurred_at,p_member:event.peekaa_member
 }),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Peekaa sale reconciliation pending');
}
export async function syncEvent(sql,key){
 const [event]=await sql`select e.*,o.peekaa_member from saqina.peekaa_events e join saqina.orders o on o.id=e.order_id where e.event_key=${key} and e.synced_at is null`;
 if(!event)return;
 await sendPeekaaEvent(event);
 await sql`update saqina.peekaa_events set synced_at=now() where event_key=${key}`;
}
