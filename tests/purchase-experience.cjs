// Real storefront bundle, loopback fixture, fake stock changes and a transport-only checkout.
// This test never creates a payment, submits a booking or writes an order.
const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
require('node:fs').mkdirSync('../ux',{recursive:true});
// Run with scripts/preview-facials.mjs on its default port or a loopback test origin.
const origin=process.env.SAQINA_TEST_ORIGIN||'http://127.0.0.1:4655';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const item='sqn-cell-repair',held='sqn-lumiere';
async function run(width,zh=false){
 const mobile=width<900;
 const b=mobile?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):await chromium.launch({channel:'chrome'});
 try{
  const ctx=await b.newContext({viewport:{width,height:mobile?844:960},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',reducedMotion:'reduce'});
  ctx.setDefaultTimeout(6500);
  let signed=false,price=3200,stock=2,attempts=0,offline=false,mode='both',noCatalog=false;
  const sent=[],errors=[];
  let slowCheckout=false,paid=false;
  const orderId='00000000-0000-4000-8000-000000000001';
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url()),a=u.searchParams.get('action');
   if(u.origin!==origin)return route.abort();
   if(u.pathname==='/api/member')return route.fulfill({json:{member:signed?{id:'00000000-0000-4000-8000-000000000007',name:'Test Shopper',wallet:{joined:false}}:null}});
   if(a==='catalog'){
    if(noCatalog)return route.fulfill({status:503,json:{error:'Unavailable'}});
    const data=await (await route.fetch()).json();
    for(const product of data.products){
     if(product.catalog_key===held)product.available=0;
     if(product.catalog_key===item)Object.assign(product,{available:stock,price});
    }
    data.settings.pickup_enabled=mode!=='delivery';
    data.settings.delivery_enabled=mode!=='pickup';
    return route.fulfill({json:data});
   }
   if(a==='customer-orders'&&slowCheckout){
    const order={id:orderId,method:'Pickup',items:[{id:item,qty:1,name:'Oil'}],total:3500,
      payment:paid?'Paid':'Pending',can_resume:!paid,stage:paid?'Pre-order confirmed':'Awaiting payment'};
    return route.fulfill({json:{orders:[order]}});
   }
   if(a==='checkout'){
    const payload=route.request().postDataJSON();attempts++;sent.push(payload);
    if(slowCheckout){
     await new Promise(resolve=>setTimeout(resolve,220));
     return route.fulfill({json:{orderId,redirect:origin+'/?checkout=success#orders'}});
    }
    if(offline)return route.abort('failed');
    price=3500;
    return route.fulfill({status:400,json:{error:'Pricing changed. Refresh and review the total.'}});
   }
   if(route.request().method()!=='GET')return route.abort();
   return route.continue();
  });
  const p=await ctx.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  const capture=async label=>{
    await p.waitForTimeout(150);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflow');
    await p.screenshot({path:'../ux/'+width+(zh?'-zh':'')+'-'+label+'.png',fullPage:!['home','popup'].includes(label),animations:'disabled'});
  };
  await p.goto(origin+'/?demo=shopper'+(zh?'&lang=zh':'')+'#beauty');
  await p.locator('.sku').first().waitFor();
  await capture('home');
  await p.locator('.service-strip a.shop-action').click();
  await p.locator('.sku [data-id="'+held+'"][data-act=add]').last().click();
  if(mobile)assert(await p.locator('#mini-bag').isHidden());
  else await p.locator('#mini-bag [data-close]').click();
  await p.locator('.sku [data-id="'+item+'"][data-act=add]').last().click();
  if(mobile){
   await p.locator('#bag-shortcut b').filter({hasText:'2'}).waitFor();
   assert.equal(await p.locator('#bag-feedback').innerText(),'S$32.00');
   await p.locator('#bag-toggle').click();
  }
  await capture('popup');
  assert.equal(await p.locator('#mini-bag .held-price').count(),1);
  assert.equal(await p.locator('#mini-bag .line-end strong').count(),1);
  await p.locator('#mini-bag .view-bag').click();
  await p.locator('#peekaa-checkout-gate').waitFor();
  assert.equal(await p.locator('main [data-act=peekaa-shop-login]').count(),1);
  assert.equal(await p.locator('main [name=recipient]').count(),0);
  assert.equal(await p.locator('.kept [data-product-id="'+held+'"]').count(),1);
  assert.equal(await p.locator('#amount').textContent(),'S$37.00');
  await p.locator('#checkout [value=Pickup]').check();assert.equal(await p.locator('#amount').textContent(),'S$32.00');
  await capture('guest');
  assert(await p.locator('#language').evaluate(e=>{
    const box=e.getBoundingClientRect(),head=document.querySelector('.header-main').getBoundingClientRect();
    return box.top>=head.top&&box.bottom<=head.bottom;
  }));
  await p.locator('#language').click();await p.locator('#language').click();
  signed=true;
  await p.reload();await p.locator('#checkout [value=Pickup]:checked').waitFor();
  await p.locator('#checkout [value=Delivery]').check();
  const pay=p.locator('#checkout button[type=submit]');
  await pay.click();await p.locator('[name=recipient][aria-invalid=true]').waitFor();
  await p.fill('[name=recipient]','Test Shopper');
  await p.fill('[name=phone]','1');
  await pay.click();await p.locator('[name=phone][aria-invalid=true]').waitFor();
  await p.fill('[name=phone]','87000007');
  await p.fill('[name=addressPostal]','000000');
  await p.fill('[name=addressStreet]','Demo address');
  await p.fill('[name=addressUnit]','Test unit');
  assert.equal(attempts,0);
  await p.locator('.purchase-item [data-act=add]').first().click();
  await p.locator('#checkout [data-act=add]:disabled').waitFor();
  assert.equal(await p.locator('#amount').textContent(),'S$69.00');
  await p.locator('#checkout [value=Pickup]').check();await p.locator('#checkout [value=Delivery]').check();
  assert.equal(await p.inputValue('[name=addressUnit]'),'Test unit');
  await capture('delivery');
  await pay.click();await p.locator('#checkout-feedback:not([hidden])').waitFor();
  assert.equal(await p.locator('#amount').textContent(),'S$75.00');
  assert.equal(await p.inputValue('[name=addressStreet]'),'Demo address');
  assert.equal(sent.length,1);assert.deepEqual(sent[0].items,[{id:item,qty:2}]);assert.equal(sent[0].total,6900);
  await p.locator('#checkout [value=Pickup]').check();await capture('pickup');
  offline=true;
  for(let i=0;i<2;i++){
    await pay.click();await p.locator('#checkout-feedback:not([hidden])').waitFor();
    await p.locator('#checkout:not([inert])').waitFor();
  }
  assert.equal(sent.length,3);assert.equal(sent[1].total,7000);assert.equal(sent[1].attempt,sent[2].attempt);
  assert(!Object.hasOwn(sent[1],'recipient'));assert(!Object.hasOwn(sent[1],'destination'));
  for(const m of ['pickup','delivery']){
   mode=m;await p.reload();await p.locator('#checkout input[name=method]:checked').waitFor();
   assert.equal(await p.locator('#checkout input[name=method]').count(),1);
   assert.equal((await p.locator('#checkout input[name=method]:checked').inputValue()).toLowerCase(),m);
   assert.equal(await p.locator('[name=recipient]').isVisible(),m==='delivery');
  }
  noCatalog=true;await p.reload();await p.locator('[data-act=reload-bag]').waitFor();
  noCatalog=false;await p.locator('[data-act=reload-bag]').click();await p.locator('#checkout').waitFor();
  stock=1;await p.reload();await p.locator('.kept [data-act=use-stock]').click();
  assert.equal(await p.locator('#checkout output').innerText(),'1');
  assert.equal(await p.locator('#amount').textContent(),'S$40.00');
  await p.locator('#checkout [data-act=remove]').click();await p.locator('#checkout').waitFor({state:'detached'});
  assert.equal(await p.locator('.kept [data-product-id]').count(),1);
  assert.equal(await p.locator('[data-act="peekaa-shop-login"]:visible').count(),0);
  // Two taps while the provider opens. Simulate returning before its signed event.
  slowCheckout=true;mode='pickup';
  await p.goto(origin+'/?demo=shopper#beauty');
  await p.locator('.sku [data-id="'+item+'"][data-act=add]').last().click();
  await p.locator(mobile?'#bag-shortcut a':'#mini-bag .view-bag').click();
  await pay.evaluate(el=>{el.click();el.click()});
  await p.locator('#payment-result.waiting').waitFor();
  assert.equal(attempts,4);
  assert.equal(await p.locator('[data-act=resume-checkout]').count(),0);
  await p.reload();await p.locator('#payment-result.waiting').waitFor();
  assert.equal(await p.locator('[data-act=resume-checkout]').count(),0);
  paid=true;await p.locator('[data-act=refresh-tracking]').click();
  await p.locator('#payment-result.received').waitFor();
  assert.equal(await p.locator('#count').textContent(),'1');
  await p.goto(origin+'/?demo=shopper#bag');
  await p.locator('.kept [data-product-id="'+held+'"]').waitFor();
  assert.equal(await p.locator('#checkout').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,zh?'Chinese':'English','mixed stock, sign-in gate, price changes, both methods, field validation, network retry, stock changes, disabled methods, catalogue recovery, double tap and delayed confirmation');
 }finally{await b.close()}
}
(async()=>{for(const width of [390,320,820,1366])await run(width,width===320||width===820)})().catch(e=>{console.error(e);process.exitCode=1});
