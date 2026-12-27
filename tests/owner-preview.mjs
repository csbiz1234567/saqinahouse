// Run with node tests/owner-preview.mjs after building public/app.js.
// Loopback only. All accounts, stock and orders are fictional and stay in memory.
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {menuCatalog} from '../src/menu-catalog.js';
import {listedInStore} from '../src/storefront-visibility.js';
import {manage,photoType} from '../server/workspace.js';

const port=Number(process.env.SAQINA_PREVIEW_PORT||48792),host='127.0.0.1',origin='http://'+host+':'+port;
const user={id:randomUUID(),email:'owner@example.test'};
const session={user,access_token:'local-only',refresh_token:'local-only',expires_at:Math.floor(Date.now()/1000)+86400};
const date=days=>new Date(Date.now()+days*86400000).toISOString();
const samples=new Map();
function seed(opening=false){
 const products=menuCatalog.map((p,i)=>{
  const physical=[8,5,0,2,1,19,0,12,18,5,24][i%11],incoming=i%7===0?10:0,preorder=i%7===0;
  return {...p,id:randomUUID(),catalog_key:p.id,price:p.catalogPrice,visible:listedInStore(p),catalogOnly:false,
   revision:1,physical,reserved:0,incoming,preorder,available:physical+(preorder?incoming:0),threshold:3,
   min_days:2,max_days:3,business:false,eta:'2–3 days'};
 });
 const long=products.reduce((a,b)=>a.name.length>b.name.length?a:b);
 const order=(name,fulfilment,p,method='Delivery',qty=1,shipped=0,payment='Paid')=>{
  const id=randomUUID(),created=date(-1),destination=method==='Pickup'?'Sample studio · Front desk':'10 Sample Place, #01-01, Singapore 000000';
  p.physical=Math.max(p.physical,p.reserved+qty-shipped);
  p.reserved+=qty-shipped;p.available=p.physical+(p.preorder?p.incoming:0)-p.reserved;
  return {id,created,recipient_name:name,recipient_phone:'+65 0000 0000',buyer_email:name.split(' ')[0].toLowerCase()+'@example.test',
   method,payment,fulfilment,destination,total:p.price*qty+(method==='Pickup'?0:500),payment_method:'card',refunded_cents:0,
   items:[{id:p.id,name:p.name,price:p.price,qty,eta:p.eta,due:date(shipped===1&&qty>1?-.1:2)}],
   history:[{stage:fulfilment,created}],parcels:shipped?[{id:randomUUID(),units:{[p.id]:shipped},courier:'Demo Express',
    tracking:'EX12345',status:qty>shipped?'In transit':fulfilment,timeline:[]}]:[]};
 };
 const orders=[order('Mira Tan','Packing',products[1],'Delivery',2),
  order('Alice Ng','Ready to ship',products[0],'Pickup'),order('Sophie Lim','Ready to ship',long,'Delivery',2,1),
  order('Ivy Lee','Delivered',products[3],'Delivery',1,1),order('Jade Sim','Awaiting stock',products[5],'Delivery',1,0,'Pending')];
 const settings={rate:500,returns:'Demo policy',pickup:'Sample studio',promo:'',discount:0,pickup_enabled:true,delivery_enabled:true,checkout_open:false};
 if(opening){
  for(const p of products)Object.assign(p,{physical:0,reserved:0,incoming:0,preorder:true,available:0})
  return {products,settings:{rate:0,returns:'',pickup:'',promo:'',discount:0},orders:[],activity:[]}
 }
 return {products,settings,orders,activity:[]};
}
const mime={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',json:'application/json',ico:'image/x-icon',woff2:'font/woff2',ttf:'font/ttf'};
const preview=`<script>
 if(location.hash==='#owner')localStorage.setItem('sb-127-auth-token',${JSON.stringify(JSON.stringify(session))});
 document.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&new URL(a.href).origin!==location.origin)e.preventDefault()},true);
 </script><div style="text-align:center;background:#392820;color:#fff;padding:6px;font:13px system-ui">Local preview · Sample data only</div>`;
createServer(async(req,res)=>{
 const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
 try{
  if(req.headers.host!==host+':'+port||req.method!=='GET'&&req.headers.origin!==origin)return send(403,{});
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'");
  const {pathname,searchParams}=new URL(req.url,origin),action=searchParams.get('action');
  const cookie=searchParams.get('opening')==='1'?'opening':'preview';
  let key=req.headers.cookie?.split('; ').find(k=>k.startsWith('preview='))?.slice(8);
  if(pathname==='/'&&!samples.has(key)){
   if(samples.size>=25)samples.delete(samples.keys().next().value);
   key=randomUUID();samples.set(key,{});
   res.setHeader('Set-Cookie','preview='+key+'; HttpOnly; SameSite=Strict; Path=/');
  }
  // Each tab keeps its own rehearsal when switching between demo and opening stock.
  const group=samples.get(key);
  if(pathname==='/'){
   group.mode=cookie;
   group[cookie]??=seed(cookie==='opening');
  }
  const referrer=req.headers.referer;
  const mode=referrer?.startsWith(origin+'/')?(new URL(referrer).searchParams.get('opening')==='1'?'opening':'preview'):group?.mode;
  const state=group?.[mode];
  if(pathname==='/sw.js'){res.setHeader('Content-Type',mime.js);return res.end('// No service worker cache in local preview.')}
  if(pathname==='/auth/v1/user')return send(200,user);
  if(pathname==='/auth/v1/logout')return send(204,{});
  if(pathname==='/api/member')return send(200,{member:null});
  if(pathname==='/api/shop'&&state){
   if(req.method==='GET'){
    if(action==='image'){
     const image=state.photos?.get(searchParams.get('id'));
     if(!image)return send(404,{});
     const bytes=Buffer.from(image);
     res.setHeader('Content-Type',photoType(bytes));res.setHeader('X-Content-Type-Options','nosniff');
     return res.end(bytes);
    }
    if(action==='config')return send(200,{live:true,key:'fixture',url:origin,checkoutReady:false});
    if(action==='catalog')return send(200,{products:state.products.filter(p=>p.visible&&listedInStore(p)),settings:state.settings});
    if(action==='workspace')return send(200,{products:state.products,activity:state.activity});
    if(action==='orders')return send(200,{admin:true,orders:state.orders});
   }
   if(req.method==='POST'){
    let body='';for await(const chunk of req){body+=chunk;if(body.length>300000)return send(413,{})}
    const payload=JSON.parse(body);
    if(action==='workspace')await update(state,payload);
    else if(action==='settings')Object.assign(state.settings,payload);
    else return send(403,{});
    return send(200,{ok:true});
   }
  }
  const file=pathname==='/'?'index.html':pathname.slice(1),type=mime[file.split('.').at(-1)];
  if(type&&/^[\w-]+\.\w+$/.test(file)&&req.method==='GET'){
   const b=await readFile(new URL('../public/'+file,import.meta.url));
   res.setHeader('Content-Type',type);
   return res.end(file==='index.html'?b.toString().replace('<body>','<body>'+preview):b);
  }
  send(404,{});
 }catch(e){send(e.status||400,{error:e.message})}
}).listen(port,host,()=>console.log(origin+'/#owner'));

// Run the real workspace validator/state machine with a transaction-local in-memory adapter.
async function update(state,payload){
 const draft=structuredClone(state);
 const product=id=>draft.products.find(p=>p.id===id);
 const order=id=>draft.orders.find(o=>o.id===id);
 const apply=(p,patch)=>{
  const before={...p};
  Object.assign(p,patch);
  p.available=p.physical+(p.preorder?p.incoming:0)-p.reserved;
  if(Math.min(p.available,p.incoming,p.physical,p.reserved)<0)throw Error('Insufficient stock.');
  p.revision++;
  draft.activity.unshift({actor:'Demo owner',at:date(0),action:payload.mode||payload.kind,details:{before,after:{...p}}});
  return [p];
 };
 const query=(strings,...values)=>{
  if(!Array.isArray(strings))return strings;
  const s=strings.join('?'),[a,b,c,d]=values;
  if(s.startsWith('select set_config'))return [];
  if(s.startsWith('select * from saqina.orders'))return [order(a)];
  if(s.startsWith('update saqina.products as product'))return a.flatMap(({id,rev,physical})=>{
   const p=product(id);
   return p&&p.revision===rev&&p.physical!==physical&&Math.abs(p.physical-physical)<=99999?apply(p,{physical}):[];
  });
  if(s.startsWith('update saqina.products set physical')){
   const p=product(c);
   if(d!==undefined&&d!==p.revision)return [];
   const key=s.includes('incoming=')?'incoming':'reserved';
   return apply(p,{physical:p.physical+a,[key]:p[key]+b});
  }
  if(s.startsWith('update saqina.products set ?'))return product(b).revision===c?apply(product(b),a):[];
  if(s.startsWith('insert into saqina.products')){
   const p={id:randomUUID(),physical:0,reserved:0,incoming:0,revision:0,threshold:5,min_days:null,max_days:null,photo:'',business:false};draft.products.unshift(p);return apply(p,a);
  }
  if(s.startsWith('insert into saqina.photos')){
   const id=randomUUID();
   (draft.photos??=new Map()).set(id,a);
   return [{id}];
  }
  if(s.startsWith('update saqina.orders'))Object.assign(order(d),{parcels:a,fulfilment:b,stage:c});
  else if(s.startsWith('insert into saqina.events'))order(a).history.push({stage:b,created:date(0)});
  else if(s.startsWith('insert into saqina.activity'))draft.activity.unshift({actor:a,action:b,details:c,at:date(0)});
  else throw Error('Unsupported preview operation');
 };
 query.json=value=>value;
 await manage({begin:fn=>fn(query)},payload,'Demo owner');
 Object.assign(state,draft);
}
