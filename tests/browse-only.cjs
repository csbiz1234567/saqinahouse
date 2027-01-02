// Start SAQINA_DISPLAY_ONLY=1 node scripts/preview-facials.mjs before running.
const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
const origin=process.env.SAQINA_TEST_ORIGIN||'http://127.0.0.1:4655';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const output=process.env.SAQINA_SHOTS;
async function run(width,denied=false,zh=false){
 const mobile=width<900;
 const b=mobile?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):await chromium.launch({channel:'chrome'});
 try{
  const ctx=await b.newContext({viewport:{width,height:mobile?844:930},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
  ctx.setDefaultTimeout(6500);
  const errors=[],writes=[];
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()!=='GET')writes.push(u.pathname);
    return u.origin===origin&&req.method()==='GET'?r.continue():r.abort();
  });
  await ctx.addInitScript(blocked=>{
   if(blocked)for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{get(){throw new DOMException('Storage disabled','SecurityError')}});
   else localStorage.setItem('saqina-bag-live',JSON.stringify({'sqn-test-oil':1}));
  },denied);
  // Regression for a shared sign-in returning to a still-cached older shop header.
  const legacy=width===1366;
  if(legacy)await ctx.route(origin+'/*',async r=>{
    if(r.request().resourceType()!=='document')return r.fallback();
    const response=await r.fetch(),html=await response.text();
    assert(html.includes('class="shop-action"'));
    return r.fulfill({response,body:html.replace('class="shop-action"','class="old-navigation"')});
  });
  const p=await ctx.newPage();
  const capture=async name=>{
   await p.waitForTimeout(120);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
   if(output)await p.screenshot({path:output+'/'+width+'-'+name+'.png',animations:'disabled'});
  };
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/'+(zh?'?lang=zh':'')+'#beauty');
  await p.locator('.availability-note').waitFor();
  assert.equal(await p.locator('.sku').count(),62);
  assert.equal(await p.locator('#count').isHidden(),true);
  await p.locator(legacy?'.old-navigation':'.shop-action').click();
  await p.locator('.availability-note').scrollIntoViewIfNeeded();
  assert.match(await p.locator('.availability-note').innerText(),zh?/暂时无法在线下单/:/Online ordering is paused/);
  await capture('catalogue');
  const add=p.locator('.sku button[data-act=add][data-id="sqn-cell-repair"]').last();
  assert.match(await add.innerText(),zh?/存入购物袋/:/Save to bag/);
  await add.focus();await p.keyboard.press('Enter');
  if(mobile){
   await p.locator('.product-stepper [data-act=add]:focus').waitFor();
   assert(await p.locator('#mini-bag').isHidden());
   await p.locator('#bag-toggle').focus();await p.keyboard.press('Enter');
  }
  await p.locator('#mini-bag [data-close]:focus').waitFor();
  await p.keyboard.press('Escape');
  assert(await (mobile?p.locator('#bag-toggle'):add).evaluate(el=>el===document.activeElement));
  await p.locator('#bag-toggle').click();
  await p.locator('#mini-bag .view-bag').click();
  const list=p.locator('.kept .customer-help a').first();
  await list.waitFor();await list.scrollIntoViewIfNeeded();
  const url=new URL(await list.getAttribute('href'));
  assert.equal(url.origin,'https://wa.me');assert.match(url.searchParams.get('text'),zh?/你好.*|细胞修护/:/1 × Cell Repair Oil/);
  assert.equal(await p.locator('#checkout,main [data-act="peekaa-shop-login"]').count(),0);
  assert.equal(await p.locator('.kept .purchase-item').count(),1);
  await capture('enquiry');
  await p.locator('.kept [data-act=remove]').click();
  await p.locator('.sh-empty').waitFor();
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('PASS',width,zh?'zh':'en',denied?'storage denied':'stale test item removed','catalogue, keyboard focus, WhatsApp draft, no checkout or writes');
 }finally{await b.close()}
}
(async()=>{for(const args of [[390],[320,true,true],[820,false,true],[1366,true]])await run(...args)})().catch(e=>{console.error(e);process.exitCode=1});
