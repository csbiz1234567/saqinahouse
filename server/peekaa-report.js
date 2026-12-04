export async function peekaaReport(){
 const token=process.env.PEEKAA_REPORT_TOKEN
 if(!token)return null
 try{
  const res=await fetch('https://gadpooereceldfpfxsod.supabase.co/rest/v1/rpc/saqina_sales_report',{
   method:'POST',headers:{apikey:process.env.PEEKAA_WALLET_PUBLIC_KEY,'x-saqina-report':token,'Content-Type':'application/json'},
   body:'{}',signal:AbortSignal.timeout(5000),cache:'no-store'
  })
  if(!res.ok)return null
  const rows=await res.json()
  return Array.isArray(rows)?rows.map(row=>({...row,source:'Peekaa',buyer:'Peekaa',fulfilment:'Managed in Peekaa'})):null
 }catch{return null}
}
