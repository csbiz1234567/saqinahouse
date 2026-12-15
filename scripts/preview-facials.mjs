// Local display fixture only. No real accounts, payment, inventory or external API.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {menuCatalog} from '../src/menu-catalog.js';
const port=Number(process.env.SAQINA_PREVIEW_PORT || 4655);
const mime={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',webp:'image/webp',ttf:'font/ttf',mp4:'video/mp4',json:'application/json'};
const catalog={products:menuCatalog.map(p=>({...p,visible:true,price:p.catalogPrice,available:20})),settings:{rate:500,discount:0,returns:'Local preview only'}};
http.createServer(async(req,res)=>{
 const host='127.0.0.1:'+port;
 if(req.headers.host!==host||req.method!=='GET')return res.writeHead(403).end();
 const u=new URL(req.url,'http://'+host);
 const json=val=>res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(val));
 if(u.pathname==='/api/member')return json({member:null});
 if(u.pathname==='/api/shop'){
   if(u.searchParams.get('action')==='config')return json({live:true,url:u.origin,key:'local-preview-only'});
   if(u.searchParams.get('action')==='catalog')return json(catalog);
 }
 const name=u.pathname==='/'?'index.html':u.pathname.slice(1);
 if(!/^[\w.-]+$/.test(name))return res.writeHead(404).end();
 try{
   let data=await readFile(new URL('../public/'+name,import.meta.url));
   if(name==='index.html')data=data.toString().replace('Singapore · Overseas pre-orders','Local preview · Sample availability');
   res.writeHead(200,{'Content-Type':mime[name.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
 }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1');
