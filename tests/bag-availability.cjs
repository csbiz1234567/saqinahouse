const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 for(const width of [390,1366]){
  const browser=await (width===390?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({channel:'chrome'}));
  try{
   const page=await browser.newPage({viewport:{width,height:850},hasTouch:width===390,isMobile:width===390});
   page.setDefaultTimeout(3500);
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const url=new URL('/#beauty',process.env.SAQINA_TEST_ORIGIN||'http://127.0.0.1:4642');
   assert(['localhost','127.0.0.1'].includes(url.hostname));
   await page.addInitScript(()=>{
    const original=window.fetch.bind(window);
    window.fetch=async (path,init)=>{
     const response=await original(path,init);
     if(path!=='/api/shop?action=catalog')return response;
     const catalog=await response.json();
     catalog.products.forEach((p,i)=>{p.available=i===0?2:0;p.price=5500});
     return Response.json(catalog);
    };
   });
   await page.goto(url.href,{waitUntil:'domcontentloaded'});
   const card=page.locator('.sku').filter({hasText:'Save to bag'}).nth(8), mini=page.locator('#mini-bag');
   await card.locator('.packshot').click();
   if(width===390){
    await page.locator('#bag-shortcut').waitFor();
    assert(await mini.isHidden());
    await page.locator('#bag-toggle').click();
   }
   await mini.waitFor();
   assert.equal(await page.locator('#count').innerText(),'1');
   const rect=await mini.boundingBox();
   assert.match(await mini.innerText(),/Pre-orders closed/);
   assert.match(await mini.innerText(),/S\$55.00/);
   assert(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width+1);
   await mini.locator('[data-close]').click();
   await (width===390?card.locator('.product-stepper [data-act=add]'):card.getByText('Save to bag')).click();
   await page.locator(width===390?'#bag-shortcut a':'#mini-bag .view-bag').click();
   await page.locator('h1').filter({hasText:'Your bag'}).waitFor();
   assert.equal(await page.locator('#checkout').count(),0);
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#count').filter({hasText:'2'}).waitFor();
   await page.locator('#bag-toggle').click();
   await mini.locator('[data-act=minus]').click();
   await page.locator('#count').filter({hasText:'1'}).waitFor();
   await mini.locator('[data-act=remove]').click();
   await page.locator('#count').waitFor({state:'hidden'});
   await page.goto(url.href);
   await page.getByText('Add to bag',{exact:true}).first().click();
   if(width===390)assert(await mini.isHidden());
   else await mini.locator('[data-close]').click();
   await card.locator('h3 a').click();
   await page.locator('.product-detail').getByText('Save to bag').click();
   await page.locator(width===390?'#bag-shortcut a':'#mini-bag .view-bag').click();
   await page.locator('#main').getByText('Remove',{exact:true}).last().waitFor();
   await page.locator('#checkout').waitFor();
   assert.equal(await page.locator('#checkout [data-product-id]').count(),1);
   assert.equal(await page.locator('.kept [data-product-id]').count(),1);
   const total=await page.locator('#amount').textContent();
   await page.locator('.kept').getByText('Remove').click();
   assert.equal(await page.locator('.kept').count(),0);
   assert.equal(await page.locator('#amount').textContent(),total);
   assert.deepEqual(errors,[]);
   console.log(width,'saved items and mixed bag passed');
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e.message);process.exitCode=1});
