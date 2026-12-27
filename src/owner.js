import {productPhoto} from './owner-photo.js'
import {countSheet} from './owner-count.js'
import {inventoryView,inventoryResults,matchesStock,findProducts,tabs,hidden} from './owner-inventory.js'
import {stockDialog} from './owner-stock.js'
import {orderGroups,orderView,orderList,orderDialog} from './owner-orders.js'
import {ownerNavigation} from './owner-navigation.js'
import {patchHTML} from './patch-html.js'
const workspaceState=new WeakMap()
import {tracker} from './tracker.js'
import {productCategories,categoryOf} from './product-categories.js'
import {menuCatalog} from './menu-catalog.js'
import {policyIssues} from './checkout-policy.js'
import {listedInStore} from './storefront-visibility.js'
import {productDelivery} from './fulfilment.js'
const pages=['Overview','Inventory','Orders & delivery','Categories','Activity log','Settings','Sales tracker']
const cats=productCategories.slice(1),names=Object.fromEntries(cats)
const btn=(label,key='',cls='')=>`<button type="button" class="${cls}" data-do="${key}">${label}</button>`
export function workspace(root,{peekaaSales,canReadPeekaaSales=false,checkoutReady,shopSettings,products,activity,orders,ownerTestOrders=[],testOnly=false,testStock,api,render,esc:E,money,salesSummary,settings}){
 const saved=root.querySelector('#ow')?workspaceState.get(root):null
 const previous=saved?.testOnly===testOnly?saved:null
 const current=previous||{page:testOnly?'Overview':'Inventory',filter:tabs[0],category:'',query:'',queue:testOnly?'Stripe test':'All',orderQuery:'',selected:new Set(),reportFilters:{},testOnly}
 const {selected,reportFilters}=current
 let {page,filter,category,query,queue,orderQuery}=current
 workspaceState.set(root,current)
 const rows=products.map(p=>{
 const seed=menuCatalog.find(x=>x.id===p.catalog_key)
 return {...p,brand:p.brand||seed?.brand,sku:p.catalog_key||p.id,size:p.size||seed?.size||'',cat:categoryOf({...seed,...p})}
 }).sort((a,b)=>Number(b.cat==='oils')-Number(a.cat==='oils')||a.name.localeCompare(b.name))
 const chosen=new Set(rows.filter(p=>selected.has(p.id))),low=rows.filter(p=>matchesStock(p,'Review'))
 const tests=ownerTestOrders.map(t=>({...t,sandbox:true,payment:t.state==='paid'?'Paid':t.state,method:'Test delivery',buyer:'Stripe sandbox',destination:'No real shipment · '+t.physical+' on hand · '+t.reserved+' reserved · '+(t.physical-t.reserved)+' available · '+(t.peekaa_used_at?'Peekaa test voucher used':'No wallet receipt yet'),items:[{id:'sqn-test-oil',name:'Test face oil',price:2000,qty:t.qty,eta:'Test only'}],history:t.timeline}))
 const groups=orderGroups(orders,tests,testOnly)
 const stockById=new Map(rows.map(p=>[p.id,p]))
 const orderOptions=()=>({groups,queue,query:orderQuery,E,money,btn,testOnly,stockById})
 const moneyOf=p=>p.price==null?'Set price':money(p.price)
 const options=(a,v)=>a.map(([k,l])=>`<option value="${E(k)}" ${v===k?'selected':''}>${E(l)}</option>`).join('')
 const photo=p=>p.photo?`<img loading="lazy" alt="" src="${E(p.photo)}">`:''
 const card=(label,value,note,key,icon)=>btn(`<span>${label}<i>${icon}</i></span><b>${value}</b><small>${note}</small>`,key,'metric')
 const $=s=>root.querySelector(s)
 const list=()=>findProducts(rows,{query,category,filter})
 const countable=()=>list().filter(p=>chosen.size?chosen.has(p):filter==='Hidden'||!hidden(p))
 function quickEdit(p,key){
  if(['physical','incoming'].includes(key))return stockDialog({
   product:p,E,modal,input,photo,firstMode:key==='physical'?'Count':p.incoming?'Receive':'Incoming'
  })
  const price=key==='price'
  const label=price?'Selling price (SGD)':'Product name'
  const field=price?input(label,key,p.price==null?'':p.price/100,'number','required min="0.01" step="0.01" max="1000000" inputmode="decimal"'):
   input(label,key,p.name,'text','required maxlength="300"')
  function value(f){return price?Math.round(Number(f.price)*100):f.name.trim()}
  const form=modal(label,'<strong>'+E(p.name)+'</strong><p>'+E(p.sku)+'</p>'+field+
   '<div class="note" aria-live="polite" data-review></div>','Save',f=>({kind:'Edit',rows:refs([p]),patch:{[key]:value(f)}}))
  const ok=form.querySelector('.primary'),review=form.querySelector('[data-review]')
  form.oninput=()=>{
   const after=value(Object.fromEntries(new FormData(form)))
   const valid=!!after&&form.checkValidity()
   review.textContent=valid?(price?moneyOf(p)+' → '+money(after):p.name+' → '+after):price?'Enter a positive price.':'Enter a name.'
   ok.disabled=!!ok.dataset.stale||after===p[key]||!valid
  }
  form.oninput()
  form.elements.namedItem(key).focus()
  form.elements.namedItem(key).select()
 }
 function table(){
  const items=list()
  for(const p of chosen)if(!items.includes(p)){chosen.delete(p);selected.delete(p.id)}
  patchHTML($('#results'),inventoryResults({rows,items,chosen,filter,selecting:current.selecting,filtered:query||category||filter!==tabs[0],E,moneyOf,photo,btn}))
  const count=$('[data-do="count"]')
  if(count)count.disabled=!countable().length
  const all=$('[data-all]')
  if(all)all.indeterminate=chosen.size>0&&chosen.size<items.length
 }
 const binding={}
 current.binding=binding
 let loadingReport=false
 async function loadReport(){
  if(testOnly||!canReadPeekaaSales||peekaaSales!==undefined||loadingReport)return
  loadingReport=true
  try{const r=await api('peekaa-sales');peekaaSales=Array.isArray(r.sales)?r.sales:null}
  catch{peekaaSales=null}
  if(workspaceState.get(root)?.binding===binding&&root.querySelector('#ow #reports')&&(page==='Overview'||page==='Sales tracker'))draw()
 }
 function draw(){
 Object.assign(current,{page,filter,category,query,queue,orderQuery})
 const nav=testOnly?'':ownerNavigation(pages,page,groups.Dispatch.length)
 patchHTML(root,'<div id="ow"><aside>'+nav+'</aside><section><div class="bar"></div>'+
  '<div class="heading"><h1 tabindex="-1">'+page+'</h1>'+(page==='Inventory'?'<div class="inventory-actions">'+btn('Add product','edit','add-product')+btn('Count stock','count','primary')+'</div>':'')+'</div>'+
  '<div id="content"></div><div id="owner-feedback" role="status"></div></section><dialog aria-labelledby="owner-dialog-title"></dialog></div>',{preserve:['#content','dialog','#owner-feedback']})
 if(testOnly){
   patchHTML($('aside'),'<h2>Saqina House</h2><small>OWNER SANDBOX</small>'+[0,6,2].map(i=>btn(pages[i],'nav:'+i,page===pages[i]?'active':'')).join('')+'<a href="#beauty">View shop ↗</a>')
   patchHTML($('.bar'),'Stripe sandbox · Test orders <button type="button" id="sandbox-exit">Sign out</button>')
   $('#sandbox-exit').onclick=async()=>{await api('logout');await render()}
 }else{
   patchHTML($('.bar'),'<a target="_blank" rel="noopener noreferrer" href="https://www.peekaa.asia/business#/bookings">Peekaa bookings ↗</a><button type="button" class="link" data-act="refresh-tracking">Refresh</button><button type="button" class="link" data-act="logout">Sign out</button>')
   const stocked=rows.some(p=>p.visible&&listedInStore(p)&&p.available>0&&p.price>0)
   const needsReview=orders.filter(o=>o.payment==='Pending'&&o.checkout_deadline&&Number(o.checkout_deadline)*1000<Date.now()).length
   const issues=[needsReview?'A payment confirmation is overdue. Compare pending orders with Stripe before releasing stock.':'',checkoutReady===false?'Online payments are off.':'',!stocked?'No priced, visible products have available stock.':'',...(typeof shopSettings?.checkout_open==='boolean'?policyIssues(shopSettings):[]),checkoutReady!==false&&shopSettings?.checkout_open===false?'Paid orders are paused in Settings.':''].filter(Boolean)
   if(issues.length&&['Overview','Inventory','Settings'].includes(page))$('.heading').insertAdjacentHTML('afterend','<div class="notice" role="status">'+'<div>'+issues.map(issue=>'<span>'+E(issue)+'</span>').join(' ')+'</div>'+(page==='Settings'?'':btn('Review settings','nav:5','link'))+'</div>')
 }
 const c=$('#content')
 if(page==='Inventory'){
 patchHTML(c,inventoryView({rows,query,category,filter,E,options}),{preserve:['#results']})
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
 else patchHTML(c,orderView(orderOptions()))
 }
 function modal(title,body,save,submit,side=false){
 const d=$('dialog')
 const feedback=$('#owner-feedback')
 if(feedback)feedback.textContent=''
 d.className=side?'side':''
 d.innerHTML='<form><div class="bar"><h2 id="owner-dialog-title">'+title+'</h2><button type="button" data-do="close" class="link" aria-label="Close">×</button></div><div class="fields">'+body+'<p role="alert" tabindex="-1"></p></div><div class="end">'+btn('Cancel','close')+'<button class="primary">'+save+'</button></div></form>'
 d.oninput=e=>{
  if(!e.target.form?.querySelector('[data-stale]'))d.querySelector('[role=alert]').textContent=''
 }
 d.oncancel=e=>{if(d.querySelector('form').inert)e.preventDefault()}
 d.onsubmit=async e=>{
  e.preventDefault();e.stopPropagation()
  const f=e.target,button=f.querySelector('.end button:last-child')
  if(f.inert||button.disabled||button.dataset.stale)return
  const values=Object.fromEntries(new FormData(f))
  f.inert=true
  button.disabled=true
  button.textContent='Saving…'
  const alert=f.querySelector('[role=alert]')
  alert.textContent=''
  try{
   const payload=await submit(values)
   if(!payload)return
   await api('workspace',payload)
   if(payload.kind==='Add'||(payload.kind==='Edit'&&payload.rows.length===1&&filter==='Hidden'&&payload.patch.visible)){
    // Find the newly added item even if the previous search excluded it.
    Object.assign(current,{category:'',query:payload.patch.name||stockById.get(payload.rows[0].id).name,filter:payload.patch.visible?tabs[0]:'Hidden',selecting:false})
    selected.clear()
   }
   d.close()
   if(feedback?.isConnected){
    feedback.textContent=({Order:'Order updated',Stock:'Stock saved',Count:'Counts saved',Add:'Product added',Edit:'Changes saved'})[payload.kind]||'Saved'
    clearTimeout(current.timer)
    current.timer=setTimeout(()=>feedback.textContent='',3800)
   }
   await render()
   if(payload.kind==='Add'&&$('#inventory-search'))$('#inventory-search').scrollIntoView({block:'center'})
  }catch(err){
   if(err.status===409&&f.onStockConflict&&err.message.startsWith('Stock changed.')){
    f.inert=false
    try{await f.onStockConflict()}
    catch{alert.textContent='Could not refresh stock. Try again before saving.'}
   }else if(err.status===409&&/Invalid change|Order changed/.test(err.message)){
    alert.innerHTML='<span>This record changed. Refresh and check it before saving again.</span>'+btn('Refresh now','reload')
    button.dataset.stale='true'
   }else alert.textContent=err.message
  }finally{
   f.inert=false
   button.disabled=!!button.dataset.stale||button.hidden
   button.textContent=save
   if(alert.textContent)alert.focus()
  }
 }
 if(!d.open)d.showModal()
 else d.querySelector('h2').scrollIntoView({block:'nearest'})
 return d.querySelector('form')
 }
 const input=(l,k,v='',type='text',extra='')=>`<label>${l}<input name="${k}" type="${type}" value="${E(String(v??''))}" ${extra}></label>`
 const select=(l,k,a,v)=>`<label>${l}<select name="${k}">${options(a,v)}</select></label>`
 const refs=a=>a.map(p=>({id:p.id,rev:p.revision}))
 function editor(p,bulk){
 const a=bulk?[...chosen]:p?[p]:[]
 if(bulk&&!a.length)return
 const x=p||{},creating=!p&&!bulk
 const days='min="0" max="365" inputmode="numeric"'+(bulk||p?.visible||x.min_days!=null?' required':'')
 const groups=[
 ['Delivery estimate',input('Minimum days','min_days',x.min_days,'number',days)+input('Maximum days','max_days',x.max_days,'number',days)+select('Count by','business',[['false','Calendar days'],['true','Business days']],String(x.business??false)),['min_days','max_days','business']],
 ['Category',select('Category','category_key',creating?[['','Choose a category'],...cats]:cats,x.cat),['category_key']],
 ['Selling price',input('Selling price (SGD)','price',x.price?x.price/100:'','number','min=".01" step=".01" '+(bulk?'required':'')),['price']],
 ['Fulfilment',select('Fulfilment type','preorder',[['true','Overseas pre-order'],['false','Ready stock']],String(x.preorder??false)),['preorder']],
 ['Visibility',select('Store visibility','visible',[['true','Visible'],['false','Hidden']],String(x.visible??false)),['visible']]]
 if(a.some(product=>productDelivery(product).fixed))groups.shift()
 const affected='<h4>Products affected</h4>'+a.map(r=>'<p>'+E(r.name)+' · '+E(r.sku)+'</p>').join('')
 const uploadField='<div class="note">'+photo(x)+'<label>Product photo<input type="file" accept="image/jpeg,image/png,image/webp"></label></div>'
 const fields=Object.fromEntries(groups.map(([label,html])=>[label,html]))
 const isExcluded=p&&!listedInStore(p)
 const basics=input('Product name','name',x.name,'text','required maxlength="300"')+
  '<div class="pair">'+fields['Selling price']+input('Size','size',x.size,'text','placeholder="30 ml"')+'</div>'+
  fields.Category+(p?'':input('Opening stock','openingStock',0,'number','min="0" max="99999" inputmode="numeric" required'))
 const delivery=fields['Delivery estimate']?'<fieldset class="pair"><legend>Delivery estimate</legend>'+fields['Delivery estimate']+'</fieldset>':
  '<p><span>Delivery ETA</span> · <span>'+E(productDelivery(x).eta)+'</span></p>'
 const extras='<details class="more-stock"><summary>Photo and product details</summary>'+uploadField+
  input('Variant','variant',x.variant)+
  '<label>Product details<textarea name="description" maxlength="3000">'+E(x.description||'')+'</textarea></label>'+
  (p?input('SKU','sku',x.sku,'text','readonly'):'')+'</details>'
 const single=basics+extras+(creating?'':'<div class="pair">'+fields.Fulfilment+input('Low-stock alert at','threshold',x.threshold??5,'number','min="0" required')+'</div>'+delivery+
  (isExcluded?'<p>This product is excluded from the storefront.</p>':fields.Visibility))
 const bulkFields='<div class="note">'+a.length+' products selected. Only checked fields will change. Existing orders keep their promises.</div>'+
  groups.map(([label,html],i)=>'<label><input type="checkbox" data-enable="'+i+'"> Update '+label+'</label><fieldset class="pair" disabled>'+html+'</fieldset>').join('')+affected
 let upload
 modal(bulk?'Bulk edit products':p?'Edit product':'Add product',(creating?'<p>Save as hidden first. You can list it later in Edit product.</p>':'')+
  (bulk?bulkFields:single),bulk?'Review changes':creating?'Save hidden product':'Save product',async f=>{
 const patch={}
 for(const [,,keys] of groups)for(const k of keys)if(f[k]!=null&&f[k]!=='')patch[k]=k==='category_key'?f[k]:k==='price'?Math.round(f[k]*100):['business','visible','preorder'].includes(k)?f[k]==='true':Number(f[k])
 if(!bulk&&p&&fields['Delivery estimate']&&(f.visible==='true'||f.min_days!==''||f.max_days!=='')&&
    (f.min_days===''||f.max_days===''))throw Error('Enter both delivery times before listing this product.')
 if(patch.min_days>patch.max_days)throw Error('Maximum must be at least the minimum.')
 if(!bulk&&p&&f.visible==='true'&&p.price==null&&f.price==='')throw Error('Set a selling price before listing this product.')
 if(bulk&&patch.visible&&a.some(r=>!listedInStore(r)))throw Error('This selection includes a product excluded from the storefront.')
 if(bulk&&patch.visible&&a.some(r=>!(patch.price||r.price)||(!productDelivery(r).fixed&&r.min_days==null&&patch.min_days==null)))throw Error('Set prices and delivery times before listing these products.')
 const payload={kind:p||bulk?'Edit':'Add',patch,rows:refs(a)}
 if(creating){
  if(!patch.category_key)throw Error('Choose a category.')
  payload.openingStock=+f.openingStock
  Object.assign(patch,{visible:false,preorder:false})
 }
 if(bulk){
 if(!Object.keys(patch).length)throw Error('Choose at least one field.')
 const labels={category_key:'Category',price:'Selling price',business:'Count by',min_days:'Minimum days',max_days:'Maximum days',preorder:'Fulfilment type',visible:'Store visibility'}
 const display=(k,v)=>k==='price'?money(v):({category_key:names[v],business:v?'Business days':'Calendar days',preorder:v?'Pre-order':'Ready stock',visible:v?'Visible':'Hidden'})[k]??v
 modal('Review changes',Object.entries(patch).map(([k,v])=>'<p><span>'+labels[k]+'</span> → <b>'+E(String(display(k,v)))+'</b></p>').join('')+affected,'Confirm changes',()=>payload)
 return
 }
 if(!f.name.trim())throw Error('Enter a name.')
 Object.assign(patch,{name:f.name.trim(),size:f.size,variant:f.variant,description:f.description,...(creating?{}:{threshold:+f.threshold})})
 if(upload)patch.upload=await upload
 if(p&&p.cat===patch.category_key)delete patch.category_key; if(p)for(const k of Object.keys(patch))if(p[k]===patch[k])delete patch[k]
 if(!Object.keys(patch).length)throw Error('No changes to save.')
 return payload
 },!bulk)
 if(creating)$('dialog [name=category_key]').required=true
 if(p&&fields['Delivery estimate']&&$('dialog [name=visible]')){
  const visibility=$('dialog [name=visible]')
  const requireDates=()=>{
   for(const key of ['min_days','max_days'])visibility.form.elements[key].required=visibility.value==='true'||p.min_days!=null
  }
  visibility.onchange=requireDates
  requireDates()
 }
 const file=$('dialog input[type=file]')
 if(file)file.onchange=()=>{
  const note=file.closest('.note')
  const alert=file.form.querySelector('[role=alert]')
  const preview=note.querySelector('img')
  if(x.photo)preview.src=x.photo
  else preview?.remove()
  if(!file.files.length){upload=null;return}
  const pending=upload=productPhoto(file.files[0]).then(url=>{
   if(pending===upload&&file.isConnected){
    if(!note.querySelector('img'))note.prepend(document.createElement('img'))
    note.querySelector('img').src=url
   }
   return url.split(',')[1]
  })
  pending.catch(e=>{
   if(pending!==upload||!file.isConnected)return
   alert.textContent=e.message
   file.value=''
   upload=null
   file.focus()
  })
 }
 }
 function revealResults(){
   const top=$('.inventory-tools').getBoundingClientRect().top
   const anchor=Number.parseFloat(getComputedStyle($('.inventory-tools')).top)||0
   if(top<=anchor+1)window.scrollTo({top:Math.max(0,$('#content').getBoundingClientRect().top+window.scrollY-anchor),behavior:'instant'})
 }
 root.oninput=e=>{
  if(e.target.id==='order-search'){orderQuery=current.orderQuery=e.target.value;patchHTML($('#order-list'),orderList(orderOptions()))}
  if(e.target.id==='inventory-search'){
   revealResults()
   query=current.query=e.target.value;chosen.clear();selected.clear();table()
  }
 }
 root.onchange=e=>{
 const t=e.target
 if(t.matches('#stock-extra select')){revealResults();category=current.category=t.value;chosen.clear();selected.clear();table()}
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
 if(cmd==='count'&&countable().length)return countSheet({products:countable(),modal,api,E,photo})
 if(cmd==='filters'){
  const panel=$('#stock-extra')
  panel.hidden=!panel.hidden
  b.setAttribute('aria-expanded',String(!panel.hidden))
  return
 }
 if(cmd==='select'){
  current.selecting=!current.selecting
  selected.clear();chosen.clear();table()
  return
 }
 if(cmd==='cell')return quickEdit(p,next)
 if(cmd==='close')return $('dialog').close()
 if(cmd==='reload'){
  $('dialog').close()
  return render()
 }
 if(cmd==='edit'||cmd==='bulk')return editor(p,cmd==='bulk')
 if(cmd==='test-stock'&&testOnly&&testStock)return modal('Add test stock',
  input('Units','qty',1,'number','required min="1" max="99"'),'Add units',
  f=>({kind:'Add test stock',qty:+f.qty,physical:testStock.physical}))
 if(cmd==='stock'&&p)return stockDialog({product:p,E,modal,input,photo,firstMode:next})
 if(cmd==='order')return orderDialog({o:groups[queue].find(x=>x.id===id),next,parcel,modal,input,E,money,stockById})
 if(cmd==='more'){
  const nav=$('aside')
  b.setAttribute('aria-expanded',String(nav.classList.toggle('expanded')))
  return
 }
 current.selecting=false
 chosen.clear();selected.clear()
 if(cmd!=='tab'){query='';category=''}
 if(cmd!=='queue')orderQuery=''
 filter=tabs[0];queue=testOnly?'Stripe test':'All'
 $('#owner-feedback').textContent=''
 if(cmd==='sale'){page=pages[2];draw();const entry=[...root.querySelectorAll('article')].find(a=>a.dataset.orderId===id);entry?.scrollIntoView({block:'center'});if(entry)entry.style.outline='2px solid #a26152';return}
 if(cmd==='nav')page=pages[id]
 if(cmd==='queue'){page=pages[2];queue=id}
 if(cmd==='cat'){page='Inventory';category=id}
 if(cmd==='tab'||cmd==='clear')revealResults()
 if(cmd==='tab')filter=tabs[id]
 if(cmd==='low'){page='Inventory';filter='Review'}
 draw()
 if(['nav','cat','low'].includes(cmd)){
  $('h1').focus({preventScroll:true})
  window.scrollTo({top:0,behavior:'instant'})
 }
 if(cmd==='clear')$('#inventory-search').focus({preventScroll:true})
 }
 draw()
}
