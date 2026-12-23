const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const root=process.env.PEEKAA_ROOT;
const provider=require(root+'/app/api/saqina-membership.js');
process.env.SAQINA_MEMBERSHIP_SIGNING_KEY='fake-key';
const host='https://saqinahouse.com',peek='https://www.peekaa.asia';
const token='a.'+Buffer.from(JSON.stringify({exp:Date.now()/1000+3600})).toString('base64url')+'.b';
async function call(fn,body,headers,method='POST'){
 let res={headers:{},statusCode:200,status(n){this.statusCode=n;return this},setHeader(k,v){this.headers[k]=v},json(x){this.data=x},end(){}};
 await fn({method,body,headers},res);
 return res;
}
global.fetch=async(url,opts)=>{
 if(url===peek+'/api/saqina-membership'){
  const r=await call(provider,JSON.parse(opts.body),{});
  return Response.json(r.data||{},{status:r.statusCode});
 }
 if(url.endsWith('/user'))return Response.json({id:'demo'});
 if(url.endsWith('customer_paid_membership_v1323'))return Response.json({plan_id:'7e33cc99-fd24-4d97-bcfb-c2acfa515852',active:true,paid_cents:9900,starts_at:'2020-01-01',ends_at:'infinity',discount_percent:20});
 if(url.endsWith('customer_get_wallet'))return Response.json([{business:{slug:'saqina-house'},loyalty:{balance:80}}]);
 if(url.endsWith('customer_get_profile'))return Response.json({profile:{full_name:'Demo Member'}});
 return Response.json({active:[],benefits:[],tier:{label:'Gold'}});
};
(async()=>{
 const {default:middleware,config}=await import('data:text/javascript;base64,'+fs.readFileSync(root+'/app/middleware.js').toString('base64'));
 assert(config.matcher.includes('/login/saqinahouse'));
 const shop=(await import('../api/member.js')).default;
 const browser=await (process.env.WEBKIT?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({channel:'chrome'}));
 try{
 for(const [width,routeName,scenario] of [
   [390,'beauty','normal'],[820,'product/youxi-2-1','normal'],
   [1366,'account','normal'],[1366,'bag','blocked'],[390,'bag','retry'],[390,'bag','transient'],[390,'bag','rejected'],[390,'bag','identity'],[390,'bag','expiredAttempt'],
   [1366,'orders','cancel'],[390,'orders','normal'],[390,'account','shared'],[1366,'account','shared']
 ]){
 let releaseWallet;
 const walletGate=new Promise(resolve=>{releaseWallet=resolve});
 let providerVisits=0, popupCount=0, attempts=0, identityReads=0;
 const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<1000,isMobile:width<1000,serviceWorkers:'block'});
 const page=await context.newPage();
 page.setDefaultTimeout(8500);
 context.on('page',()=>popupCount++);
 if(scenario==='expiredAttempt')await page.addInitScript(()=>{
   if(location.origin!=='https://saqinahouse.com'||!location.hash.startsWith('#saqina-return='))return;
   const key='saqina-login-attempt', attempt=JSON.parse(sessionStorage.getItem(key));
   if(!attempt.renewed)sessionStorage.setItem(key,JSON.stringify({...attempt,until:Date.now()-1}));
 });
 if(scenario==='blocked')await page.addInitScript(()=>{window.open=()=>null});
 page.on('pageerror',e=>console.error(e.message));
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  const respond=r=>route.fulfill({status:r.statusCode,headers:Object.fromEntries(Object.entries(r.headers).map(([k,v])=>[k.toLowerCase(),v])),json:r.data||{}});
  // WebKit omits Cookie from intercepted headers. Read only the shop cookie from its browser jar.
  const shopCookie=async()=> (await context.cookies(host)).filter(c=>c.name==='__Host-saqina-member'&&c.secure&&c.httpOnly).map(c=>c.name+'='+c.value).join(';');
  if(u.origin==='https://peekaa.asia'){
   assert.equal(u.pathname,'/login/saqinahouse');
   assert.match(u.searchParams.get('saqina_challenge'),/^[a-f0-9]{64}$/);
   u.hostname='www.peekaa.asia';
   // Playwright WebKit cannot fulfill an intercepted redirect with 308.
   return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(u.href)+'+location.hash)</script>'});
  }
  if(u.origin===peek){
   if(u.pathname==='/login/saqinahouse'&&!u.searchParams.has('saqina_handoff')){
     const res=middleware(new Request(req.url()));
     assert.equal(res.headers.get('location'),host+'/#saqina-sign-in');
     assert.equal(res.status,302);
     // WebKit interception cannot fulfil 3xx. Follow the middleware's exact Location.
     if(process.env.WEBKIT)return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(res.headers.get('location'))+')</script>'});
     return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:''});
   }
   if(u.pathname==='/login/saqinahouse'){
     assert.equal(new URL(middleware(new Request(req.url())).headers.get('x-middleware-rewrite')).pathname,'/index.gen.html');
     providerVisits++;
     const inTab=scenario==='shared'||width<1000 || scenario==='blocked' || providerVisits>1;
     assert.equal(u.searchParams.has('saqina_challenge'),inTab);
     if(scenario==='cancel' && providerVisits===1)return route.fulfill({contentType:'text/html',body:'<script>window.close()</script>'});
   }
   if(u.pathname==='/login/saqinahouse'&&scenario==='shared'){
     // The auth event must trigger the handoff even when the polling clock is suspended.
     return route.fulfill({contentType:'text/html',body:`<script type="module">
      import {startSaqinaReturn} from "/saqina-member-return.js";
      window.setInterval=()=>0;
      let session=null;
      startSaqinaReturn({auth:{getSession:async()=>({data:{session}}),
       onAuthStateChange(cb){setTimeout(()=>{session={user:{},access_token:"${token}"};cb('SIGNED_IN',session)},30)}
      }})</script>`});
   }
   if(u.pathname==='/login/saqinahouse')return route.fulfill({contentType:'text/html',body:'<script type="module">import {startSaqinaReturn} from "/saqina-member-return.js";startSaqinaReturn({auth:{getSession:async()=>({data:{session:{user:{},access_token:"'+token+'"}}})}})</script>'});
   if(u.pathname==='/saqina-member-return.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(root+'/app/saqina-member-return.js')});
   if(u.pathname==='/api/saqina-membership')return respond(await call(provider,req.postDataJSON(),{origin:peek,authorization:'Bearer '+token}));
  }
  if(u.origin!==host)return route.abort();
  if(u.pathname==='/api/member' && req.method()==='POST'){
    attempts++;
    if(scenario==='rejected'&&attempts===1)return route.fulfill({status:401,json:{}});
    if((scenario==='retry'&&attempts<=2)||(scenario==='transient'&&attempts===1))return route.fulfill({status:503,json:{}});
  }
  const identity=req.headers()['x-saqina-identity'];
  if(scenario==='identity'&&attempts>0&&u.pathname==='/api/member'&&identity&&++identityReads===1)return route.fulfill({status:503,json:{}});
  if(scenario==='shared'&&attempts>0&&u.pathname==='/api/member'&&req.method()==='GET'&&!identity)await walletGate;
  if(u.pathname==='/api/member')return respond(await call(shop,req.postDataJSON(),{host:u.host,origin:host,'x-saqina-identity':identity,cookie:process.env.WEBKIT?await shopCookie():(await req.allHeaders()).cookie},req.method()));
  if(u.searchParams.get('action')==='customer-orders')return route.fulfill({json:{orders:[]}});
  const response=await route.fetch({url:(process.env.SAQINA_TEST_ORIGIN||'http://127.0.0.1:4612')+u.pathname+u.search});
  if(u.searchParams.get('action')==='catalog'){
   const data=await response.json();
   for(const p of data.products)p.price=p.catalog_key==='sqn-cell-repair'?19800:5500;
   return route.fulfill({json:data});
  }
  return route.fulfill({response});
 });
 await page.goto(host+'/#beauty',{waitUntil:'domcontentloaded'});
 await page.locator('.sku').first().waitFor();
 assert.equal(await page.locator('.sku').count(),62);
 assert.equal(await page.locator('.sku .price').getByText('Price pending').count(),0);
 assert.equal(await page.locator('.sku:has([data-id="sqn-cell-repair"]) .price').innerText(),'S$198.00');
 await page.waitForFunction(()=>document.querySelector('video.ready')?.videoWidth===1280);
 await page.evaluate(()=>scrollTo(0,245));
 await page.waitForFunction(()=>document.querySelector('video').currentTime>.2);
 await page.evaluate(()=>scrollTo(0,0));
 await page.locator('.sku button[data-act="add"][data-id="youxi-2-1"]').last().click();
 await page.keyboard.press('Escape');
 await page.evaluate(()=>scrollTo(0,0));
 if(scenario==='shared')await page.goto(peek+'/login/saqinahouse?next=https://example.invalid',{waitUntil:'commit'});
 else {
 await page.evaluate(routeName=>location.hash=routeName,routeName);
 if(routeName==='product/youxi-2-1')await page.locator('.product-detail').waitFor();
 const login=['bag','account','orders'].includes(routeName)?'[data-act="peekaa-shop-login"]':'.utility a[href="#account"]';
 await page.locator(login).first().click();
 }
 if(['retry','rejected','cancel'].includes(scenario)){
   await page.locator('#peekaa-feedback button').first().waitFor();
   assert.equal(attempts,scenario==='retry'?2:scenario==='rejected'?1:0);
   assert.equal(await page.locator('.account-label').innerText(),'Sign in');
   assert.equal(await page.locator('#count').textContent(),'1');
   await page.getByRole('button',{name:'Continue in this tab'}).click();
 }
 await page.locator('.account-label').filter({hasText:'Demo'}).waitFor();
 if(scenario==='shared'){
   await page.locator('.sh-welcome').waitFor();
   await page.locator('.account-label').click();
   await page.getByText('Loading your rewards…').first().waitFor();
   assert.equal(page.url(),host+'/#account');
 }
 if(scenario==='expiredAttempt'){assert.equal(providerVisits,2);assert.equal(attempts,1)}
 if(scenario==='transient')assert.equal(attempts,2);
 if(scenario==='identity')assert.equal(identityReads,2);
 releaseWallet();
 await page.locator('.account-label').filter({hasText:'80 points'}).waitFor();
 if(scenario==='shared'){
   assert.match(await page.locator('#member-panel').innerText(),/Gold/);
   assert.match(await page.locator('#member-panel').innerText(),/20% off products/);
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('#member-panel').isVisible(),false);
 }
 if(routeName==='beauty')assert.equal(await page.locator('.sku .price').filter({hasText:'20% off'}).count(),62);
 if(routeName==='bag')assert.match(await page.locator('main').innerText(),/VIP · 20% off/);
 if(routeName.startsWith('product/'))assert.match(await page.locator('.product-detail .price').innerText(),/20% off/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('#count').textContent(),'1');
 assert.equal(page.url(),host+'/#'+routeName);
 assert.equal(popupCount,width===1366 && !['blocked','shared'].includes(scenario)?1:0);
 assert.equal(context.pages().length,1);
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('saqina-login-attempt')),null);
 assert.equal(await page.locator('#peekaa-feedback').count(),0);
 await page.screenshot({path:'/tmp/sqn-'+width+'.png'});
 await page.reload();
 await page.locator('.account-label').filter({hasText:'Demo'}).waitFor();
 if(scenario==='shared'){
   await page.goto(peek+'/login/saqinahouse');
   await page.locator('.sh-welcome').waitFor();
   assert.equal(providerVisits,1);
   assert.equal(page.url(),host+'/#account');
 }
 console.log(width,routeName,scenario,'passed');
 await context.unrouteAll({behavior:'wait'});
 await context.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
