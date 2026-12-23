import {bridge} from './peekaa-local.mjs';
import {randomUUID} from 'node:crypto';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
const root = new URL('../public/', import.meta.url);
const mime = {js:'application/javascript', css:'text/css', jpg:'image/jpeg', png:'image/png', json:'application/json', html:'text/html'};
http.createServer(async (req, res) => {
  const url = new URL(req.url,'http://localhost');
  const port=Number(process.env.PORT || 4328);
  if(req.headers.host!=='127.0.0.1:'+port){res.writeHead(403).end();return;}
  const device=/\bsaqina_device=([a-f0-9-]{36})(?:;|$)/.exec(req.headers.cookie||'')?.[1]||randomUUID();
  if(url.pathname==='/api/shop'&&url.searchParams.get('action')==='config')res.setHeader('Set-Cookie','saqina_device='+device+'; HttpOnly; SameSite=Strict; Path=/');
  res.setHeader('Cache-Control','no-store');
  if(url.pathname==='/api/peekaa'){
    if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host){res.writeHead(403).end();return;}
    if(url.searchParams.get('action')==='join')return res.writeHead(404).end();
    try{
      let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192)throw Error('Request too large');}
      const result=await bridge(url.searchParams.get('action'),JSON.parse(raw),device);
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}));}
    return;
  }
  if (url.pathname === '/api/shop' && url.searchParams.get('action') === 'config') {
    res.setHeader('Content-Type','application/json');
    return res.end(JSON.stringify({live:false, localCheckout:true,peekaaLocal:true}));
  }
  const name = url.pathname === '/' ? 'index.html' : url.pathname==='/fu-tea' ? 'fu-tea.html' : url.pathname.slice(1);
  if (!/^[\w.-]+$/.test(name)) {res.writeHead(404).end();return;}
  try {
    const data = await readFile(new URL(name,root));
    res.writeHead(200,{'Content-Type':mime[name.split('.').pop()] || 'application/octet-stream','Cache-Control':'no-store'}).end(data);
  } catch {res.writeHead(404).end();}
}).listen(Number(process.env.PORT || 4328),'127.0.0.1');
