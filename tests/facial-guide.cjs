const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const host='http://127.0.0.1:'+(process.env.SAQINA_PREVIEW_PORT || 4655);
const owner='https://wa.me/6582187571';
const matches=[
 ['tone','7-12','Idebenone Base Serum'],
 ['dry','7-10','Low-Molecular HA Base Serum','4-19'],
 ['sensitive','7-42','Blue Copper Peptide Base Serum'],
 ['lines','7-42','Fullerene Base Serum','4-3'],
 ['oil','7-11','Lactobionic Acid Base Serum']
];
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const width of [320,390,768,1440]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width<800,hasTouch:width<800});
   page.setDefaultTimeout(5000);
   const errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   const find=selector=>page.locator(selector);
   const chat=find('.owner-chat');
   // Intercept the click in a fresh context, never contact WhatsApp.
   await page.context().route('https://wa.me/**',r=>r.fulfill({status:200,body:'Local chat stub'}));
   await page.goto(host+'/#shop');
   await find('.facial-banner').waitFor({state:'attached'});
   assert.equal(await chat.getAttribute('href'),owner);
   assert.equal(await chat.evaluate(a=>getComputedStyle(a).position),'fixed');
   const [tab]=await Promise.all([page.waitForEvent('popup'),chat.click()]);
   await tab.waitForURL(owner);
   await tab.close();
   await find('.service-strip a[href="#facials"]').click();
   await find('.hero a[href="#facials/skin-guide"]').click();
   await page.waitForURL(host+'/#facials/skin-guide');
   await chat.waitFor();
   const capture=async(id,name)=>{
    await page.waitForFunction(id=>Math.abs(document.getElementById(id).getBoundingClientRect().top)<12,id);
    await page.evaluate(async()=>{
     await document.fonts.ready;
     await Promise.all([...document.querySelectorAll('#comparisons button img')].map(i=>i.decode()));
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    await page.screenshot({path:'/tmp/'+name+'-'+width+'.png',animations:'disabled'});
   };
   await capture('skin-guide','guide');
   for(const [key,set,serum,id] of matches){
    await find('[data-concern="'+key+'"]').click();
    const row=find('[data-routine="'+key+'"]:visible');
    assert.equal(await find('[data-routine]:visible').count(),1);
    assert((await row.innerText()).includes(serum));
    const url=new URL(await row.locator('a[href^="https://wa.me/"]').getAttribute('href'));
    assert.equal(url.origin+url.pathname,owner);
    assert(url.searchParams.get('text').includes(serum));
    assert.deepEqual(await row.locator('a[href^="#product/"]').evaluateAll(as=>as.map(a=>a.hash)),
      [set,id].filter(Boolean).map(s=>'#product/youxi-'+s));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
   await find('[data-concern="dry"]').click();
   await find('[data-routine="dry"] [data-id="youxi-4-19"]').click();
   if(width<800){
    await find('#bag-shortcut').waitFor();
    assert(await find('#mini-bag').isHidden());
    await find('#bag-toggle').click();
   }
   await find('#mini-bag .bag-line').waitFor();
   assert(await chat.isHidden());
   await find('[data-close]').click();
   await chat.waitFor();
   await find('[data-routine="dry"] a[href="#facials/dry"]').click();
   await find('#pn:visible').waitFor();
   await find('#matching-guide').click();
   await page.waitForURL(host+'/#facials/skin-guide/dry');
   await find('[data-routine="dry"]:visible').waitFor();
   await find('.hero a[href="#facials/comparisons"]').click();
   await page.waitForURL(host+'/#facials/comparisons');
   await capture('comparisons','gallery');
   for(const [index,file] of ['cheeks','temple','complexion','profile'].entries()){
    await find('[data-slide="'+index+'"]').click();
    await find('.photo-summary button').click();
    const dialog=find('#comparisons dialog[open]');
    await dialog.waitFor();
    const photo=dialog.locator('img');
    await photo.evaluate(img=>img.decode());
    assert.equal(await photo.getAttribute('src'),'/facial-'+file+'.jpg');
    assert(await chat.isHidden());
    await dialog.locator('[data-zoom]').click();
    assert(await dialog.locator('.photo-scroll').evaluate(el=>el.scrollWidth>el.clientWidth));
    if(index%2)await page.keyboard.press('Escape');
    else await dialog.locator('[data-dismiss]').click();
    await dialog.waitFor({state:'hidden'});
    await chat.waitFor();
   }
   await find('.facial-nav a[href="#shop"]').first().click();
   await find('.facial-banner').waitFor({state:'attached'});
   assert.equal(await find('#count').innerText(),'1');
   await page.route('**/api/shop?action=catalog',async route=>{
    const response=await route.fetch(),json=await response.json();
    for(const p of json.products){p.available=0;if(p.id==='youxi-4-19')p.visible=false}
    await route.fulfill({response,json});
   });
   await page.goto(host+'/facials.html#skin-guide');
   await find('[data-concern="dry"]').click();
   assert.equal(await find('[data-routine="dry"] button').innerText(),'Save to bag');
   assert.equal(await find('[data-routine="dry"] a[href="#product/youxi-4-19"]').count(),0);
   assert.deepEqual(errors,[]);
   console.log(width,'passed all pairings, gallery, WhatsApp, bag, hidden and unavailable products');
   await page.context().close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
