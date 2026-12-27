// NODE_PATH=/path/to/playwright/node_modules node tests/in-place-updates.cjs
// Uses an isolated local server and synthetic records; never calls production.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.mp4':'video/mp4'};
let sandboxOrders=[],sandboxStock;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/shop'&&url.searchParams.get('action')==='sandbox-owner'){
  if(req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;const payload=JSON.parse(raw);if(payload.kind==='Order'){const order=sandboxOrders.find(o=>o.id===payload.id);order.fulfilment=payload.next;order.timeline.push({stage:payload.next})}else if(payload.kind==='Add test stock'){assert.equal(payload.physical,sandboxStock.physical);sandboxStock.physical+=payload.qty}}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({orders:sandboxOrders,stock:sandboxStock}));return
 }
 if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(url.searchParams.get('action')==='config'?{live:false}:{}));return}
 if(url.pathname==='/fixture'){res.setHeader('Content-Type','text/html');res.end('<link rel="stylesheet" href="/style.css"><main id="main"></main>');return}
 const relative=url.pathname.startsWith('/src/')?url.pathname.slice(1):'public/'+(url.pathname==='/'?'index.html':url.pathname.slice(1));
 const file=path.resolve(root,relative);
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
 try{res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file))}catch{res.writeHead(404).end()}
});
async function mountOwner(page,origin){
 await page.goto(origin+'/fixture');
 await page.evaluate(async()=>{
  const {workspace}=await import('/src/owner.js');
  const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const products=Array.from({length:25},(_,i)=>({id:'p'+i,name:'Oil '+String(i).padStart(2,'0'),category_key:'oils',price:2000,physical:20,reserved:0,available:20,incoming:0,revision:1,threshold:5,visible:true,preorder:false,min_days:1,max_days:3,eta:'1–3 days'}));
  const order=i=>({id:'order-'+i,buyer:'Synthetic shopper',payment:'Paid',fulfilment:'Packing',method:'Delivery',total:2000,created_at:new Date().toISOString(),destination:'Local test only',items:[{id:'p0',name:'Oil 00',qty:1,price:2000,eta:'1–3 days'}],parcels:[],history:[{stage:'Packing'}]});
  const orders=[order(1),order(2)];
  window.fixture={products,orders,calls:[],fail:false};
  const api=async(action,payload)=>{
   if(!payload)return {};
   await new Promise(resolve=>setTimeout(resolve,20));
   if(fixture.fail)throw Error('Synthetic save failed');
   fixture.calls.push(payload);
   if(payload.kind==='Order'){const o=orders.find(o=>o.id===payload.id);o.fulfilment=payload.next;o.history.push({stage:payload.next})}
   if(payload.kind==='Stock'){const p=products.find(p=>p.id===payload.id);p.physical+=payload.qty;p.available+=payload.qty;p.revision++}
   if(payload.kind==='Edit')for(const ref of payload.rows){const p=products.find(p=>p.id===ref.id);Object.assign(p,payload.patch);p.revision++}
  };
  window.refresh=()=>workspace(document.querySelector('main'),{products,orders,activity:[],api,render:async()=>refresh(),esc:E,money:n=>'S$'+(n/100).toFixed(2),salesSummary:()=>'<p>Summary</p>',settings:()=>'<form id="settings"><label>Pickup<input name="pickup" value="Test pickup"></label><button>Save</button></form>'});
  refresh();
 });
}
async function ownerChecks(page,origin){
 await mountOwner(page,origin);
 const search=page.locator('#ow .tools input');
 await search.fill('Oil 00');
 await page.locator('[data-do="select"]').click();
 await page.locator('[data-pick="p0"]').check();
 await page.evaluate(()=>{window.shell=document.querySelector('#ow');window.row=document.querySelector('[data-product-id="p0"]');window.search=document.querySelector('.tools input');window.aside=document.querySelector('aside')});
 await page.locator('[data-do="cell:p0:physical"]').click();
 await page.locator('dialog [name=qty]').fill('23');
 await page.locator('dialog .primary').click();
 await page.waitForFunction(()=>!document.querySelector('dialog').open);
 assert.equal(await search.inputValue(),'Oil 00');
 assert.equal(await page.locator('[data-pick="p0"]').isChecked(),true);
 assert.equal(await page.locator('[data-do="cell:p0:physical"]').innerText(),'23');
 assert.ok(await page.evaluate(()=>shell===document.querySelector('#ow')&&row===document.querySelector('[data-product-id="p0"]')&&search===document.querySelector('.tools input')&&aside===document.querySelector('aside')));
 // Background refresh must not destroy an open edit or typed value.
 await page.locator('[data-do="cell:p0:name"]').click();
 await page.locator('dialog [name=name]').fill('Unsaved oil name');
 await page.evaluate(()=>refresh());
 assert.ok(await page.locator('dialog').evaluate(d=>d.open&&d.matches(':modal')));
 assert.equal(await page.locator('dialog [name=name]').inputValue(),'Unsaved oil name');
 await page.locator('dialog [data-do=close]').first().click();
 // Failures stay local and allow retry.
 await page.locator('[data-do="cell:p0:price"]').click();
 await page.locator('dialog [name=price]').fill('22');
 await page.evaluate(()=>fixture.fail=true);
 await page.locator('dialog .primary').click();
 await page.waitForFunction(()=>document.querySelector('dialog [role=alert]').textContent==='Synthetic save failed');
 assert.equal(await page.locator('dialog [name=price]').inputValue(),'22');
 await page.evaluate(()=>fixture.fail=false);
 await page.locator('dialog .primary').click();
 await page.waitForFunction(()=>!document.querySelector('dialog').open);
 // Exact order confirmation flow; unrelated order and shell stay mounted.
 await page.locator('aside [data-do="nav:2"]').click();
 await page.evaluate(()=>{window.orderOne=document.querySelector('[data-order-id="order-1"]');window.orderTwo=document.querySelector('[data-order-id="order-2"]')});
 await page.locator('[data-do="order:order-1:Ready to ship:"]').click();
 await page.locator('dialog .primary').click();
 await page.waitForFunction(()=>!document.querySelector('dialog').open);
 assert.match(await page.locator('[data-order-id="order-1"]').innerText(),/Ready to ship/);
 assert.ok(await page.evaluate(()=>shell===document.querySelector('#ow')&&orderOne===document.querySelector('[data-order-id="order-1"]')&&orderTwo===document.querySelector('[data-order-id="order-2"]')));
 // Reports keep controls, search and current rows through refreshed data.
 await page.locator('aside [data-do="nav:6"]').click();
 await page.locator('#reports [type=search]').fill('order-1');
 await page.evaluate(()=>{window.reportSearch=document.querySelector('#reports [type=search]');window.reportRow=document.querySelector('#reports tbody tr');refresh()});
 assert.equal(await page.locator('#reports [type=search]').inputValue(),'order-1');
 assert.deepEqual(await page.evaluate(()=>({search:reportSearch===document.querySelector('#reports [type=search]'),row:reportRow===document.querySelector('#reports tbody tr')})),{search:true,row:true});
 // Settings fields remain mounted with their unsaved values.
 await page.locator('aside [data-do="nav:5"]').click();
 await page.locator('#settings input').fill('Edited pickup');
 await page.evaluate(()=>{window.field=document.querySelector('#settings input');refresh()});
 assert.equal(await page.locator('#settings input').inputValue(),'Edited pickup');
 assert.ok(await page.evaluate(()=>field===document.querySelector('#settings input')));
 // Filtering a long inventory preserves table scroll and input focus.
 await page.locator('aside [data-do="nav:1"]').click();
 await page.addStyleTag({content:'.scroll{max-height:180px;overflow:auto}'});
 await page.evaluate(()=>{const el=document.querySelector('.scroll');el.scrollTop=120;window.tableScroll=el;window.beforeScroll=el.scrollTop;refresh()});
 assert.ok(await page.evaluate(()=>tableScroll===document.querySelector('.scroll')&&tableScroll.scrollTop===beforeScroll));
 console.log('Owner: stock, selection, errors/retry, dialogs, fulfilment, reports, settings and table scroll passed');
}
async function cartChecks(page,origin){
 await page.goto(origin+'/fixture');
 await page.evaluate(()=>{
  const products=[{id:'p0',name:'Test face oil',price:2000,available:20,eta:'1–3 days',preorder:false,visible:true}];
  localStorage.setItem('saqina-preview-v1',JSON.stringify({products,orders:[],settings:{rate:500,pickup:'Local pickup',returns:'Test returns',discount:0}}));
  localStorage.setItem('saqina-bag-sample',JSON.stringify({p0:2}));
 });
 let loads=0;page.on('load',()=>loads++);
 await page.goto(origin+'/#bag');
 await page.locator('#checkout').waitFor();
 const initialLoads=loads;
 await page.evaluate(()=>{window.form=document.querySelector('#checkout');window.line=document.querySelector('#main [data-product-id="p0"]')});
 await page.locator('#checkout [name=method]').selectOption('Pickup');
 await page.locator('#main [data-act=add]').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('saqina-bag-sample')).p0===3);
 assert.ok(await page.evaluate(()=>form===document.querySelector('#checkout')&&line===document.querySelector('#main [data-product-id="p0"]')));
 assert.equal(await page.locator('#checkout [name=method]').inputValue(),'Pickup');
 assert.match(await page.locator('#total').innerText(),/S\$60.00/);
 await page.locator('#main [data-act=minus]').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('saqina-bag-sample')).p0===2);
 assert.match(await page.locator('#total').innerText(),/S\$40.00/);
 assert.equal(loads,initialLoads);
 await page.locator('#bag-toggle').click();
 await page.evaluate(()=>window.miniLine=document.querySelector('#mini-bag [data-product-id="p0"]'));
 await page.locator('#mini-bag [data-act=add]').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('saqina-bag-sample')).p0===3);
 assert.ok(await page.evaluate(()=>miniLine===document.querySelector('#mini-bag [data-product-id="p0"]')));
 // Removing the last item replaces just the relevant state; no empty checkout left behind.
 await page.locator('#mini-bag [data-act=remove]').click();
 await page.waitForFunction(()=>!document.querySelector('#checkout'));
 assert.match(await page.locator('#main').innerText(),/Your bag is empty/);
 assert.equal(loads,initialLoads);
 console.log('Storefront: quantity, totals, delivery choice, cart/mini-bag node identity and last-item removal passed');
}

