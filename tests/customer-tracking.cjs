// Local synthetic Peekaa-only checkout and tracking. No production payment or customer calls.
// NODE_PATH=/path/to/playwright/node_modules node tests/customer-tracking.cjs
// SAQINA_TRACKING_PREVIEW_PORT=4364 starts the same fixture for review.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const a='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const orderId='12345678-abcd-4321-aaaa-123456789abc',normalId='87654321-abcd-4321-aaaa-123456789abc';
const fixture={status:'Packing',expired:false,purchases:0,normalPurchased:false,cancelPopup:false};
const memberOf=req=>fixture.expired?null:/demo-member=one/.test(req.headers.cookie||'')?a:/demo-member=two/.test(req.headers.cookie||'')?b:null;
const sample=()=>({id:orderId,state:'paid',qty:1,subtotal:2000,total:1800,label:'Synthetic voucher',peekaa_used_at:'2026-12-05T01:00:00Z',fulfilment:fixture.status,timeline:[{stage:'Packing',at:'2026-12-05T02:00:00Z'},...(fixture.status!=='Packing'?[{stage:fixture.status,at:'2026-12-05T03:00:00Z'}]:[])],parcels:fixture.status==='Shipped'?[{courier:'Synthetic courier',tracking:'TEST123',trackingUrl:'https://courier.example/track/TEST123',status:'Shipped',timeline:[{stage:'Shipped',at:'2026-12-05T03:00:00Z'}]}]:[]});
const normal=()=>({...sample(),id:normalId,created:'2026-07-01T01:00:00Z',stage:fixture.normalPurchased?'Pre-order confirmed':fixture.status,payment:'Paid',method:'Delivery',destination:'Synthetic delivery',items:[{id:'sqn-cell-repair',name:'Synthetic face oil',qty:2,price:2000,delivery:{from:'2026-12-10T15:59:59Z',through:'2026-12-12T15:59:59Z'}}],history:sample().timeline.map(e=>({stage:e.stage,created:e.at}))});
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),member=memberOf(req);
 res.setHeader('Cache-Control','no-store');
 const json=(body,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body))};
 if(['/demo/signed-in','/demo/signed-out','/demo/other-account'].includes(url.pathname)){
  fixture.expired=false;const who=url.pathname.endsWith('signed-in')?'one':url.pathname.endsWith('other-account')?'two':'';
  res.writeHead(302,{'Set-Cookie':'demo-member='+who+'; SameSite=Lax; Path=/','Location':'/?demo=1#orders'});res.end();return;
 }
 if(url.pathname==='/demo/update'&&req.method==='POST'){fixture.status=fixture.status==='Packing'?'Ready to ship':'Shipped';json({status:fixture.status});return}
 if(url.pathname==='/demo/payment'){
  if(!member){json({error:'Sign in required'},401);return}
  fixture.normalPurchased=true;res.writeHead(302,{Location:'/#orders'}).end();return;
 }
 if(url.pathname==='/login/saqinahouse'&&url.searchParams.has('saqina_handoff')&&process.env.SAQINA_TRACKING_PREVIEW_PORT){
  res.writeHead(200,{'Content-Type':'text/html'});res.end('<h1>Synthetic Peekaa sign-in</h1><script>const state=new URL(location).searchParams.get("saqina_handoff");addEventListener("message",e=>{if(e.origin===location.origin&&e.data?.type==="saqina-shop-connect")e.source.postMessage({type:"peekaa-shop-return",state:e.data.state,token:"fixture.signature"},location.origin)});opener.postMessage({type:"peekaa-shop-ready",state},location.origin)</script>');return;
 }
 if(url.pathname==='/api/member'){
  if(req.method==='POST'){
   let raw='';for await(const chunk of req)raw+=chunk;
   if(JSON.parse(raw).token!=='fixture.signature'){json({error:'Invalid fixture'},401);return}
   fixture.expired=false;res.setHeader('Set-Cookie','demo-member=one; HttpOnly; SameSite=Lax; Path=/');json({member:{id:a,name:'Synthetic shopper',wallet:{joined:false}}});return;
  }
  if(req.method==='DELETE'){res.setHeader('Set-Cookie','demo-member=; Max-Age=0; SameSite=Lax; Path=/');json({member:null});return}
  json({member:member?{id:member,name:member===a?'Synthetic shopper':'Other synthetic account',wallet:{joined:false}}:null});return;
 }
 if(url.pathname==='/api/test-voucher'){
  if(!member){json({error:'Sign in with Peekaa'},401);return}
  json(req.method==='GET'?{orders:member===a?[sample()]:[]}:{error:'Unsupported synthetic request'},req.method==='GET'?200:404);return;
 }
 if(url.pathname==='/api/shop'){
  const action=url.searchParams.get('action');
  if(action==='config'){json({live:true,checkoutReady:true,paymentsConfigured:true,voucherTest:true,url:'https://fixture.supabase.co',key:'fixture-public-key',vapid:''});return}
  if(action==='catalog'){json({settings:{checkout_open:true,pickup_enabled:true,delivery_enabled:true,rate:500,pickup:'Synthetic pickup',returns:'Synthetic returns',discount:0},products:[{id:'11111111-1111-4111-8111-111111111111',catalog_key:'sqn-cell-repair',name:'Synthetic face oil',price:2000,available:20,visible:true,eta:'1–3 days',min_days:1,max_days:3,business:false,preorder:false}]});return}
  if(action==='customer-orders'){json(member?{orders:member===a?[normal()]:[]}:{error:'Sign in with Peekaa'},member?200:401);return}
  if(action==='checkout'){
   if(!member){json({error:'Sign in with Peekaa before checkout.'},401);return}
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
   assert.equal(body.items[0].qty,2);fixture.purchases++;json({orderId:normalId,redirect:'/demo/payment'});return;
  }
  if(action==='orders'){json({admin:false,orders:[]});return}
  json({});return;
 }
 const file=path.resolve(root,'public',url.pathname==='/'?'index.html':url.pathname.slice(1));
 if(!file.startsWith(path.join(root,'public')+path.sep)){res.writeHead(404).end();return}
 try{
  let bytes=await fs.readFile(file);
  if(url.pathname==='/app.js'&&process.env.SAQINA_TRACKING_PREVIEW_PORT)bytes=Buffer.from(bytes.toString().replaceAll('https://www.peekaa.asia','http://'+req.headers.host));
  if(url.pathname==='/'&&url.searchParams.has('demo'))bytes=Buffer.from(bytes.toString().replace('<body>','<body><div style="padding:12px;background:#fff3cf;text-align:center">Local synthetic Peekaa-only preview · <a href="/demo/signed-in">Signed in</a> · <a href="/demo/signed-out">Signed out</a> · <a href="/demo/other-account">Other account</a> · <button type="button" onclick="fetch(\'/demo/update\',{method:\'POST\'}).then(r=>r.json()).then(d=>this.textContent=\'Updated to \'+d.status)">Advance synthetic order</button></div>'));
  res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404).end()}
});
async function contextFor(browser,origin,width,member){
 const context=await browser.newContext({viewport:{width,height:900}});
 if(member)await context.addCookies([{name:'demo-member',value:member,url:origin}]);
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(url.startsWith(origin))return route.continue();
  if(url.startsWith('https://www.peekaa.asia/login/saqinahouse')&&fixture.cancelPopup)return route.fulfill({contentType:'text/html',body:'<h1>Synthetic cancelled sign-in</h1>'});
  if(url.startsWith('https://www.peekaa.asia/login/saqinahouse'))return route.fulfill({contentType:'text/html',body:`<h1>Synthetic Peekaa sign-in</h1><script>
   const origin=${JSON.stringify(origin)},state=new URL(location).searchParams.get('saqina_handoff');
   addEventListener('message',e=>{if(e.origin===origin&&e.data?.type==='saqina-shop-connect')e.source.postMessage({type:'peekaa-shop-return',state:e.data.state,token:'fixture.signature'},origin)});
   opener.postMessage({type:'peekaa-shop-ready',state},origin);
  </script>`});
  return route.abort();
 });return context;
}
async function run(browser,origin,width){
 fixture.status='Packing';fixture.expired=false;fixture.purchases=0;fixture.normalPurchased=false;
 const context=await contextFor(browser,origin,width);const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Guest has neither order data nor a payment button, even with an old receipt proof.
 await page.goto(origin+'/#test-order/'+orderId+'?receipt=cs_test_'+'A'.repeat(50));
 await page.getByRole('heading',{name:'Sign in with Peekaa',exact:true}).waitFor();
 assert.equal(await page.locator('[data-order-id]').count(),0);assert.ok(!page.url().includes('receipt='));
 await page.evaluate(()=>localStorage.setItem('saqina-bag-live',JSON.stringify({'sqn-cell-repair':2})));
 await page.goto(origin+'/#bag');await page.locator('#peekaa-checkout-gate').waitFor();
 assert.equal(await page.getByRole('button',{name:'Continue to payment',exact:true}).count(),0);
 assert.match(await page.locator('#checkout-estimates').innerText(),/Estimated delivery/);
 await page.locator('#checkout [value="Pickup"]').check();
 assert.ok(!(await page.locator('#checkout-estimates').isVisible()));
 fixture.cancelPopup=true;const cancelledReady=page.waitForEvent('popup');await page.locator('#peekaa-checkout-gate button[data-act=peekaa-shop-login]').click();const cancelled=await cancelledReady;await cancelled.getByRole('heading',{name:'Synthetic cancelled sign-in'}).waitFor();await cancelled.close();fixture.cancelPopup=false;assert.equal(fixture.purchases,0);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saqina-bag-live'))['sqn-cell-repair']),2);
 // Real popup bridge, fulfilled locally at the provider's origin; bag and choice survive.
 const [popup]=await Promise.all([page.waitForEvent('popup'),page.locator('#peekaa-checkout-gate button[data-act=peekaa-shop-login]').click()]);
 await page.getByRole('button',{name:'Continue to payment',exact:true}).waitFor();
 assert.ok(popup.isClosed());assert.equal(await page.locator('#checkout [name=method]:checked').inputValue(),'Pickup');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saqina-bag-live'))['sqn-cell-repair']),2);
 fixture.expired=true;await page.getByRole('button',{name:'Continue to payment',exact:true}).click();await page.locator('#peekaa-checkout-gate').waitFor();assert.equal(fixture.purchases,0);
 await page.locator('#peekaa-checkout-gate button[data-act=peekaa-shop-login]').click();await page.getByRole('button',{name:'Continue to payment',exact:true}).waitFor();assert.equal(await page.locator('#checkout [name=method]:checked').inputValue(),'Pickup');
 await page.getByRole('button',{name:'Continue to payment',exact:true}).click();
 await page.locator('#customer-orders .delivery-progress').waitFor();assert.equal(fixture.purchases,1);
 assert.equal(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('saqina-bag-live'))).length),0);
 assert.match(await page.locator('#customer-orders').innerText(),/Estimated delivery 10 Dec 2026 – 12 Dec 2026/);
 await page.evaluate(()=>window.orderNode=document.querySelector('#customer-orders [data-order-id]'));
 fixture.status='Shipped';
 await page.waitForFunction(()=>document.querySelector('#customer-orders')?.textContent.includes('TEST123'),{},{timeout:22000});
 assert.equal(await page.locator('#customer-orders').getByRole('link',{name:'Track parcel 1'}).getAttribute('href'),'https://courier.example/track/TEST123');
 assert.ok(await page.evaluate(()=>orderNode===document.querySelector('#customer-orders [data-order-id]')));
 // Expiry hides details and creates no second checkout; re-login recovers history.
 fixture.expired=true;await page.getByRole('button',{name:'Refresh tracking',exact:true}).click();
 await page.getByRole('heading',{name:'Sign in with Peekaa',exact:true}).waitFor();assert.equal(await page.locator('[data-order-id]').count(),0);assert.equal(fixture.purchases,1);
 await context.close();fixture.expired=false;
 const returning=await contextFor(browser,origin,width,'one');const returningPage=await returning.newPage();returningPage.on('pageerror',e=>errors.push(e.message));
 await returningPage.goto(origin+'/#orders');await returningPage.locator('#customer-orders .delivery-progress').waitFor();assert.match(await returningPage.locator('#customer-orders').innerText(),/TEST123/);
 await returningPage.goto(origin+'/#account');await returningPage.getByRole('button',{name:'Sign out of this shop',exact:true}).click();
 await returningPage.goto(origin+'/#orders');await returningPage.getByRole('heading',{name:'Sign in with Peekaa',exact:true}).waitFor();assert.equal(await returningPage.locator('[data-order-id]').count(),0);await returning.close();
 const other=await contextFor(browser,origin,width,'two');const otherPage=await other.newPage();otherPage.on('pageerror',e=>errors.push(e.message));
 await otherPage.goto(origin+'/#orders');await otherPage.locator('#customer-orders').waitFor();assert.equal(await otherPage.locator('[data-order-id]').count(),0);assert.match(await otherPage.locator('#customer-orders').innerText(),/No orders yet/);await other.close();
 assert.deepEqual(errors,[]);console.log(width+'px passed: required Peekaa popup sign-in, preserved bag/method, cancelled/expired sign-in recovery, member checkout, automatic tracking, expiry, fresh-device recovery, logout and account isolation.');
}
if(process.env.SAQINA_TRACKING_PREVIEW_PORT){server.listen(Number(process.env.SAQINA_TRACKING_PREVIEW_PORT),'127.0.0.1',()=>console.log('Synthetic Peekaa-only preview: http://127.0.0.1:'+server.address().port+'/demo/signed-out'))}
else (async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome'});try{for(const width of [1440,768,390])await run(browser,origin,width)}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
