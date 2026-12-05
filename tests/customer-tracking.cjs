// Local synthetic customer/guest tracking; never contacts production or sends notifications.
// NODE_PATH=/path/to/playwright/node_modules node tests/customer-tracking.cjs
// SAQINA_TRACKING_PREVIEW_PORT=4363 starts the same fixture as an interactive preview.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const orderId='12345678-abcd-4321-aaaa-123456789abc',receipt='cs_test_'+'A'.repeat(50);
const fixture={status:'Packing',expired:false};
const sample=()=>({id:orderId,state:'paid',qty:1,subtotal:2000,total:1800,label:'Synthetic voucher',peekaa_used_at:'2026-12-05T01:00:00Z',fulfilment:fixture.status,
 timeline:[{stage:'Packing',at:'2026-12-05T02:00:00Z'},...(fixture.status!=='Packing'?[{stage:fixture.status,at:'2026-12-05T03:00:00Z'}]:[])],
 parcels:fixture.status==='Shipped'?[{courier:'Synthetic courier',tracking:'TEST123',status:'Shipped',timeline:[{stage:'Shipped',at:'2026-12-05T03:00:00Z'}]}]:[]});
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),member=/demo-member=one/.test(req.headers.cookie||'');
 res.setHeader('Cache-Control','no-store');
 const json=(body,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body))};
 if(url.pathname==='/demo/signed-in'||url.pathname==='/demo/signed-out'){
  const signed=url.pathname.endsWith('signed-in');res.writeHead(302,{'Set-Cookie':'demo-member='+(signed?'one':'')+'; SameSite=Lax; Path=/','Location':signed?'/?demo=1#orders':'/?demo=1#test-order/'+orderId+'?receipt='+receipt});res.end();return;
 }
 if(url.pathname==='/demo/update'&&req.method==='POST'){fixture.status=fixture.status==='Packing'?'Ready to ship':'Shipped';json({status:fixture.status});return}
 if(url.pathname==='/api/member'){json({member:member?{id:'synthetic-member',name:'Synthetic shopper',wallet:{joined:false}}:null});return}
 if(url.pathname==='/api/test-voucher'){
  if(req.method==='GET'){json(member?{orders:[sample()]}:{error:'Sign in required'},member?200:401);return}
  let raw='';for await(const chunk of req)raw+=chunk;const b=JSON.parse(raw);
  json(b.order===orderId&&b.receipt===receipt&&!fixture.expired?{order:sample()}:{error:'Receipt unavailable.'},b.order===orderId&&b.receipt===receipt&&!fixture.expired?200:404);return;
 }
 if(url.pathname==='/api/shop'){
  const action=url.searchParams.get('action');
  if(action==='config'){json({live:true,voucherTest:true,url:'https://fixture.supabase.co',key:'fixture-public-key',vapid:''});return}
  if(action==='catalog'){json({settings:{rate:500,pickup:'Synthetic pickup',returns:'Synthetic returns',discount:0},products:[]});return}
  if(action==='orders'){
   let user;try{user=JSON.parse(Buffer.from((req.headers.authorization||'').split('.')[1],'base64url')).sub}catch{}
   json({admin:false,orders:user==='shop-user'?[{...sample(),payment:'Paid',buyer:user,stage:fixture.status,method:'Delivery',destination:'Synthetic delivery',items:[{id:'p1',name:'Synthetic face oil',qty:1,price:2000}],history:sample().timeline.map(e=>({stage:e.stage,created:e.at}))}]:[]});return;
  }
  json({});return;
 }
 const file=path.resolve(root,'public',url.pathname==='/'?'index.html':url.pathname.slice(1));
 if(!file.startsWith(path.join(root,'public')+path.sep)){res.writeHead(404).end();return}
 try{
  let bytes=await fs.readFile(file);
  if(url.pathname==='/'&&url.searchParams.has('demo'))bytes=Buffer.from(bytes.toString().replace('<body>','<body><div style="padding:12px;background:#fff3cf;text-align:center">Local synthetic tracking preview · <a href="/demo/signed-in">Signed in</a> · <a href="/demo/signed-out">Signed out with receipt</a> · <button type="button" onclick="fetch(\'/demo/update\',{method:\'POST\'}).then(r=>r.json()).then(d=>this.textContent=\'Updated to \'+d.status)">Advance synthetic order</button> · Customer view updates within 15 seconds</div>'));
  res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404).end()}
});
async function run(browser,origin,width){
 fixture.status='Packing';fixture.expired=false;
 const context=await browser.newContext({viewport:{width,height:900}});
 await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/#test-order/'+orderId+'?receipt='+receipt);
 await page.locator('.delivery-progress').waitFor();
 assert.match(await page.locator('.delivery-progress').innerText(),/Packing/);
 assert.ok(!page.url().includes(receipt));
 await page.evaluate(()=>window.receiptNode=document.querySelector('[data-order-id]'));
 fixture.status='Shipped';
 await page.waitForFunction(()=>document.querySelector('.delivery-progress')?.textContent.includes('TEST123'),{},{timeout:22000});
 assert.ok(await page.evaluate(()=>receiptNode===document.querySelector('[data-order-id]')));
 assert.match(await page.locator('#main').innerText(),/48 hours/);
 // Recovery from the Track your orders link in the same browser.
 await page.goto(origin+'/#orders');
 await page.getByRole('link',{name:'Track your recent test order'}).click();
 await page.locator('.delivery-progress').waitFor();
 assert.match(await page.locator('.delivery-progress').innerText(),/Shipped/);
 fixture.expired=true;
 await page.getByRole('button',{name:'Refresh tracking',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.delivery-progress'));
 assert.match(await page.locator('#main').innerText(),/unavailable or expired/);
 assert.ok(await page.getByRole('button',{name:'Sign in with Peekaa',exact:true}).isVisible());
 await context.close();
 const memberContext=await browser.newContext({viewport:{width,height:900}});
 await memberContext.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await memberContext.addCookies([{name:'demo-member',value:'one',url:origin}]);
 const memberPage=await memberContext.newPage();memberPage.on('pageerror',e=>errors.push(e.message));
 await memberPage.goto(origin+'/#orders');
 await memberPage.locator('#peekaa-orders .delivery-progress').waitFor();
 assert.match(await memberPage.locator('#peekaa-orders').innerText(),/TEST123/);
 // A different signed-in account gets no other member's orders.
 await memberContext.addCookies([{name:'demo-member',value:'other',url:origin}]);
 await memberPage.reload();
 await memberPage.getByRole('button',{name:'Sign in with Peekaa',exact:true}).waitFor();
 assert.equal(await memberPage.locator('#peekaa-orders [data-order-id]').count(),0);
 await memberContext.close();
 // The existing shop-account path also receives normal fulfilment updates.
 const shopContext=await browser.newContext({viewport:{width,height:900}});
 await shopContext.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await shopContext.addInitScript(()=>{
  const exp=Math.floor(Date.now()/1000)+3600;
  const token=btoa(JSON.stringify({alg:'HS256',typ:'JWT'}))+'.'+btoa(JSON.stringify({sub:'shop-user',exp,iat:exp-3600,aud:'authenticated'}))+'.fixture';
  localStorage.setItem('sb-fixture-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture',expires_at:exp,expires_in:3600,token_type:'bearer',user:{id:'shop-user',email:'synthetic@example.test'}}));
 });
 const shopPage=await shopContext.newPage();shopPage.on('pageerror',e=>errors.push(e.message));
 await shopPage.goto(origin+'/#orders');
 await shopPage.locator('#shop-orders .delivery-progress').waitFor();
 assert.match(await shopPage.locator('#shop-orders').innerText(),/TEST123/);
 assert.match(await shopPage.locator('#main').innerText(),/Automatic messages are not enabled/);
 await shopContext.close();assert.deepEqual(errors,[]);
 console.log(width+'px: signed-out receipt auto-updates, recent receipt recovery, expiry, Peekaa member scoping and shop-account tracking passed');
}
if(process.env.SAQINA_TRACKING_PREVIEW_PORT){
 server.listen(Number(process.env.SAQINA_TRACKING_PREVIEW_PORT),'127.0.0.1',()=>console.log('Synthetic tracking preview: http://127.0.0.1:'+server.address().port+'/demo/signed-out'));
}else (async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'chrome'});
 try{for(const width of [1440,390])await run(browser,origin,width)}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
