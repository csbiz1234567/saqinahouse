import {timingSafeEqual} from 'node:crypto'
import {demoSales} from '../server/hosted-test-orders.js'
export default async function handle(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const key=process.env.SAQINA_DEMO_REPORT_KEY
 const token=Buffer.from(req.headers.authorization||'')
 const expected=Buffer.from('Bearer '+key)
 if(req.method!=='POST'||!key||key.length<40||token.length!==expected.length||!timingSafeEqual(token,expected))return res.status(403).end()
 try{return res.json({orders:await demoSales()})}catch{return res.status(503).end()}
}
