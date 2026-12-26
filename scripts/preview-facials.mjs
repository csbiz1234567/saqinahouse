import {listedInStore} from '../src/storefront-visibility.js';
// Local display fixture only. No real accounts, payment, inventory or external API.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {menuCatalog} from '../src/menu-catalog.js';
const port=Number(process.env.SAQINA_PREVIEW_PORT || 4655);
const mime={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',webp:'image/webp',ttf:'font/ttf',mp4:'video/mp4',json:'application/json'};
const catalog={products:menuCatalog.filter(listedInStore).map(p=>({...p,catalog_key:p.id,visible:true,price:p.catalogPrice,available:process.env.SAQINA_DISPLAY_ONLY==='1'?0:20})),settings:{checkout_open:true,delivery_enabled:true,pickup_enabled:true,pickup:'Preview counter',rate:500,discount:0,returns:'Local preview only'}};
// Match the deployed catalogue before fulfilment settings have been provisioned.
if(process.env.SAQINA_DISPLAY_ONLY==='1')catalog.settings={rate:0,discount:0,pickup:'',returns:''};
http.createServer(async(req,res)=>{
 const host='127.0.0.1:'+port;
 if(req.headers.host!==host||req.method!=='GET')return res.writeHead(403).end();
 const u=new URL(req.url,'http://'+host);
 const json=val=>res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(val));
 if(u.pathname==='/api/member')return json({member:null});
 if(u.pathname==='/api/shop'){
   if(u.searchParams.get('action')==='config')return json({live:true,checkoutReady:process.env.SAQINA_DISPLAY_ONLY!=='1',url:u.origin,key:'local-preview-only'});
   if(u.searchParams.get('action')==='catalog')return json(catalog);
 }
 const name=u.pathname==='/'?'index.html':u.pathname==='/fu-tea'?'fu-tea.html':u.pathname.slice(1);
 if(!/^[\w.-]+$/.test(name))return res.writeHead(404).end();
 try{
   let data=await readFile(new URL('../public/'+name,import.meta.url));
   if(name==='index.html')data=data.toString().replace('Singapore · Overseas pre-orders','Local preview · Sample availability');
   // Serve seekable video for the scroll-controlled homepage film.
   const range = name.endsWith('.mp4') && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
   if(range){
     const start=Number(range[1]),end=Math.min(Number(range[2]||data.length-1),data.length-1);
     if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();
     return res.writeHead(206,{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${data.length}`,'Content-Length':end-start+1}).end(data.subarray(start,end+1));
   }
   res.writeHead(200,{'Content-Type':mime[name.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
 }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1');
