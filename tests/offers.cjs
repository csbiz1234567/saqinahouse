const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
const base=process.env.SAQINA_PREVIEW_ORIGIN||'http://127.0.0.1:4688';
(async()=>{
 for(const width of [390,1366,320]){
  const browser=await(width===1366?chromium.launch({channel:'chrome'}):webkit.launch({executablePath:process.env.WEBKIT_PATH}));
  try{
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
   page.setDefaultTimeout(8000);
   const errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   for(const lang of ['en','zh']){
    await page.goto(base+'/?lang='+lang+'#beauty');
    await page.locator('.sku').first().waitFor();
    await page.locator('a[href="#promotions"]').first().click();
    await page.locator('.offers h1').waitFor();
    const text=await page.locator('.offers').innerText();
    for(const price of [500,498,99,598,398,200,98,150,480])assert.ok(text.includes('S$'+price),price);
    for(const term of lang==='zh'?['免费','折后','终身会员','八折','首次体验']:['FREE','after discounts','Lifetime membership','20% off','first trial'])assert.ok(text.includes(term),term);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    for(const [hash,target] of [['facials/offer','#derma'],['facials/sensitive','#raspberry'],['facials/packages','#packages'],['facials/dry','#pn'],['facials/radiance','#perfect'],['beauty','.sku']]){
     await page.locator('.offers a[href="#'+hash+'"]').click();
     await page.locator(target).first().waitFor();
     await page.locator('a[href="#promotions"]').first().click();
     await page.locator('.offers').waitFor();
    }
    const login='https://www.peekaa.asia/login/saqinahouse*';
    const context=page.context();
    await context.route(login,r=>r.fulfill({contentType:'text/html',body:'Member sign in'}));
    const destination=context.waitForEvent('request',r=>r.url().startsWith(login.slice(0,-1)),{timeout:8000});
    await page.locator('.offers a[href="#account"]').click();
    const url=new URL((await destination).url());
    assert.ok(url.searchParams.has('saqina_handoff'));
    assert.equal(url.searchParams.get('lang'),lang==='zh'?'zh':null);
    for(const other of context.pages())if(other!==page)await other.close();
    await context.unroute(login);
    console.log(width,lang,'offer details and 7 destinations passed');
   }
   assert.deepEqual(errors,[]);
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
