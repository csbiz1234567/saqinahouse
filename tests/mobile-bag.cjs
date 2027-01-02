// Run with SAQINA_DISPLAY_ONLY=1 node scripts/preview-facials.mjs and playwright-core.
// A fresh touch context per size, with no requests outside the loopback preview.
const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
const origin=process.env.SAQINA_TEST_ORIGIN||'http://127.0.0.1:4655';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const shots=process.env.SAQINA_SHOTS;

async function check(browser,width,height,zh=false){
 const page=await browser.newPage({
  viewport:{width,height},isMobile:true,hasTouch:true,
  reducedMotion:zh?'reduce':'no-preference',colorScheme:zh?'dark':'light',serviceWorkers:'block'
 });
 page.setDefaultTimeout(5500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const at=selector=>page.locator(selector);
 const card=at('.sku').nth(2);
 const step=card.locator('.product-stepper');
 const add=card.locator(':scope > button[data-act=add]:not(.packshot)');
 const bar=at('#bag-shortcut'),mini=at('#mini-bag');
 const checkSize=async el=>{
  const r=await el.boundingBox();
  assert(r&&r.width>=44&&r.height>=44,'small tap target '+el+' '+JSON.stringify(r));
 };
 const capture=async name=>{
  const viewport=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert(viewport[1]<=width+1&&viewport[0]===width,name+' overflow '+viewport);
  if(shots)await page.screenshot({path:shots+'/'+browser.browserType().name()+'-'+width+'x'+height+'-'+name+'.png',animations:'disabled'});
 };
 const expectCount=async count=>{
  await page.waitForFunction(n=>document.querySelector('#count').textContent===String(n),count);
  assert.equal(await bar.locator('b').textContent(),String(count));
  assert(await mini.isHidden(),'bag opened automatically');
  assert.equal(await at('#bag-toggle').getAttribute('aria-expanded'),'false');
 };
 try{
  await page.goto(origin+'/'+(zh?'?lang=zh':'')+'#beauty',{waitUntil:'domcontentloaded'});
  await at('.availability-note').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await add.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await at('.owner-chat').waitFor({state:'hidden'});
  assert(await bar.isHidden());
  await checkSize(add);
  const before=await add.boundingBox();
  await add.tap();
  await expectCount(1);
  const after=await step.boundingBox();
  assert(Math.abs(before.y-after.y)<2,'card jumped after adding');
  const dock=await bar.boundingBox();
  assert(dock.height<=60&&Math.abs(dock.y+dock.height-height)<2,JSON.stringify(dock));
  const link=await bar.locator('a').boundingBox();
  assert(link.x+link.width<=(await at('.owner-chat').boundingBox()).x);
  assert.match(await bar.innerText(),zh?/查看购物袋/:/View bag/);
  for(const el of [at('#bag-toggle'),bar.locator('a'),at('.owner-chat'),step.locator('[data-act=minus]'),step.locator('[data-act=add]')])await checkSize(el);
  await capture('added');
  await step.locator('[data-act=add]').tap();
  await expectCount(2);
  await step.locator('[data-act=minus]').tap();
  await expectCount(1);
  await step.locator('[data-act=minus]').tap();
  await expectCount(0);
  assert(await add.isVisible()&&await bar.isHidden());
  // A first tap near the bottom must not strand the newly shown controls under the shortcut.
  await add.evaluate(el=>scrollBy(0,el.getBoundingClientRect().bottom-innerHeight+3));
  const edge=await add.boundingBox();
  await page.touchscreen.tap(edge.x+edge.width/2,edge.y+edge.height/2);
  await expectCount(1);
  const row=await step.boundingBox();
  assert(row.y+row.height<=dock.y,'quantity controls covered by shortcut');
  await at('.sku').nth(3).locator('.packshot').tap();
  await expectCount(2);
  // Adding from the visible sliver of a photo must not pull the whole photo into view.
  const photo=at('.sku').nth(4).locator('.packshot');
  await photo.evaluate(el=>scrollBy(0,el.getBoundingClientRect().top-innerHeight+125));
  const partial=await photo.boundingBox();
  await page.touchscreen.tap(partial.x+partial.width/2,partial.y+30);
  await expectCount(3);
  assert(Math.abs((await photo.boundingBox()).y-partial.y)<2,'photo tap jumped the page');
  assert.equal((await bar.boundingBox()).height,dock.height);
  const savedY=await page.evaluate(()=>scrollY);
  // Tap at screen coordinates to catch overlap and avoid automation scrolling a sticky link.
  const hit=await bar.locator('a').boundingBox();
  await page.touchscreen.tap(hit.x+hit.width/2,hit.y+hit.height/2);
  await at('.kept').waitFor();
  assert(await bar.isHidden()&&await at('.owner-chat').isHidden());
  assert.equal(await at('main .purchase-item').count(),3);
  const send=at('.kept .customer-help a').first();
  const draft=async()=>new URL(await send.getAttribute('href')).searchParams.get('text');
  assert.equal((await draft()).split('\n').length,4);
  assert((await send.boundingBox()).y<(await at('.purchase-item').first().boundingBox()).y);
  await capture('review');
  await at('.purchase-title a').tap();
  await step.waitFor();
  await page.waitForFunction(y=>Math.abs(scrollY-y)<3,savedY);
  await at('#bag-toggle').tap();
  await mini.waitFor();
  const bounds=await mini.boundingBox();
  assert(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=height+1,JSON.stringify(bounds));
  assert(await bar.isHidden());
  const close=mini.locator('[data-close]'),review=mini.locator('.view-bag');
  await capture('explicit');
  const line=mini.locator('.bag-line').last();
  await line.locator('[data-act=add]').tap();
  assert.equal(await line.locator('output').innerText(),'2');
  for(const el of [close,review,line.locator('.remove'),line.locator('[data-act=minus]')]){
   await checkSize(el);
   assert(await el.evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'obscured '+el);
  }
  await line.locator('.remove').tap();
  await close.tap();
  await expectCount(2);
  await page.reload();
  await bar.waitFor();
  await expectCount(2);
  await bar.locator('a').tap();
  await at('.kept').waitFor();
  await at('main .purchase-item [data-act=add]').first().tap();
  assert.match(await draft(),/2 × /);
  for(let i=0;i<2;i++)await at('main .purchase-item [data-act=remove]').first().tap();
  await at('.sh-empty').waitFor();
  await expectCount(0);
  assert.deepEqual(errors,[]);
  console.log('PASS',browser.browserType().name(),width,height,zh?'zh':'en',dock.height+'px', 'quick add, edit, return, manual bag, persistence, enquiry, empty');
 }finally{await page.close()}
}
(async()=>{
 for(const engine of [webkit,chromium]){
  const browser=await engine.launch(engine===webkit?{executablePath:process.env.WEBKIT_PATH}:{channel:'chrome'});
  try{
   for(const size of [[375,667],[320,568,true],[390,844],[412,915,true],[844,390],[820,1180,true]])await check(browser,...size);
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
