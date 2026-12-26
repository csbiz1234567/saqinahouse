// Run against scripts/preview-facials.mjs with playwright-core.
const {chromium,webkit}=require('playwright-core');
const assert=require('node:assert/strict');
const url=process.env.SAQINA_PREVIEW_ORIGIN||'http://127.0.0.1:4655';
(async()=>{
 for(const width of [390,1366,320]){
  const browser=await (width===320?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({channel:'chrome'}));
  try{
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,reducedMotion:'no-preference'});
   page.setDefaultTimeout(4000);
   await page.goto(url+'/#beauty');
   await page.locator('#collection h1').waitFor();
   await page.evaluate(()=>document.fonts.ready);
   async function check(selector,title,animate=true){
    await page.evaluate(()=>{
     window.positions=[];
     window.onscroll=()=>positions.push(scrollY);
    });
    await page.locator(selector).click();
    await page.waitForFunction(t=>document.querySelector('#collection h1')?.textContent===t,title);
    await page.waitForFunction(()=>Math.abs(document.querySelector('#collection').getBoundingClientRect().top)<2);
    const ys=await page.evaluate(()=>positions.filter(y=>y>2 && y<scrollY-2));
    console.log(width,title,ys.length,'scroll events');
    if(animate)assert(ys.length>2 && ys[0]<ys.at(-1),JSON.stringify(ys));
    else assert(ys.length<=1,JSON.stringify(ys));
   }
   await check('.categories a[href="#category/oils"]','Face oils');
   await page.evaluate(()=>scrollTo(0,0));
   await check('.oil-browse','Face oils');
   await page.evaluate(()=>scrollTo(0,0));
   await check('.categories a[href="#category/cleansers"]','Cleansers');
   async function follow(selector,target,animate=true){
    const control=page.locator(selector);
    await control.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.evaluate(()=>{window.positions=[];window.startY=scrollY});
    await control.click();
    await page.waitForFunction(sel=>{
     const el=document.querySelector(sel);
     return el && el.getClientRects().length && Math.abs(Math.min(el.getBoundingClientRect().top-parseFloat(getComputedStyle(el).scrollMarginTop),document.documentElement.scrollHeight-innerHeight-scrollY))<2;
    },target);
    const [distance,steps]=await page.evaluate(()=>[Math.abs(scrollY-startY),positions.filter(y=>Math.abs(y-startY)>2&&Math.abs(y-scrollY)>2).length]);
    console.log(width,selector,Math.round(distance),steps);
    if(distance>30)assert(animate?steps>1:steps===0,selector);
   }
   await page.evaluate(()=>scrollTo(0,0));
   await follow('.categories a[href="#facials"]','.facials');
   await follow('.hero a[href="#facials/finder"]','#finder');
   await follow('#finder a[href="#facials/dry"]','#result');
   await follow('#matching-guide','#skin-guide');
   await follow('[data-concern="sensitive"]','[data-routine="sensitive"]');
   await follow('[data-routine="sensitive"] a[href="#facials/sensitive"]','#result');
   await follow('#finder a[href="#facials/offer"]','#result');
   await follow('.hero a[href="#facials/comparisons"]','#comparisons');
   await follow('.facial-nav a[href="#facials/packages"]','#packages');
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.evaluate(()=>scrollTo(0,0));
   await follow('.hero a[href="#facials/finder"]','#finder',false);
   await page.evaluate(()=>scrollTo(0,0));
   await check('.categories a[href="#beauty"]','All products',false);
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
