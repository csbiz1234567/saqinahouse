const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
const origin=process.env.SAQINA_PREVIEW_ORIGIN||'http://127.0.0.1:4823';
const hidden=['youxi-5-26','youxi-8-10','youxi-8-17'];
(async()=>{
 for(const [width,height] of [[1440,960],[390,844],[820,1100],[320,800]]){
  const browser=await (width===1440?chromium.launch({channel:'chrome'}):webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE}));
  try{
   const p=await browser.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,reducedMotion:'reduce'});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.setDefaultTimeout(6000);
   const shot=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+width+'.png',fullPage:true})};
   const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
   await p.goto(origin+'/fu-tea?lang=en');
   await p.locator('.hero').evaluate(el=>el.decode());
   await fits();
   await shot('tea');
   const msg=async()=>new URL(await p.locator('.ask').getAttribute('href')).searchParams.get('text');
   assert.match(await msg(),/35 × 5 g/);
   assert.equal(await p.locator('[data-act=add],form').count(),0);
   await p.locator('label').last().click();
   assert.match(await msg(),/300 g/);
   assert.match(await p.locator('#brewing').innerText(),/250 ml/);
   await p.locator('[data-lang=zh]').click();
   await fits();
   assert.match(await msg(),/300 克茯砖茶/);
   assert.match(await p.locator('#brewing').innerText(),/250 毫升/);
   await p.locator('summary').last().click();
   await shot('zh');
   await p.goto(origin+'/fu-tea?lang=zh');
   assert.match(await p.locator('h1').innerText(),/茯茶/);
   await p.evaluate(keys=>{
    localStorage.setItem('saqina-bag-live',JSON.stringify(Object.fromEntries(keys.map(id=>[id,1]))));
    localStorage.setItem('saqina-saved-live',JSON.stringify(keys));
   },hidden);
   await p.goto(origin+'/#category/wellness');
   await p.locator('.wellness-card').waitFor();
   await fits();
   assert.match(await p.locator('h1').innerText(),/养生/);
   await p.locator('#language').click();
   await shot('category');
   await p.locator('.wellness-card').click();
   await p.waitForURL('**/fu-tea');
   await p.locator('h1').waitFor();
   await p.goto(origin+'/#beauty');
   await p.locator('.sku').first().waitFor();
   assert.equal(await p.locator('.sku').count(),62);
   for(const id of hidden)assert.equal(await p.locator('[data-id="'+id+'"]').count(),0);
   for(const id of ['youxi-8-24','youxi-7-55'])assert.ok(await p.locator('[data-id="'+id+'"]').count());
   assert.equal(await p.locator('#count').innerText(),'0');
   await p.locator('.categories a[href="#category/wellness"]').click();
   await p.locator('#collection h1').getByText('Wellness',{exact:true}).waitFor();
   await p.locator('.collection-filters a[href="#beauty"]').click();
   await p.locator('.sku').first().waitFor();
   await p.goto(origin+'/#wishlist');
   await p.getByText('Your wish list is empty.',{exact:true}).waitFor();
   await p.goto(origin+'/#bag');
   await p.locator('main').getByText('Your bag is empty.',{exact:true}).waitFor();
   for(const id of hidden){
    await p.goto(origin+'/#product/'+id);
    await p.getByText('Product unavailable',{exact:true}).waitFor();
   }
   for(const term of ['茯茶','Fu Tea']){
    const search=p.locator('#product-search input');
    await search.fill(term);await search.press('Enter');
    await p.locator('.tea-result').waitFor();
    assert.equal(await p.locator('.tea-result').getAttribute('href'),'/fu-tea');
   }
   await p.goto(origin+'/#search/Lyophilized');
   await p.locator('main h1').waitFor();
   await p.waitForFunction(()=>document.querySelector('main').innerText.includes('Lyophilized'));
   assert.equal(await p.locator('[data-id="youxi-5-26"]').count(),0);
   assert.deepEqual(errors,[]);
   console.log(width,'PASS');
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
