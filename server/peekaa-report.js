import {peekaaServerHeaders} from './peekaa-order-sync.js'

export async function peekaaReport(){
 const token=process.env.PEEKAA_REPORT_TOKEN
 if(!token)return null
 try{
  const res=await fetch('https://gadpooereceldfpfxsod.supabase.co/rest/v1/rpc/saqina_server_sales_report',{
   method:'POST',headers:{...await peekaaServerHeaders(),'x-saqina-report':token},
   body:'{}',signal:AbortSignal.timeout(5000),cache:'no-store'
  })
  if(!res.ok)return null
  const rows=await res.json()
  return Array.isArray(rows)?rows.map(row=>({...row,source:'Peekaa',buyer:'Peekaa',fulfilment:'Managed in Peekaa'})):null
 }catch{return null}
}
