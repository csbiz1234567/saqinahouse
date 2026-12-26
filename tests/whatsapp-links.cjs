const assert=require("node:assert/strict")
const {chromium,webkit}=require('playwright-core')
;(async()=>{const {menuCatalog}=await import('../src/menu-catalog.js')
 const {listedInStore}=await import('../src/storefront-visibility.js')
await Promise.all([390,1366].map(async width=>{
 const b=await(width===390?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({channel:'chrome'}))
 try{for(const lang of ['en','zh']){
 const p=await b.newPage({viewport:{width,height:844}})
 p.on('pageerror',e=>console.log('ERROR',e.message.slice(0,120)))
 await p.goto((process.env.SAQINA_TEST_ORIGIN||'http://127.0.0.1:4328')+'/?lang='+lang+'#beauty',{waitUntil:'domcontentloaded'})
 await p.locator('main .customer-help').first().waitFor({timeout:15000})
 const result=await p.evaluate(async({lang,ids})=>{
 const links=new Set(),messages=new Set(),errors=new Set(),delay=ms=>new Promise(r=>setTimeout(r,ms))
 function scan(){
 for(const a of document.querySelectorAll('a[href]')){
 if(!/wa\.me|whatsapp/i.test(a.href+a.innerText))continue
 const u=new URL(a.href),msg=u.searchParams.get('text')
 if(u.origin!=='https://wa.me'||u.pathname!=='/6582187571'||a.target!=='_blank'||!a.rel.includes('noopener'))errors.add([a.target,a.rel,a.href.slice(0,40),a.innerText].join(' '))
 if(msg&&(/undefined|null|\[object|�/.test(msg)||!msg.startsWith(lang==='zh'?'你好':'Hi Saqina')))errors.add(msg.slice(0,95))
 if(msg)messages.add(msg)
 links.add(a.href)
 }}
 scan()
 const all=new Set([...ids,...Array.from(document.querySelectorAll('a[href^="#product/"]'),a=>decodeURIComponent(a.hash.slice(9)))])
 for(const id of all){
 location.hash='product/'+encodeURIComponent(id)
 for(let i=0;i<60;i++){await delay(25);if(document.querySelector('.product-detail [data-act="add"]')?.dataset.id===id)break}
 const a=document.querySelector('.product-detail .customer-help a')
 if(a&&!new URL(a.href).searchParams.get('text')?.includes(document.querySelector('.product-detail h1').innerText.trim()))errors.add('Mismatch '+id)
 if(!a||document.querySelector('.product-detail [data-act="add"]')?.dataset.id!==id||!a.innerText.includes(lang==='zh'?'咨询详情':'more details')||a.parentNode.scrollWidth>a.parentNode.clientWidth+1||/Pending owner setup|Pickup · Unavailable|pickup & returns|退货 ·/.test(document.querySelector('main').innerText))errors.add(id)
 scan()
 }
 document.querySelector('.product-detail [data-act="add"]')?.click();await delay(200);scan()
 if(!document.querySelector('#mini-bag .customer-help a'))errors.add('mini-bag')
 location.hash='facials';for(let i=0;i<100&&!document.querySelector('main [data-act=facial-add]');i++)await delay(100);scan()
 const btns=[...document.querySelectorAll('main [data-act="facial-add"]')].map(b=>b.dataset.id)
 if(btns.length!==5||document.querySelectorAll('main .customer-help').length!==5)errors.add('facials')
 for(const id of btns){document.querySelector('main [data-act="facial-add"][data-id="'+id+'"]').click();await delay(120);scan()
 if(!document.querySelector('#mini-bag .facial-requests a'))errors.add('booking '+id)}
 location.hash='bag';for(let i=0;i<100&&!document.querySelector('main .facial-requests');i++)await delay(100);scan()
 if(!document.querySelector('main .customer-help a')||!document.querySelector('main .facial-requests a'))errors.add('bag')
 return {products:all.size,treatments:btns.length,unique:links.size,messages:messages.size,errors:[...errors].slice(0,8)}
 },{lang,ids:menuCatalog.filter(listedInStore).map(p=>p.id)})
 console.log(width,lang,result)
 assert.deepEqual(result.errors,[])
 assert.equal(result.treatments,5)
 assert.ok(result.unique>=result.products+23)
 await p.close()
 }}finally{await b.close()}
}))})().catch(e=>{console.error(e);process.exitCode=1})
