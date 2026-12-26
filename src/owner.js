import {searchTerms} from './language.js';
import {patchHTML} from './patch-html.js'
const workspaceState=new WeakMap()
import {tracker} from './tracker.js'
import {productCategories,categoryOf} from './product-categories.js'
import {menuCatalog} from './menu-catalog.js'
import {policyIssues} from './checkout-policy.js'
import {listedInStore} from './storefront-visibility.js'
import {steps,remaining,productDelivery,fulfilmentLabel,buyerLabel} from './fulfilment.js'
let page='Inventory',filter='All products',category='',query='',queue='All'
const pages=['Overview','Inventory','Orders & delivery','Categories','Activity log','Settings','Sales tracker']
const cats=productCategories.slice(1),names=Object.fromEntries(cats)
const sum=(a,k)=>a.reduce((n,p)=>n+p[k],0)
const status=p=>!p.available?'Out of stock':p.preorder?'Pre-order':p.available<=p.threshold?'Low stock':'In stock'
const tabs=['All products','In stock','Low stock','Out of stock','Pre-order']
const btn=(label,key='',cls='')=>`<button type="button" class="${cls}" data-do="${key}">${label}</button>`
export function workspace(root,{peekaaSales,canReadPeekaaSales=false,checkoutReady,shopSettings,products,activity,orders,ownerTestOrders=[],testOnly=false,testStock,api,render,esc:E,money,salesSummary,settings}){
 const saved=root.querySelector('#ow')?workspaceState.get(root):null
 const previous=saved?.testOnly===testOnly?saved:null
 if(testOnly&&!previous){page='Overview';queue='Stripe test'}else if(!testOnly&&queue==='Stripe test'){queue='All'}
 const rows=products.map(p=>{
 const seed=menuCatalog.find(x=>x.id===p.catalog_key)
 return {...p,sku:p.catalog_key||p.id,size:p.size??seed?.size??'',cat:categoryOf({...seed,...p})}
 }).sort((a,b)=>Number(b.cat==='oils')-Number(a.cat==='oils')||a.name.localeCompare(b.name))
 const chosen=new Set(rows.filter(p=>previous?.selected.has(p.id))),low=rows.filter(p=>p.available<=p.threshold)
 const paid=orders.filter(o=>o.payment==='Paid')
 const tests=ownerTestOrders.map(t=>({...t,sandbox:true,payment:t.state==='paid'?'Paid':t.state,method:'Test delivery',buyer:'Stripe sandbox',destination:'No real shipment · '+t.physical+' on hand · '+t.reserved+' reserved · '+(t.physical-t.reserved)+' available · '+(t.peekaa_used_at?'Peekaa test voucher used':'No wallet receipt yet'),items:[{id:'sqn-test-oil',name:'Test face oil',price:2000,qty:t.qty,eta:'Test only'}],history:t.timeline}))
 const groups=testOnly?{'Stripe test':tests}:{All:orders,'Stripe test':tests,Pending:orders.filter(o=>o.payment==='Pending'),Dispatch:paid.filter(o=>!(o.refunded_cents>=o.total)&&['Awaiting stock','Packing','Ready to ship'].includes(o.fulfilment)),Overdue:paid.filter(o=>!(o.refunded_cents>=o.total)&&o.method==='Delivery'&&o.items.some(i=>i.due&&Date.parse(i.due)<Date.now()&&o.parcels.filter(p=>['Returned','Delivered'].includes(p.status)).reduce((n,p)=>n+(p.units[i.id]||0),0)<i.qty)&&o.fulfilment!=='Cancelled')}
 const moneyOf=p=>p.price==null?'$-':money(p.price)
 const options=(a,v)=>a.map(([k,l])=>`<option value="${E(k)}" ${v===k?'selected':''}>${E(l)}</option>`).join('')
 const photo=p=>p.photo?`<img alt="" src="${E(p.photo)}">`:''
 const card=(label,value,note,key,icon)=>btn(`<span>${label}<i>${icon}</i></span><b>${value}</b><small>${note}</small>`,key,'metric')
 const $=s=>root.querySelector(s)
 const list=()=>rows.filter(p=>(!category||category===p.cat)&&[searchTerms(p),p.sku].join(' ').toLowerCase().includes(query.toLowerCase())&&(filter===tabs[0]||status(p)===filter||filter==='Review'&&low.includes(p)))
  const cell=(p,key,label)=>btn(label,'cell:'+p.id+':'+key,'quick-cell')
 function quickEdit(p,key){
 const labels={name:'Product name',cat:'Category',price:'Selling price (SGD)',physical:'On hand',incoming:'Incoming',eta:'Delivery ETA',preorder:'Fulfilment type'}
 const stock=['physical','incoming'].includes(key)
 const mode=v=>v?'Pre-order':'Ready stock'
 const before=({cat:names[p.cat],price:moneyOf(p),preorder:mode(p.preorder)})[key]??p[key]
 let field
 if(key==='eta')field=input('Minimum days','min_days',p.min_days,'number','required min="0" max="365"')+input('Maximum days','max_days',p.max_days,'number','required min="0" max="365"')+select('Count by','business',[['false','Calendar days'],['true','Business days']],String(p.business))
 else if(key==='cat')field=select(labels[key],key,cats,p.cat)
 else if(key==='preorder')field=select(labels[key],key,[['true',mode(true)],['false',mode(false)]],String(p.preorder))
 else if(key==='name')field=input(labels[key],key,p.name,'text','required maxlength="300"')
 else field=input(labels[key],key,stock?p[key]:p.price==null?'':p.price/100,'number',stock?'required min="0" step="1"':'required min="0.01" step="0.01" max="1000000"')
 function change(f){
 const v=f[key],patch={}
 let after
 if(key==='eta'){
 if(!f.min_days||!f.max_days||+f.min_days>+f.max_days)throw Error('Enter a valid delivery range.')
 Object.assign(patch,{min_days:+f.min_days,max_days:+f.max_days,business:f.business==='true'})
 after=patch.min_days+'–'+patch.max_days+(patch.business?' business days':' calendar days')
 }else if(stock){
 const delta=+v-p[key]
 if(!v||!Number.isInteger(delta)||+v<0||Math.abs(delta)>99999)throw Error('Enter a valid whole quantity.')
 const available=p.available+(key==='physical'||p.preorder?delta:0)
 if(available<0)throw Error('This would leave too few units for existing reservations.')
 return {after:+v,available,payload:{kind:'Stock',id:p.id,rev:p.revision,qty:Math.abs(delta),note:'Inventory table · '+labels[key],mode:key==='physical'?(delta>0?'Increase':'Decrease'):(delta>0?'Incoming':'Reduce incoming')}}
 }else if(key==='price'){
 if(!v||+v<=0)throw Error('Enter a positive price.')
 patch.price=Math.round(+v*100);after=money(patch.price)
 }else if(key==='cat'){patch.category_key=v;after=names[v]}
 else if(key==='preorder'){patch.preorder=v==='true';after=mode(patch.preorder)}
 else {patch.name=v.trim();if(!patch.name)throw Error('Enter a name.');after=patch.name}
 return {after,payload:{kind:'Edit',rows:refs([p]),patch}}
 }
 modal('Confirm changes','<strong>'+E(p.name)+'</strong><p>'+E(p.sku)+'</p>'+field+'<div class="note" aria-live="polite" data-review></div>','OK',f=>change(f).payload)
 const form=$('dialog form'),ok=form.querySelector('.primary'),review=form.querySelector('[data-review]')
 function preview(){
 ok.disabled=true
 try{
 const {after,available}=change(Object.fromEntries(new FormData(form)))
 review.textContent=labels[key]+' · '+before+' → '+after+(available==null?'':' · Available after change: '+available)
 ok.disabled=String(before)===String(after)||!form.checkValidity()
 }catch(err){review.textContent=err.message}
 }
 form.oninput=preview
 preview()
 const first=form.querySelector('input,select');first.focus();first.select?.()
 }
function table(){
 const a=list()
 patchHTML($('#results'),`<div class="scroll"><table><thead><tr><th><input aria-label="Select all filtered products" type="checkbox" data-all ${a.length&&a.every(p=>chosen.has(p))?'checked':''}></th>${['Product / SKU','Price','On hand','Reserved','Available','Incoming','Delivery ETA','Status',''].map(l=>'<th>'+l+'</th>').join('')}</tr></thead><tbody>${a.map(p=>`<tr data-product-id="${E(p.id)}"><td><input type="checkbox" aria-label="Select ${E(p.name)}" data-pick="${p.id}" ${chosen.has(p)?'checked':''}></td><td><div class="identity">${photo(p)}<div><strong>${cell(p,'name',E(p.name))}</strong><small>${E(p.sku)} · ${cell(p,'cat',E(names[p.cat]))}${p.visible?'':' · Hidden'}</small></div></div></td><td>${cell(p,'price',moneyOf(p))}</td><td>${cell(p,'physical',p.physical)}</td><td>${p.reserved}</td><td><strong>${p.available}</strong></td><td>${cell(p,'incoming',p.incoming)}</td><td>${productDelivery(p).fixed?E(productDelivery(p).eta):cell(p,'eta',E(productDelivery(p).eta))}</td><td><span class="pill s${tabs.indexOf(status(p))}">${cell(p,'preorder',status(p))}</span></td><td>${btn('Edit','edit:'+p.id,'link')}${btn('＋','stock:'+p.id,'link')}</td></tr>`).join('')}</tbody></table></div><p class="pad">${a.length} of ${rows.length} products · ${chosen.size} selected</p>`)
 $('[data-do="bulk"]').textContent=chosen.size?'Bulk edit ('+chosen.size+')':'Edit filtered ('+a.length+')'
 }
 const reportFilters=previous?.reportFilters||{}
 const selected=new Set([...chosen].map(p=>p.id))
 const current={selected,reportFilters,testOnly}
 workspaceState.set(root,current)
 let loadingReport=false
 async function loadReport(){
  if(testOnly||!canReadPeekaaSales||peekaaSales!==undefined||loadingReport)return
  loadingReport=true
  try{const r=await api('peekaa-sales');peekaaSales=Array.isArray(r.sales)?r.sales:null}
  catch{peekaaSales=null}
  if(workspaceState.get(root)===current&&root.querySelector('#ow #reports')&&(page==='Overview'||page==='Sales tracker'))draw()
 }
 function draw(){
 patchHTML(root,`<div id="ow"><aside><h2>Saqina House</h2><small>OWNER WORKSPACE</small><h4>MANAGE STORE</h4>${pages.map((l,i)=>btn('<span>'+['⊞','◇','▤','▱','◷','⚙','↗'][i]+'</span>'+l,'nav:'+i,page===l?'active':'')).join('')}<div class="base">Saqina House · Beauty<small>Singapore · SGD</small><a href="#beauty">View shop ↗</a></div></aside><section><div class="bar">Owner dashboard / ${page}<strong>SH</strong></div><div class="heading"><div><h1>${page}</h1>${page==='Inventory'?'<p>Manage products, stock levels and customer delivery estimates.</p>':''}</div>${page==='Inventory'?btn('◇　Adjust stock','stock')+btn('＋　Add product','edit','primary'):''}</div><div id="content"></div></section><dialog></dialog></div>`,{preserve:['#content','dialog']})
 if(testOnly){
   patchHTML($('aside'),'<h2>Saqina House</h2><small>OWNER SANDBOX</small>'+[0,6,2].map(i=>btn(pages[i],'nav:'+i,page===pages[i]?'active':'')).join('')+'<a href="#beauty">View shop ↗</a>')
   patchHTML($('.bar'),'Stripe sandbox · Test orders <button type="button" id="sandbox-exit">Sign out</button>')
   $('#sandbox-exit').onclick=async()=>{await api('logout');await render()}
 }else{
   patchHTML($('.bar'),'<a target="_blank" rel="noopener noreferrer" href="https://www.peekaa.asia/business#/bookings">Peekaa bookings ↗</a><button type="button" class="link" data-act="refresh-tracking">Refresh</button><button type="button" class="link" data-act="logout">Sign out</button>')
   const stocked=rows.some(p=>p.visible&&listedInStore(p)&&p.available>0&&p.price>0)
   const needsReview=orders.filter(o=>o.payment==='Pending'&&o.checkout_deadline&&Number(o.checkout_deadline)*1000<Date.now()).length
   const issues=[needsReview?'A payment confirmation is overdue. Compare pending orders with Stripe before releasing stock.':'',checkoutReady===false?'Online payments are off.':'',!stocked?'No priced, visible products have available stock.':'',...(typeof shopSettings?.checkout_open==='boolean'?policyIssues(shopSettings):[]),shopSettings?.checkout_open===false?'Paid orders are paused in Settings.':''].filter(Boolean)
   if(issues.length&&['Overview','Inventory','Settings'].includes(page))$('.heading').insertAdjacentHTML('afterend','<div class="notice" role="status">'+issues.join(' ')+(page==='Settings'?'':btn('Review settings','nav:5','link'))+'</div>')
 }
 const c=$('#content')
 if(page==='Inventory'){
 patchHTML(c,`<div class="metrics">${card('Products',rows.length,'Full catalogue','clear','▱')+card('Available units',sum(rows,'available'),'Includes eligible incoming stock','clear','◇')+card('Reserved units',sum(rows,'reserved'),'Allocated to orders','nav:2','▤')+card('Low / out of stock',low.length,'Review stock levels','low','⚠')}</div>${low.length?'<div class="notice">⚠　'+low.length+' products need stock review.'+btn('Review stock　›','low')+'</div>':''}<div class="box"><div class="heading"><div><h3>Product inventory</h3><p>Click a value to edit. Reserved and available units update automatically.</p></div>${btn('Bulk edit','bulk')}</div><div class="tabs">${tabs.map((l,i)=>btn(l+'　'+(i?rows.filter(p=>status(p)===l).length:rows.length),'tab:'+i,l===filter?'active':'')).join('')}</div><div class="tools"><input type="search" placeholder="Search product name or SKU" value="${E(query)}"><select aria-label="Category">${options([['','All categories'],...cats],category)}</select>${btn('Clear filters','clear')}</div><div id="results"></div></div>`,{preserve:['#results','#reports']})
 table()
 }else if(page==='Overview'||page==='Sales tracker'){
  patchHTML(c,'<div id="reports"></div>',{preserve:['#results','#reports']})
  tracker($('#reports'),testOnly?tests:orders,E,money,page==='Sales tracker',testOnly,reportFilters,peekaaSales)
  if(canReadPeekaaSales&&!testOnly&&peekaaSales===undefined){
   $('#reports').insertAdjacentHTML('afterbegin','<p role="status">Loading Peekaa sales…</p>')
   void loadReport()
  }
  if(page==='Overview')c.insertAdjacentHTML('beforeend',testOnly?'<div class="notice">Test orders only'+btn('Manage deliveries','queue:Stripe test')+'</div>'+
    (testStock?'<div class="box pad"><h3>Sandbox inventory</h3><p>'+testStock.physical+' on hand · '+testStock.reserved+' reserved · '+(testStock.physical-testStock.reserved)+' available</p>'+btn('Add test stock','test-stock')+'</div>':''):'<div class="metrics">'+['Pending','Dispatch','Overdue'].map(k=>card({Pending:'Pending payment',Dispatch:'Awaiting dispatch',Overdue:'Overdue deliveries'}[k],groups[k].length,'Review orders →','queue:'+k,'▤')).join('')+card('Low / out of stock',low.length,'Review stock','low','◇')+'</div><div class="box pad">'+salesSummary()+'</div>')
 }
 else if(page==='Categories')patchHTML(c,cats.map(([k,l])=>btn(l+'　'+rows.filter(p=>p.cat===k).length,'cat:'+k)).join(' '),{preserve:['#results','#reports']})
 else if(page==='Settings')patchHTML(c,settings(),{preserve:['#results','#reports']})
 else if(page==='Activity log')patchHTML(c,'<div class="box pad">Latest 500 changes'+activity.map(a=>{const {before:b,after:p,id}=a.details;return `<p>${new Date(a.at).toLocaleString()} · <b>${E(a.action)}</b> · ${E(p?.name||id)} ${p?['physical','reserved','incoming','available','price','eta','visible','name','category_key'].filter(k=>b?.[k]!==p[k]).map(k=>E(k+' '+(b?.[k]??'—')+' → '+p[k])).join(' · '):''} · ${E(a.actor)}</p>`}).join('')+'</div>',{preserve:['#results','#reports']})
 else patchHTML(c,'<div class="box pad">'+Object.keys(groups).map(k=>btn(k+' '+groups[k].length,'queue:'+k,k===queue?'primary':'')).join(' ')+groups[queue].map(o=>`<article data-order-id="${E(o.id)}"><h3>#${o.id.slice(0,8)} · ${E(buyerLabel(o))} · ${money(o.total)}</h3><p>Payment · ${o.refunded_cents>0&&o.refunded_cents===o.total?'Refunded':E(o.payment)}　<span>Fulfilment</span> · ${o.sandbox&&o.fulfilment==='Delivered'?'Completed':E(fulfilmentLabel(o,o.fulfilment))}　<span>${E(o.method)}</span> · ${E(o.destination)}</p>${o.recipient_name?'<p>Recipient · '+E(o.recipient_name)+(o.recipient_phone?' · '+E(o.recipient_phone):'')+'</p>':''}${o.payment_method?'<p>'+E(o.payment_method==='paynow'?'PayNow':'Card')+(o.refunded_cents?' · Refunded '+money(o.refunded_cents):'')+'</p>':''}${o.items.map(i=>E(i.name)+' × '+i.qty+' · '+money(i.price)+' · '+E(i.eta)+(i.due?' · Due '+new Date(i.due).toLocaleDateString('en-SG',{timeZone:'Asia/Singapore'}):'')).join('<br>')}<p>${o.history.map(h=>E(fulfilmentLabel(o,h.stage))).join(' → ')}</p>${o.payment==='Paid'&&!(o.refunded_cents>=o.total)&&remaining(o).length&&o.fulfilment!=='Delivered'?actions(o):''}${o.parcels.map(p=>`<p><b>${E(p.courier)} · ${E(p.tracking)} · ${E(fulfilmentLabel(o,p.status))}</b> · ${o.items.filter(i=>p.units[i.id]).map(i=>E(i.name)+' × '+p.units[i.id]).join(', ')}</p>${p.timeline.map(e=>'<small>'+E([fulfilmentLabel(o,e.next),e.at,e.actor,e.evidence].join(' · '))+'</small>').join('')}${actions(o,p)}`).join('')}</article>`).join('')+'</div>',{preserve:['#results','#reports']})
 }
 function actions(o,p){
  return (steps[p?.status||o.fulfilment]||[])
   .filter(x=>x!=='Cancelled'||!o.parcels.length)
   .filter(x=>o.method!=='Pickup'||!['In transit','Out for delivery','Delivery exception'].includes(x))
   .map(x=>btn(x==='Delivered'?(o.method==='Pickup'?'Mark as collected':'Mark as Delivered'):fulfilmentLabel(o,x),'order:'+o.id+':'+x+':'+(p?.id||''))).join(' ')
 }
 function modal(title,body,save,submit,side=false){
 const d=$('dialog')
 d.className=side?'side':''
 d.innerHTML=`<form><div class="bar"><h2>${title}</h2>${btn('×','close','link')}</div><div class="fields">${body}<p role="alert"></p></div><div class="end">${btn('Cancel','close')}<button class="primary">${save}</button></div></form>`
 d.oncancel=e=>{if(d.querySelector('form').inert)e.preventDefault()}
 d.onsubmit=async e=>{
 e.preventDefault();e.stopPropagation()
 const f=e.target,button=e.submitter
 button.disabled=true
 try{const payload=await submit(Object.fromEntries(new FormData(f)))
 if(payload){f.inert=true;await api('workspace',payload);d.close();await render()}}
 catch(err){d.querySelector('[role=alert]').textContent=err.message}
 finally{f.inert=false;button.disabled=false}
 }
 if(!d.open)d.showModal()
 }
 const input=(l,k,v='',type='text',extra='')=>`<label>${l}<input name="${k}" type="${type}" value="${E(String(v??''))}" ${extra}></label>`
 const select=(l,k,a,v)=>`<label>${l}<select name="${k}">${options(a,v)}</select></label>`
 const refs=a=>a.map(p=>({id:p.id,rev:p.revision}))
 function editor(p,bulk){
 const a=bulk?(chosen.size?[...chosen]:list()):p?[p]:[]
 if(bulk&&!a.length)return
 const x=p||{},groups=[
 ['Delivery estimate',input('Minimum days','min_days',x.min_days,'number','min="0" max="365" required')+input('Maximum days','max_days',x.max_days,'number','min="0" max="365" required')+select('Count by','business',[['false','Calendar days'],['true','Business days']],String(x.business)),['min_days','max_days','business']],
 ['Category',select('Category','category_key',cats,x.cat),['category_key']],
 ['Selling price',input('Selling price (SGD)','price',x.price?x.price/100:'','number','min=".01" step=".01" '+(bulk?'required':'')),['price']],
 ['Fulfilment',select('Fulfilment type','preorder',[['true','Overseas pre-order'],['false','Ready stock']],String(x.preorder)),['preorder']],
 ['Visibility',select('Store visibility','visible',[['true','Visible'],['false','Hidden']],String(x.visible)),['visible']]]
 if(a.some(product=>productDelivery(product).fixed))groups.shift()
 const affected='<h4>Products affected</h4>'+a.map(r=>'<p>'+E(r.name)+' · '+E(r.sku)+'</p>').join('')
 const content=bulk?'<div class="note">'+a.length+' products selected. Only checked fields will change. Existing orders keep their promises.</div>':`<div class="note">${photo(x)}<label>Product photo<input type="file" accept="image/jpeg,image/png,image/webp"></label></div>${input('Product name','name',x.name,'text','required')}<div class="pair">${input('SKU','sku',x.sku||'Assigned on save','text','readonly')+input('Size','size',x.size)+input('Variant','variant',x.variant)+input('Low-stock alert at','threshold',x.threshold??5,'number','min="0" required')}</div><label>Product details<textarea name="description">${E(x.description||'')}</textarea></label><div class="note">${x.physical||0} on hand · ${x.reserved||0} reserved · ${x.available||0} available<br>Adjust stock separately to preserve history.</div>`
 let upload
 modal(bulk?'Bulk edit products':p?'Edit product':'Add product',content+groups.map(([l,h],i)=>(bulk?`<label><input type="checkbox" data-enable="${i}"> Update ${l}</label>`:'')+`<fieldset class="pair" ${bulk?'disabled':''}>${h}</fieldset>`).join('')+(bulk?affected:''),bulk?'Review changes':'Save product',async f=>{
 const patch={}
 for(const [,,keys] of groups)for(const k of keys)if(f[k]!=null&&f[k]!=='')patch[k]=k==='category_key'?f[k]:k==='price'?Math.round(f[k]*100):['business','visible','preorder'].includes(k)?f[k]==='true':Number(f[k])
 if(patch.min_days>patch.max_days)throw Error('Maximum must be at least the minimum.')
 const payload={kind:p||bulk?'Edit':'Add',patch,rows:refs(a)}
 if(bulk){
 if(!Object.keys(patch).length)throw Error('Choose at least one field.')
 modal('Review changes',Object.entries(patch).map(([k,v])=>'<p>'+k.replaceAll('_',' ')+' → <b>'+E(String(k==='price'?money(v):names[v]||v))+'</b></p>').join('')+affected,'Confirm changes',()=>payload)
 return
 }
 Object.assign(patch,{name:f.name,size:f.size,variant:f.variant,description:f.description,threshold:+f.threshold})
 if(upload)patch.upload=await upload
 if(p&&p.cat===patch.category_key)delete patch.category_key; if(p)for(const k of Object.keys(patch))if(p[k]===patch[k])delete patch[k]
 if(!Object.keys(patch).length)throw Error('No changes to save.')
 return payload
 },!bulk)
 const file=$('dialog input[type=file]')
 if(file)file.onchange=()=>{
 if(!file.files.length){upload=null;return}
 upload=(async()=>{
 const img=await createImageBitmap(file.files[0]),canvas=document.createElement('canvas'),s=Math.min(1,1000/Math.max(img.width,img.height))
 canvas.width=img.width*s;canvas.height=img.height*s;canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
 const url=canvas.toDataURL('image/webp',.8)
 if(!$('dialog img'))$('dialog .note').prepend(document.createElement('img'))
 $('dialog img').src=url
 if(url.length>210000)throw Error('Please choose a smaller photo.')
 return url.split(',')[1]
 })()
 upload.catch(()=>{$('dialog [role=alert]').textContent='Choose a smaller, valid image.'})
 }
 }
 root.oninput=e=>{if(page==='Inventory'&&e.target.type==='search'){query=e.target.value;chosen.clear();selected.clear();table()}}
 root.onchange=e=>{
 const t=e.target
 if(t.matches('.tools select')){category=t.value;chosen.clear();selected.clear();table()}
 if(t.hasAttribute('data-enable'))t.parentElement.nextElementSibling.disabled=!t.checked
 if(t.hasAttribute('data-all')||t.dataset.pick){
 for(const p of list())if(!t.dataset.pick||p.id===t.dataset.pick)t.checked?chosen.add(p):chosen.delete(p)
 table()
 }
 selected.clear();for(const p of chosen)selected.add(p.id)
 }
 root.onclick=e=>{
 const b=e.target.closest('[data-do]');if(!b)return
 e.stopPropagation()
 const [cmd,id,next,parcel]=b.dataset.do.split(':'),p=rows.find(x=>x.id===id)
 if(cmd==='cell')return quickEdit(p,next)
 if(cmd==='close')return $('dialog').close()
 if(cmd==='edit'||cmd==='bulk')return editor(p,cmd==='bulk')
 if(cmd==='test-stock'&&testOnly&&testStock)return modal('Add test stock',
  input('Units','qty',1,'number','required min="1" max="99"'),'Add units',
  f=>({kind:'Add test stock',qty:+f.qty,physical:testStock.physical}))
 if(cmd==='stock')return modal('Adjust stock',select('Product','id',rows.map(r=>[r.id,r.name+' · '+r.sku]),id)+select('Movement','mode',[['Increase','Add on hand'],['Decrease','Deduct on hand'],['Incoming','Add incoming'],['Receive','Receive against incoming']])+input('Units','qty',1,'number','required min="1"')+input('Reason / reference','note','','text','required'),'Record movement',f=>({...f,kind:'Stock',qty:+f.qty,rev:rows.find(x=>x.id===f.id).revision}))
 if(cmd==='order'){
 const o=groups[queue].find(x=>x.id===id)
 return modal(fulfilmentLabel(o,next)+' · #'+id.slice(0,8),next==='Shipped'?(o.method==='Pickup'?'<input type="hidden" name="courier" value="Pickup">':input('Courier / pickup','courier')+input('Tracking number','tracking')+input('Courier tracking link (optional)','trackingUrl','','url','maxlength="2000"'))+remaining(o).map(i=>input(E(i.name),i.id,i.qty,'number','min="0" max="'+i.qty+'" required')).join(''):next==='Delivered'?input(o.method==='Pickup'?'Pickup confirmation or reference':'Delivery evidence or proof reference','evidence','','text','required'):'Confirm '+fulfilmentLabel(o,next)+'? '+(next==='Returned'?'All units in this parcel will be restocked.':'')+(['Cancelled','Returned'].includes(next)?' Review refunds separately in Stripe.':''),'Confirm',f=>({kind:'Order',sandbox:!!o.sandbox,id,next,parcel,previous:o.parcels,from:o.fulfilment,courier:f.courier,tracking:f.tracking,trackingUrl:f.trackingUrl,evidence:f.evidence,units:Object.fromEntries(remaining(o).map(i=>[i.id,+f[i.id]]))}))
 }
 chosen.clear();selected.clear();if(cmd!=='tab'){query='';category=''}filter=tabs[0];queue=testOnly?'Stripe test':'All'
 if(cmd==='sale'){page=pages[2];draw();const entry=[...root.querySelectorAll('article')].find(a=>a.dataset.orderId===id);entry?.scrollIntoView({block:'center'});if(entry)entry.style.outline='2px solid #a26152';return}
 if(cmd==='nav')page=pages[id]
 if(cmd==='queue'){page=pages[2];queue=id}
 if(cmd==='cat'){page='Inventory';category=id}
 if(cmd==='tab')filter=tabs[id]
 if(cmd==='low'){page='Inventory';filter='Review'}
 draw()
 }
 draw()
}
