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
 if(url.endsWith('customer_get_wallet'))return Response.json([{business:{slug:'saqina-house'},loyalty:{balance:80}}]);
 if(url.endsWith('customer_get_profile'))return Response.json({profile:{full_name:'Demo Member'}});
 return Response.json({active:[],benefits:[]});
};
(async()=>{
 const shop=(await import('../api/member.js')).default;
 const browser=await (process.env.WEBKIT?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({channel:'chrome'}));
 try{
 for(const width of [390,820,1366]){
 const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<1000,isMobile:width<1000,serviceWorkers:'block'});
 const page=await context.newPage();
 page.setDefaultTimeout(8500);
 page.on('pageerror',e=>console.error(e.message));
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  const respond=r=>route.fulfill({status:r.statusCode,headers:Object.fromEntries(Object.entries(r.headers).map(([k,v])=>[k.toLowerCase(),v])),json:r.data||{}});
  // WebKit omits Cookie from intercepted headers. Read only the shop cookie from its browser jar.
  const shopCookie=async()=> (await context.cookies(host)).filter(c=>c.name==='__Host-saqina-member'&&c.secure&&c.httpOnly).map(c=>c.name+'='+c.value).join(';');
  if(u.origin===peek){
   if(u.pathname==='/index.html')return route.fulfill({contentType:'text/html',body:'<script type="module">import {startSaqinaReturn} from "/saqina-member-return.js";startSaqinaReturn({auth:{getSession:async()=>({data:{session:{user:{},access_token:"'+token+'"}}})}})</script>'});
   if(u.pathname==='/saqina-member-return.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(root+'/app/saqina-member-return.js')});
   if(u.pathname==='/api/saqina-membership')return respond(await call(provider,req.postDataJSON(),{origin:peek,authorization:'Bearer '+token}));
  }
  if(u.origin!==host)return route.abort();
  if(u.pathname==='/api/member')return respond(await call(shop,req.postDataJSON(),{host:u.host,origin:host,cookie:process.env.WEBKIT?await shopCookie():(await req.allHeaders()).cookie},req.method()));
  return route.fulfill({response:await route.fetch({url:'http://127.0.0.1:4612'+u.pathname+u.search})});
 });
 await page.goto(host+'/#beauty',{waitUntil:'domcontentloaded'});
 await page.locator('.sku').first().waitFor();
 assert.equal(await page.locator('.sku').count(),65);
 assert.equal(await page.locator('.sku .price').getByText('Price pending').count(),0);
 assert.equal(await page.locator('.sku:has([data-id="sqn-cell-repair"]) .price').innerText(),'S$198.00');
 await page.waitForFunction(()=>document.querySelector('video.ready')?.videoWidth===1280);
 await page.evaluate(()=>scrollTo(0,245));
 await page.waitForFunction(()=>document.querySelector('video').currentTime>.2);
 await page.evaluate(()=>scrollTo(0,0));
 await page.locator('.sku button[data-act="add"][data-id="youxi-2-1"]').last().click();
 await page.keyboard.press('Escape');
 await page.evaluate(()=>scrollTo(0,0));
 await page.locator('.utility a[href="#account"]').click();
 await page.locator('.account-label').filter({hasText:'Demo'}).waitFor();
 assert.match(await page.locator('.account-label').innerText(),/80 points/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('#count').textContent(),'1');
 assert.equal(page.url(),host+'/#beauty');
 await page.screenshot({path:'/tmp/sqn-'+width+'.png'});
 await page.reload();
 await page.locator('.account-label').filter({hasText:'Demo'}).waitFor();
 console.log(width,'passed');
 await context.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
