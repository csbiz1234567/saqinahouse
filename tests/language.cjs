const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
const origin=process.env.SAQINA_PREVIEW_ORIGIN||'http://127.0.0.1:4688';
(async()=>{
 for(const width of [390,1366,320]){
  const b=await(width===1366?chromium.launch({channel:'chrome'}):webkit.launch({executablePath:process.env.WEBKIT_PATH}));
  try{
   const p=await b.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500});
   p.setDefaultTimeout(5500);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto(origin+'/#beauty');
   await p.locator('.sku').first().waitFor();
   const toggle=p.locator('#language');
   const prices=()=>p.locator('.sku .price').allTextContents();
   const before=await prices();
   await toggle.click();
   assert.equal(await p.locator('html').getAttribute('lang'),'zh-Hans');
   assert.deepEqual(await prices(),before);
   const names=await p.locator('.sku h3').allTextContents();
   assert.equal(names.length,62);
   assert.ok(names.every(n=>/\p{Script=Han}/u.test(n)));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.match(await p.locator('.service-strip [href*="peekaa.asia"]').first().getAttribute('href'),/lang=zh/);
   const search=p.locator('#product-search input');
   await search.fill('细胞修护');await search.press('Enter');
   await p.getByText('搜索结果',{exact:true}).waitFor();
   assert.equal(await p.locator('.sku').count(),1);
   await p.locator('.sku .packshot').click();
   await p.waitForFunction(()=>document.querySelector('#count').textContent==='1');
   await p.goto(origin+'/#bag');await p.getByText('我的购物袋',{exact:true}).waitFor();
   await toggle.click();await p.getByText('Your bag',{exact:true}).waitFor();
   assert.match(await p.locator('main').innerText(),/Cell Repair Oil/);
   await toggle.click();await p.reload();await p.getByText('我的购物袋',{exact:true}).waitFor();
   assert.match(await p.locator('main').innerText(),/细胞修护精华油/);
   await p.goto(origin+'/#facials');await p.locator('#finder').waitFor();
   await p.locator('#finder a[href="#facials/dry"]').click();
   await p.waitForFunction(()=>document.querySelector('#result').textContent.includes('干燥'));
   const chat=await p.locator('a.ask:visible').first().getAttribute('href');
   assert.match(new URL(chat).searchParams.get('text'),/你好/);
   await toggle.click();
   assert.match(await p.locator('#result').innerText(),/Dryness/);
   assert.deepEqual(errors,[]);
   console.log(width,'PASS');
  }finally{await b.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
