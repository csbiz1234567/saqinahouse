// Local adapter for the actual Peekaa client, GoTrue and PostgREST.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
import postgres from 'postgres';
import {randomBytes,createHash} from 'node:crypto';
const app=path.resolve(process.env.PEEKAA_REPO||path.join(homedir(),'Downloads/loyalty-main'),'app');
const origin='http://127.0.0.1:4330';
const db=postgres({host:'127.0.0.1',port:55483,username:'postgres',database:'saqina_peekaa_local',max:2,idle_timeout:5});
const mime={'.mp4':'video/mp4','.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
const clientScript=`
const challenge=new URL(location.href).searchParams.get('challenge');
let finished=false;
async function finish(){
 if(finished||!challenge||parent===window)return;
 try{
 const session=(await sb.auth.getSession()).data.session;
 if(!session)return;
 const profile=await sb.rpc('customer_get_profile');
 if(!profile.data?.profile)return;
 finished=true;
 const r=await fetch('/handoff',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({challenge})});
 if(!r.ok){finished=false;return}
 parent.postMessage({type:'peekaa-signed-in',code:(await r.json()).code},'http://127.0.0.1:4328');
 }catch{finished=false}
}
setInterval(finish,700);
document.addEventListener('keydown',e=>{if(e.key==='Escape')parent.postMessage({type:'peekaa-close'},'http://127.0.0.1:4328')});
`;
async function body(req){let raw='';for await(const c of req){raw+=c;if(raw.length>65536)throw Error('Request too large')}return raw}
async function verified(token){
 const r=await fetch('http://127.0.0.1:4331/user',{headers:{Authorization:token}});
 if(!r.ok)throw Error('Session expired');
 const u=await r.json();
 if(!u.phone_confirmed_at||!/^65870000\d{2}$/.test(u.phone.replace(/^\+/,'')))throw Error('Local fixture phone required');
 return u;
}
async function mirrorUser(u){
 await db`insert into auth.users(instance_id,id,aud,role,phone,phone_confirmed_at,created_at,updated_at) values('00000000-0000-0000-0000-000000000000',${u.id},'authenticated','authenticated',${u.phone.replace(/^\+/,'')},${u.phone_confirmed_at},now(),now()) on conflict(id) do nothing`;
}
http.createServer(async(req,res)=>{
 try{
 if(req.headers.host!=='127.0.0.1:4330')return res.writeHead(403).end();
 if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==origin)return res.writeHead(403).end();
 const url=new URL(req.url,origin),p=url.pathname;
 res.setHeader('Cache-Control','no-store');
 if(p==='/handoff'){
   const {challenge}=JSON.parse(await body(req));
   if(!/^[a-f0-9]{64}$/.test(challenge))return res.writeHead(400).end();
   const u=await verified(req.headers.authorization);
   const code=randomBytes(32).toString('hex');
   await db`insert into saqina_preview.login_codes(hash,actor,challenge) values(${createHash('sha256').update(code).digest('hex')},${u.id},${challenge})`;
   return res.end(JSON.stringify({code}));
 }
 const auth=p.startsWith('/auth/v1/'),rest=p.startsWith('/rest/v1/');
 if(auth||rest){
   const target=p.slice(auth?8:8);
   const raw=['GET','HEAD'].includes(req.method)?undefined:await body(req);
   if(auth&&raw){const payload=JSON.parse(raw);
     if(payload.email||payload.phone&&!/^\+?65870000\d{2}$/.test(payload.phone))return res.writeHead(400).end(JSON.stringify({msg:'Use only a configured local test phone.'}));
   }
   const headers={'Content-Type':'application/json'};
   if(req.headers.authorization?.startsWith('Bearer ')&&!req.headers.authorization.includes('sb_publishable_'))headers.Authorization=req.headers.authorization;
   const r=await fetch('http://127.0.0.1:'+(auth?'4331':'4332')+target+url.search,{method:req.method,headers,body:raw});
   const data=await r.text();
   // Peekaa repeats the chosen PIN after OTP verification. GoTrue 2.199 reports
   // same_password when it already matches, so return the verified unchanged user.
   if(auth&&target==='/user'&&req.method==='PUT'&&r.status===422&&JSON.parse(data).error_code==='same_password'){
     return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(await verified(headers.Authorization)));
   }
   if(auth&&r.ok&&data){const result=JSON.parse(data);if(result.access_token)await mirrorUser(await verified('Bearer '+result.access_token));}
   return res.writeHead(r.status,{'Content-Type':'application/json'}).end(data);
 }
 if(p==='/runtime-config.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end('window.__FRENLY_RUNTIME_CONFIG__='+JSON.stringify({schemaVersion:2,environment:'test',projectRef:'local',supabaseUrl:origin,supabasePublishableKey:'sb_publishable_localpreview0000000000000000',customerPhoneOtpEnabled:true,customerWhatsappOtpEnabled:false,webPushPublicKey:''}));
 if(p==='/checkout-link.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(clientScript);
 if(p==='/api/build')return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({build:'local-preview'}));
 if(p==='/ephemeral-auth.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(`const sdk=window.supabase;window.supabase={...sdk,createClient:(url,key,opts={})=>sdk.createClient(url,key,{...opts,auth:{...opts.auth,persistSession:false}})};`);
 if(p==='/sw.js')return res.writeHead(404).end();
 const name=['/','/app','/index.html'].includes(p)?'index.gen.html':p.slice(1);
 const file=path.resolve(app,name),type=mime[path.extname(file)];
 if(!file.startsWith(app+path.sep)||!type||name.startsWith('api/'))return res.writeHead(404).end();
 let data=await readFile(file);
 if(name==='index.gen.html'){
   data=data.toString().replace(/(<script src="\/vendor\/supabase-js[^>]+><\/script>)/,'$1<script src="/ephemeral-auth.js"></script>').replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/,'').replace('</body>','<script src="/checkout-link.js" defer></script></body>');
   res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors http://127.0.0.1:4328; object-src 'none'; base-uri 'self'; worker-src 'none'");
 }
 return res.writeHead(200,{'Content-Type':type}).end(data);
 }catch(e){return res.writeHead(e.code==='ENOENT'?404:400).end('Local Peekaa request unavailable');}
}).listen(4330,'127.0.0.1');