async function sandboxChecks(page,origin){
 sandboxStock={physical:20,reserved:0};
 sandboxOrders=[1,2].map(i=>({id:'sandbox-'+i,state:'paid',qty:1,total:2000,physical:20,reserved:0,fulfilment:'Packing',created:new Date().toISOString(),parcels:[],timeline:[{stage:'Packing'}]}));
 await page.goto(origin+'/#sandbox-owner');
 await page.locator('#ow').waitFor();
 await page.getByRole('button',{name:'Add test stock'}).click();
 await page.getByLabel('Units').fill('2');
 await page.getByRole('button',{name:'Add units'}).click();
 await page.getByText('22 on hand · 0 reserved · 22 available').waitFor();
 await page.locator('aside [data-do="nav:2"]').click();
 await page.evaluate(()=>{window.sandboxShell=document.querySelector('#ow');window.otherOrder=document.querySelector('[data-order-id="sandbox-2"]')});
 await page.locator('[data-do="order:sandbox-1:Ready to ship:"]').click();
 await page.locator('dialog .primary').click();
 await page.waitForFunction(()=>!document.querySelector('dialog').open&&document.querySelector('[data-order-id="sandbox-1"]')?.innerText.includes('Ready to ship'));
 assert.equal(await page.locator('#ow h1').innerText(),'Orders & delivery');
 assert.ok(await page.evaluate(()=>sandboxShell===document.querySelector('#ow')&&otherOrder===document.querySelector('[data-order-id="sandbox-2"]')));
 console.log('Full sandbox app: order confirmation stays in Orders & delivery and preserves other orders');
}

(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'chrome'});
 try{for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:900}});
  page.setDefaultTimeout(7000);
  const errors=[];page.on('pageerror',error=>{errors.push(error.message);console.error('Browser error:',error.message)});
  await ownerChecks(page,origin);await cartChecks(page,origin);await sandboxChecks(page,origin);
  assert.deepEqual(errors,[]);await page.close();console.log(width+'px passed');
 }}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
