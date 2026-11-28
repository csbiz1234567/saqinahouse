// Run against the local fixture with Playwright installed or available via NODE_PATH.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const [device,width,height] of [['phone',390,844],['tablet',820,1180]]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:true});
   const page=await context.newPage();
   const phone=execFileSync('psql',['-XAt','-h127.0.0.1','-p55483','-Upostgres','-d','saqina_identity_local','-c',"select '870000'||lpad(n::text,2,'0') from generate_series(0,99) n where not exists(select from auth.users where phone='65870000'||lpad(n::text,2,'0')) order by n limit 1"]).toString().trim();
   const auth=page.frameLocator('#popup-fields iframe');
   page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)});
   page.on('pageerror',e=>console.log('Client error',e.message));
   const destination='Preview parcel desk, Test Lane 01-02, 000000';
   const read=()=>page.evaluate(async()=>{const r=await fetch('/api/peekaa?action=draft-read',{method:'POST',body:'{}'});return (await r.json()).contents});
   async function checkCart(path){
    await page.getByRole('heading',{name:'Your bag'}).waitFor();
    assert.equal(await page.getByLabel('Delivery address and postal code').inputValue(),destination);
    assert.equal(await page.locator('[name="path"]:checked').inputValue(),path);
    assert.deepEqual(await read(),{bag:{powder:2,palette:1},destination,method:'Delivery',path});
    assert.match(await page.locator('#total').innerText(),/85.00/);
   }
   async function openHandoff(){await page.getByRole('button',{name:'Join or sign in with Peekaa'}).click();await auth.locator('#customerPasswordSignIn').waitFor()}
   await page.goto('http://127.0.0.1:4328');
   await page.getByRole('link',{name:'Log In/Sign Up'}).click();
   await page.getByRole('dialog').waitFor();
   const home=page.url();await page.keyboard.press('Escape');assert.equal(page.url(),home);
   for(const index of [0,1]){
    await page.getByRole('button',{name:'Add to bag'}).nth(index).click();
    await page.getByRole('button',{name:'Close bag'}).click();
   }
   await page.locator('#bag-toggle').click();await page.locator('.view-bag').click();
   await page.getByRole('button',{name:'+',exact:true}).first().click();
   await page.getByLabel('Delivery address and postal code').fill(destination);
   await page.reload();
   await page.getByRole('heading',{name:'Your bag'}).waitFor();
   assert.equal(await page.getByLabel('Delivery address and postal code').inputValue(),destination);
   const bagUrl=page.url();
   await page.getByRole('button',{name:'Join or sign in with Peekaa'}).scrollIntoViewIfNeeded();
   const scroll=await page.evaluate(()=>window.scrollY);
   await openHandoff();assert.equal(page.url(),bagUrl);
   await page.screenshot({path:'previews/'+device+'-login-popup.png'});
   await page.getByRole('button',{name:'Close popup'}).click();
   assert.equal(await page.evaluate(()=>window.scrollY),scroll);
   assert.equal(page.url(),bagUrl);await checkCart('guest');
   await page.getByLabel('Receive your order').selectOption('Pickup');
   await page.waitForFunction(()=>document.querySelector('#draft-status')?.textContent==='Checkout saved');
   await page.reload();await page.getByRole('heading',{name:'Your bag'}).waitFor();
   assert.equal(await page.getByLabel('Receive your order').inputValue(),'Pickup');
   await page.getByLabel('Receive your order').selectOption('Delivery');
   await openHandoff();await page.reload();await openHandoff();
   await auth.locator('#customerCreateAccount').click();
   await auth.locator('#customerPhone').fill(phone);
   await auth.locator('#customerSignupPassword').fill('483792');
   await auth.locator('#customerSignupPasswordConfirm').fill('483792');
   await auth.locator('#customerSignupFullName').fill('Preview Shopper');
   await auth.locator('#customerSignupDobYear').selectOption({label:'1995'});
   await auth.locator('#customerSignupDobMonth').selectOption({label:'Jan'});
   await auth.locator('#customerSignupDobDay').selectOption({label:'2'});
   await auth.locator('#customerSignupGender').selectOption('female');
   await auth.locator('#customerSignupConsent').check();
   await page.screenshot({path:'previews/'+device+'-peekaa-signup.png'});
   await auth.locator('#customerOtpSend').click();
   await auth.locator('#customerOtp').fill('000001');
   await auth.locator('#customerOtpVerify').click();
   await auth.locator('#customerOtpError .err').waitFor();
   assert.deepEqual((await read()).bag,{powder:2,palette:1});
   await auth.locator('#customerOtp').fill('719483');
   await auth.locator('#customerOtpVerify').click();
   await page.getByRole('dialog').waitFor({state:'hidden',timeout:18000}).catch(async e=>{console.log((await auth.locator('body').innerText()).slice(-1100));throw e});await checkCart('member');
   await page.getByRole('link',{name:'My account'}).click();await page.getByRole('button',{name:'Sign out'}).click();
   await page.getByRole('link',{name:'Return to bag'}).click();await openHandoff();
   await auth.locator('#customerPasswordPhone').fill(phone);
   await auth.locator('#customerPassword').fill('483792');
   await auth.locator('#customerPasswordSignIn').click();
   await page.getByRole('dialog').waitFor({state:'hidden',timeout:18000}).catch(async e=>{console.log((await auth.locator('body').innerText()).slice(-1100));throw e});await checkCart('member');
   await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()});
   await page.reload();await checkCart('member');
   await page.screenshot({path:'previews/'+device+'-saved-cart.png',fullPage:true});
   await page.getByRole('button',{name:'Place sample pre-order'}).click();
   await page.getByText('Peekaa wallet after transaction · 80 points').waitFor();
   assert.deepEqual((await read()).bag,{});
   const session=()=>page.evaluate(async()=>(await (await fetch('/api/peekaa?action=session',{method:'POST',body:'{}'})).json()).id);
   const newId=await session();assert.ok(newId);
   // A fresh session and a fresh cart must recover the original, already-funded wallet.
   await page.getByRole('link',{name:'My account'}).click();
   await page.getByText('Peekaa wallet · 80 points').waitFor();
   await page.getByRole('button',{name:'Sign out'}).click();
   await page.getByRole('link',{name:'Beauty Products',exact:true}).click();
   await page.getByRole('button',{name:'Add to bag'}).first().click();
   await page.locator('.view-bag').click();
   await page.getByLabel('Delivery address and postal code').fill(destination);
   await openHandoff();
   await auth.locator('#customerPasswordPhone').fill(phone);
   await auth.locator('#customerPassword').fill('483792');
   await auth.locator('#customerPasswordSignIn').click();
   await page.getByRole('dialog').waitFor({state:'hidden'});
   assert.equal(await session(),newId);
   assert.deepEqual((await read()).bag,{powder:1});
   assert.equal(await page.getByLabel('Delivery address and postal code').inputValue(),destination);
   await page.getByRole('link',{name:'My account'}).click();
   await page.getByText('Peekaa wallet · 80 points').waitFor();
   await page.screenshot({path:'previews/'+device+'-peekaa-wallet.png',fullPage:true});
   console.log(device+' verified returning account ID and existing 80-point wallet');
   console.log(device+' verified signup, returning sign-in, cancel, pickup, server-only restore and paid test order');await context.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
