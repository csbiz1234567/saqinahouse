import {shopTab as sessionStorage,shopLocal as localStorage} from './shop-storage.js';
import {bagPage,splitBag,rememberMethod,decideMethod,updateDelivery,quantityControls as liveControls,enquiryItem,quantityLimit,deliveryError} from './shopping-bag.js';
import {acceptsOrders,fulfilmentMethods} from './checkout-policy.js';
import {formatSingaporeAddress} from './singapore-address.js';
import {bindPostalAutofill} from './postal-autofill.js';
import {listedInStore} from './storefront-visibility.js';
import {customerHelp,bagHelp} from './customer-help.js';
import {promotions} from './promotions.js';
import {setupLanguage,searchTerms} from './language.js';
import {scrollToSection} from './section-scroll.js';
import {guideClick} from './facial-guide.js';
import {isFacial,facialView,updateFinder,requests,requestSummary,setRequest} from './facials.js';
import {facialPrompt,offerMeter} from './facial-offer.js';
import {productOffer,merchandiseTotal,unitPrice} from './member-pricing.js';
import {memberPanel,orderCard,accountView,ordersView,signInView} from './customer-view.js';
import {deliveryProgress,deliveryEstimate,trackingRoute} from './order-progress.js';
import {deliveryWindow,productDelivery} from './fulfilment.js';
import {patchHTML} from './patch-html.js';
import {currentReward,eligibleBenefits,voucherTotals,testOilPrice} from './voucher-terms.js';
// Retire bearer receipt links: tracking now requires the purchaser's Peekaa login.
function captureReceipt(){
 const match=location.hash.match(/^#test-order\/([a-f0-9-]{36})\?receipt=/);
 if(match)history.replaceState(history.state,'','#test-order/'+match[1]);
 sessionStorage.removeItem('saqina-receipt');
}
captureReceipt();
const voucherKey='saqina-applied-test-voucher';
import {workspace} from './owner.js';
import {member as peekaaMember, verified as peekaaVerified, invalidateMember, loadRewards, finishReturn, returnProblem, readMember, openPeekaa, signOutMember} from './peekaa-member.js';
import './product-hover.js';
import { opening, warmFilm } from './lumiere-opening.js';
import {productCategories, categoryOf, matchesCategory} from './product-categories.js';
import {managedCatalog} from './managed-catalog.js';
import {checkoutDraft} from './checkout-draft.js';
import {testPurchase,refundPurchase,remaining} from './test-rewards.js';
import {createClient} from '@supabase/supabase-js';
const $=s=>document.querySelector(s), main=$('#main');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'S$'+(n/100).toFixed(2);
const displayPrice=p=>p.price ?? p.catalogPrice;
const listedPrice=p=>displayPrice(p)==null?'Price pending':money(displayPrice(p));
// The public catalogue needs no session. Start it alongside configuration.
// A shared sign-in link always starts a fresh challenge on the shop origin.
const sharedSignIn=location.hash==='#saqina-sign-in';
setupLanguage();
if(sharedSignIn)history.replaceState(null,'','/#account');
document.addEventListener('saqina-language',()=>{if(isFacial(location.hash))updateFinder(false)});
async function publicRead(action){
 for(let n=0;n<2;n++)try{
  const r=await fetch('/api/shop?action='+action,{cache:'no-store',signal:AbortSignal.timeout(9000)});
  if(r.ok)return await r.json();
  if(r.status<500)return null
 }catch{}
 return null
}
const configRequest=publicRead('config');
const returnRequest=finishReturn();
const landing = ['', '#shop', '#beauty'].includes(location.hash);
let firstCatalog = !sharedSignIn && (landing || location.hash==='#bag' || location.hash==='#account' || location.hash==='#orders') ? publicRead('catalog') : null;
const returned=await returnRequest;
let firstMember = sharedSignIn||returned ? readMember(true) : landing ? readMember() : null;
if (landing) warmFilm();
const demoKey='saqina-preview-v1', cfg=await configRequest;
if(!cfg||(!cfg.live&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname))){
 document.getElementById('main').innerHTML='<h1>The shop is temporarily unavailable</h1><p>Please refresh shortly. If you already paid, check My orders before trying again.</p><a href="https://peekaa.asia/app#/b/saqina-house">Book an appointment</a>';
 const refresh=document.createElement('button');refresh.textContent='Try again';refresh.onclick=()=>location.reload();
 document.getElementById('main').prepend(refresh);
}else{
const sandbox=cfg.localCheckout===true && !cfg.live;
const live=cfg.live, auth=live?createClient(cfg.url,cfg.key):null;
const seed={settings:{rate:500,pickup:'Sample pickup point, Singapore',returns:'Sample policy. Request a return from the shop owner before bringing an item back.',promo:'',discount:0},products:[
 {id:'powder',name:'Loose Setting Powder',price:2400,photo:'/powder-canister.png'},
 {id:'palette',name:'Eyeshadow Palette',price:3200,photo:'/eyeshadow-palette-with-mirror.png'},
 {id:'lipstick',name:'Satin Red Lipstick',price:1800,photo:'/red-lipstick.png'},
 {id:'mascara',name:'Lash Princess Mascara',price:1600,photo:'/essence-mascara-lash-princess.png'}
].map(p=>({...p,available:24,eta:'4–6 weeks'})),orders:[]};
let canOpenCheckout=false;
let state,session,admin,orders,bag,noticeTimer,ownerTestOrders=[],syncQueue=[],shopperOrders=[],shopperOrdersError=false;
const demoPurchases=cfg.voucherTest&&['127.0.0.1','localhost','[::1]'].includes(location.hostname);
const storageNotice='Allow site storage before continuing to payment. Your bag is available on this page.';
const canReturn=()=>sessionStorage.writable()&&localStorage.writable();
const bagKey=()=> 'saqina-bag-'+(live?'live':'sample');
function readBag(){
 try{
  const value=JSON.parse(localStorage.getItem(bagKey()));
  if(value&&typeof value==='object'&&!Array.isArray(value))return Object.fromEntries(Object.entries(value).filter(([id,qty])=>(id!==testItem.id||demoPurchases)&&Number.isInteger(qty)&&qty>=1&&qty<=99));
 }catch{}
 return {};
}
const message=t=>{clearTimeout(noticeTimer);$('#status').textContent=t;noticeTimer=setTimeout(()=>$('#status').textContent='',4700)};
async function api(action,body){const r=await fetch('/api/shop?action='+action,{method:body?'POST':'GET',signal:AbortSignal.timeout(action==='checkout'?30000:20000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+(session?.access_token||'')},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok){if(r.status===401&&['customer-orders','customer-subscribe','checkout','resume-checkout'].includes(action))invalidateMember();throw Object.assign(Error(data.error),{status:r.status})}return data}
const persist=()=>{if(!bag[testItem.id])sessionStorage.removeItem(voucherKey);if(!live)localStorage.setItem(demoKey,JSON.stringify(state));localStorage.setItem(bagKey(),JSON.stringify(bag));if(!localStorage.writable())message('Your browser can keep this bag only on this page.')};
const stages=o=>['Pre-order confirmed','Ordered overseas','In transit to Singapore','Arrived in Singapore',o.method==='Pickup'?'Ready for pickup':'Out for delivery','Completed'];
const input=(label,name,value='',attrs='')=>'<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
const button=(label,action,id='')=>'<button type="button" data-act="'+action+'" data-id="'+esc(id)+'">'+label+'</button>';
const btn=(text,href)=>'<a class="btn" href="#'+href+'">'+text+'</a>';
const items=()=>state.products.filter(p=>bag[p.id]>0);
let currentMember=null,memberName='',checkoutIdentity;
function productStepper(p){
 const limit=quantityLimit(p,offlineCheckout),qty=bag[p.id]||0;
 return `<span class="product-stepper" data-product-stepper="${esc(p.id)}" data-limit="${limit}" ${qty?'':'hidden'}>
  <button type="button" data-act="minus" data-id="${esc(p.id)}" aria-label="Decrease quantity of ${esc(p.name)}">−</button>
  <output aria-label="Quantity in bag">${qty}</output>
  <button type="button" data-act="add" data-id="${esc(p.id)}" aria-label="Increase quantity of ${esc(p.name)}" ${qty>=limit?'disabled':''}>+</button></span>`;
}
// Saving an item never reserves stock. The checkout also checks live quantities.
let offlineCheckout=live&&cfg.checkoutReady===false;
const savedOnly=p=>enquiryItem(p,offlineCheckout);
const portions=()=>splitBag(items(),bag,offlineCheckout);
const payable=()=>live?portions().ready:items().map(p=>({...p,qty:bag[p.id]}));
const inquiryOnly=()=>live&&(offlineCheckout||!state.products.some(p=>p.id!==testItem.id&&!savedOnly(p)));
const availabilityNote=()=>inquiryOnly()?'<aside class="availability-note"><strong>Online ordering is paused</strong><span>Save products to your bag, then send your list on WhatsApp to check availability.</span></aside>':'';
const pendingItem=p=>savedOnly(p)||bag[p.id]>p.available;
const availability=p=>p.catalogOnly?'Coming soon':offlineCheckout&&p.available>0?'Ask about availability':savedOnly(p)?(p.preorder===false?'Out of stock':'Pre-orders closed'):bag[p.id]>p.available?'Only '+p.available+' available':productDelivery(p).eta;
const addButton=p=>button(savedOnly(p)?'Save to bag':'Add to bag','add',p.id);
const currentOffer=()=>productOffer(state.settings,live&&customerSignedIn()?peekaaMember.wallet:null);
function productPrice(p){
 if(p.catalogOnly)return listedPrice(p);
 const offer=currentOffer();
 return offer.percent?'<del>'+money(p.price)+'</del> '+money(unitPrice(p.price,offer))+' <em>'+offer.percent+'% off'+(offer.vip?' · VIP':'')+'</em>':money(p.price);
}
const bagPrice=p=>currentOffer().percent&&!p.catalogOnly?money(unitPrice(p.price,currentOffer())):listedPrice(p);
const productUrl=p=>'#product/'+encodeURIComponent(p.id);
function facialStore(){
 return facialView(id=>{
   const p=state.products.find(item=>item.id===id);
   if(!p)return '';
   return `<div class="facial-pair"><small>Skincare to explore</small>
     <a href="${productUrl(p)}">${esc(p.name)}</a> · ${productPrice(p)}
     ${savedOnly(p)?'<p>'+esc(availability(p))+' · Save for later only.</p>':''}
     ${addButton(p)}</div>`;
 },id=>{
   const p=state.products.find(item=>item.id===id);
   if(!p)return null;
   return {details:`<a href="${productUrl(p)}">${esc(p.name)}</a>
     <span>${productPrice(p)}${savedOnly(p)?' · '+esc(availability(p)):''}</span>`,action:addButton(p)};
 });
}
function productDetail(id){
 const p=state.products.find(item=>item.id===id);
 if(!p)return '<h1>Product unavailable</h1>'+btn('Browse beauty products','beauty');
 return `<a href="#beauty">Beauty Products</a><article class="product-detail"><div>${p.photo?'<product-hover><span><img src="'+esc(p.photo)+'" alt="'+esc(p.name)+'"></span></product-hover>':''}</div><div><strong>Saqina House</strong><h1>${esc(p.name)}</h1><p>${esc([p.size,p.variant,p.description].filter(Boolean).join(' · '))}</p><p class="price">${productPrice(p)}</p>${p.catalogOnly?'<p>'+esc([p.brand,p.size].filter(Boolean).join(' · '))+'</p><p>From the November 2026 collection. Product details and availability are being confirmed.</p>':''}<p>${esc(availability(p))}${savedOnly(p)?' · Save for later. Checkout is unavailable.':' · '+p.available+' available'}</p>${facialPrompt(p)}${addButton(p)}${customerHelp(p.name)}</div></article>`;
}
const savedKey=live?'saqina-saved-live':'saqina-saved-preview';
const savedIds=()=>{
 try{const ids=JSON.parse(localStorage.getItem(savedKey));return Array.isArray(ids)?ids:[]}catch{return []}
};
function products(list=state.products){
 const saved=savedIds();

 return '<div class="shelf">'+list.map(p=>`<article class="sku">
 <button type="button" class="save-product" data-act="save" data-id="${esc(p.id)}" aria-label="Save ${esc(p.name)} to Wish List" aria-pressed="${saved.includes(p.id)}">${saved.includes(p.id)?'♥':'♡'}</button><button type="button" class="packshot" data-id="${esc(p.id)}" data-act="add" aria-label="${savedOnly(p)?'Save':'Add'} ${esc(p.name)} to bag" >${p.photo?'<product-hover><span><img loading="lazy" src="'+esc(p.id==='sqn-cell-repair'&&p.photo==='/cell-repair-editorial.webp'?'/cell-repair-card.webp':p.photo)+'" alt=""></span></product-hover>':''}</button>${productStepper(p)}
 <strong>${esc(p.brand||'Saqina House')}</strong><h3><a href="${productUrl(p)}">${esc(p.name)}</a></h3>
 <div class="price">${productPrice(p)}</div>
 <small>${p.catalogOnly?esc([p.category,p.size].filter(Boolean).join(' · ')):(savedOnly(p)?esc(p.size||p.category||''):p.preorder===false?'Ready stock':'Pre-order')}</small>
 <small>${esc(availability(p))}</small>
 ${addButton(p)}</article>`).join('')+'</div>';
}
function productList(route){
 const saved=route==='wishlist',query=saved?'':decodeURIComponent(route.slice(7));
 const list=state.products.filter(p=>p.id!==testItem.id).filter(p=>saved?savedIds().includes(p.id):(p.catalogOnly||live)&&searchTerms(p,productCategories.find(c=>c[0]===categoryOf(p))?.[1]).includes(query.toLowerCase()));
 const tea=!saved && query.trim() && ['fu tea','fuzhuan','fu brick tea','dark tea','wellness','养生','茯茶','茯砖茶','黑茶'].some(term=>term.includes(query.trim().toLowerCase()));
 const teaLink=tea?'<a class="tea-result" href="/fu-tea"><img src="/fu-tea.jpg" alt=""><span>Fu Tea</span> ↗</a>':'';
 return '<h1>'+(saved?'Wish List':'Search results')+'</h1>'+(saved?'':'<p>Results for “'+esc(query)+'”</p>')+teaLink+(list.length?products(list):tea?'':'<p>'+(saved?'Your wish list is empty.':'No matching products.')+'</p>'+btn('Browse beauty products','beauty'));
}
// Keep the same hero above filtered results so category links have a stable destination.
const collectionRoute=hash=>hash==='#beauty'||hash==='#collection'||hash.startsWith('#category/');
let pendingNavigation=null, browsePosition=null;
// Once products are in view, keep the floating chat button off the right-hand
// cards. With a non-empty bag it has a dedicated place beside the shortcut.
const shelfObserver=new IntersectionObserver(entries=>{
 for(const entry of entries){
  if(entry.target.isConnected)document.body.classList.toggle('shelf-visible',entry.isIntersecting);
 }
});
function revealDestination(){
 const hash=location.hash;
 shelfObserver.disconnect();
 const shelf=main.querySelector('.shelf');
 if(shelf)shelfObserver.observe(shelf);
 else document.body.classList.remove('shelf-visible');
 const active=main.querySelector('.collection-filters [aria-current]');
 if(active)requestAnimationFrame(()=>{
  const filters=active.parentElement;
  if(!active.isConnected||filters.scrollWidth<=filters.clientWidth)return;
  const item=active.getBoundingClientRect(),area=filters.getBoundingClientRect();
  if(item.left<area.left||item.right>area.right)
   filters.scrollLeft+=item.left-area.left-(area.width-item.width)/2;
 });
 if(browsePosition&&hash!=='#bag'){
  const {route,id,top}=browsePosition;
  browsePosition=null;
  if(route===hash){
   const card=main.querySelector('.sku .packshot[data-id="'+CSS.escape(id)+'"]')?.closest('.sku');
   if(card){
    pendingNavigation=null;
    // Measure after the language observer has updated the translated rows.
    requestAnimationFrame(()=>{
     if(card.isConnected&&location.hash===route)
      window.scrollBy({top:card.getBoundingClientRect().top-top,behavior:'instant'});
    });
    return;
   }
  }
 }
 if(pendingNavigation!==hash)return;
 pendingNavigation=null;
 if(hash==='#bag'||hash==='#orders')window.scrollTo({top:0,behavior:'instant'});
 else if(isFacial(hash))updateFinder(true);
 else if(collectionRoute(hash))scrollToSection(main.querySelector('#collection'));
 else if(hash==='#shop')scrollToSection(document.body);
 else scrollToSection(main);
}
function shop(){
 const discount=currentOffer().percent;
 const key=location.hash.startsWith('#category/')?decodeURIComponent(location.hash.slice(10)):'all';
 const heading=key==='professional'?'Professional care':productCategories.find(c=>c[0]===key)?.[1]||'Products';
 const catalogue=state.products.filter(p=>p.id!==testItem.id&&(p.catalogOnly||live));
 const list=catalogue.filter(p=>matchesCategory(p,key));
 // Fu Tea is an enquiry-only listing until packs, prices and stock are confirmed.
 const teaCard=`<a class="wellness-card" href="/fu-tea">
   <img src="/fu-tea.jpg" alt=""><div><small>Wellness</small><h2>Fu Tea</h2>
   <p>Fermented dark tea from Hunan, China</p><p>Tea bags and tea bricks</p>
   <span>Explore Fu Tea →</span></div></a>`;
 const filters='<nav class="collection-filters" aria-label="Filter products">'+[...productCategories,['professional','Professional care']].map(([id,label])=>'<a href="'+(id==='all'?'#beauty':'#category/'+id)+'"'+(key===id?' aria-current="page"':'')+'>'+label+' <span>'+(catalogue.filter(p=>matchesCategory(p,id)).length+Number(id==='wellness'||id==='all'))+'</span></a>').join('')+'</nav>';
 const banner=`<section class="campaign"><div><small>${discount?'SAQINA HOUSE PROMOTION':'PEEKAA MEMBER BENEFITS'}</small>
 <h2>${discount?esc(currentOffer().vip?'Saqina VIP pricing':state.settings.promo||'Beauty offers'):'Beauty rewards'}</h2>
 <p>${discount?discount+'% off the collection':'Earn rewards on eligible beauty orders.'}</p><a href="#beauty">Shop beauty</a></div>
 <img src="/youxi-4-19.png" alt="YOUXI serum"></section>`;
 if(key==='wellness')return `<section class="collection" id="collection"><div class="intro"><h1>Wellness</h1></div>${filters}${teaCard}${list.length?products(list):''}</section>`;
 if(location.hash==='#promotions')return promotions()+(discount?banner:'');
 return (state.products.some(p=>p.id==='sqn-cell-repair')?opening():'')+`<section class="collection" id="collection"><div class="intro"><h1>${heading}</h1><p>${list.length+Number(key==='all')} products</p>${inquiryOnly()?'':'<p>Explore the pre-order collection.</p>'}</div>${availabilityNote()}
 ${key==='all'?'<a class="facial-banner" href="#facials"><img src="/facial-ritual.jpg" alt=""><span>Facial treatments from S$98<small>Find my facial →</small></span></a>':''}
 ${filters}${key==='all'?teaCard:''}${(state.products.length?(list.length?products(list):'<p>No products in this category yet.</p>'):'<p>The first collection is on its way.</p>')}</section>`+banner+customerHelp();
}
function quantityControls(p){
 if(live)return liveControls(p,bag[p.id],offlineCheckout);
 const control=(label,action,description)=>'<button type="button" data-act="'+action+'" data-id="'+esc(p.id)+'" aria-label="'+description+' '+esc(p.name)+'">'+label+'</button>';
 return '<span class="bag-quantity">'+control('−','minus','Decrease quantity of')+' '+bag[p.id]+' '+control('+','add','Increase quantity of')+'</span>';
}
// Build this with the bundle so a returning shopper with cached HTML gets it too.
const smallScreen=matchMedia('(max-width: 940px), (pointer: coarse)');
const shortcut=document.createElement('div');
shortcut.id='bag-shortcut';
shortcut.hidden=true;
shortcut.setAttribute('aria-live','polite');
shortcut.setAttribute('aria-atomic','true');
shortcut.innerHTML='<span id="bag-feedback"></span>'+
 '<a href="#bag"><span>View bag</span><b></b><span aria-hidden="true">→</span></a>';
document.body.append(shortcut);
function paintMiniBag(){
 document.querySelectorAll('[data-product-stepper]').forEach(control=>{
   const quantity=bag[control.dataset.productStepper]||0;
   control.hidden=!quantity;
   control.querySelector('[data-act=add]').disabled=quantity>=Number(control.dataset.limit);
   const output=control.querySelector('output');
   if(output.textContent!==String(quantity))output.textContent=quantity;
 });
 const lines=items(), count=requests().length+lines.reduce((sum,p)=>sum+bag[p.id],0);
 const {ready,saved}=portions();
 const buyable=live&&ready.length&&!bag[testItem.id];
 const reward=buyable?offerMeter(ready,bag,currentOffer(),money):'';
 const extras=live?'<details class="bag-extras" data-key="bag-extras"><summary>'+(reward?'Offers and help':'Delivery &amp; pickup')+'</summary>'+reward+customerHelp()+'</details>':'';
 $('#count').textContent=count;$('#count').hidden=!count;
 $('#bag-toggle').setAttribute('aria-label','Shopping bag, '+count+(count===1?' item':' items'));
 shortcut.hidden=!live||!count;
 shortcut.querySelector('b').textContent=count;
 const label=buyable?money(merchandiseTotal(ready,currentOffer())):lines.length?'Saved for later':'Facial requests';
 $('#bag-feedback').textContent=label;
 patchHTML($('#mini-bag'),'<div class="bag-heading"><strong><span>Bag</span>'+(count?' ('+count+')':'')+'</strong><button type="button" data-close aria-label="Close bag">×</button></div>'+
 '<div class="bag-content">'+requestSummary()+(lines.length?'<div class="bag-lines">'+lines.map(p=>`<article class="bag-line" data-product-id="${esc(p.id)}">${p.photo?'<img src="'+esc(p.photo)+'" alt="">':'<span></span>'}
 <div><strong>${esc(p.brand||'Saqina House')}</strong><span>${esc(p.name)}</span>${pendingItem(p)?'<small style="display:block;color:#834c40">'+esc(availability(p))+'</small>':''}${!p.catalogOnly && displayPrice(p)!=null?'<small>'+bagPrice(p)+' each</small>':''}</div>
 <div class="line-end">${live&&pendingItem(p)?'<span class="held-price">Saved for later</span>':'<strong>'+(p.catalogOnly?listedPrice(p):money(unitPrice(p.price,currentOffer())*bag[p.id]))+'</strong>'}${quantityControls(p)}
 <button class="remove" data-act="remove" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}"><i aria-hidden="true"></i></button></div></article>`).join('')+'</div>'+
 (live?(saved.length&&buyable?'<small class="partial-bag">Unavailable items will stay in your bag.</small>':''):offerMeter(lines,bag,currentOffer(),money)+customerHelp())+extras:'')+
 (count?'':'<p class="empty">Your bag is empty.</p>')+'</div>'+
 (count?'<div class="bag-summary">'+(!lines.length||live&&!buyable?'<a class="view-bag" href="#bag">Review bag</a>':'<strong>Subtotal'+(currentOffer().vip?' · VIP 20% off':state.settings.discount?' after discount':'')+'</strong><strong>'+(lines.some(p=>p.catalogOnly)&&!buyable?'Pending availability':money(total('Pickup')))+'</strong><a class="view-bag" href="#bag">'+(buyable?'Go to checkout':'View Bag')+'</a>')+'</div>':''));
}
function updateWhileBrowsing(event,trigger){
 if(!live||!smallScreen.matches)return openBag(true,event.detail===0?trigger:null);
 const card=trigger.closest('.sku');
 paintMiniBag();
 // Only move the page if the new shortcut would cover the control just tapped.
 if(trigger.matches('.packshot'))return;
 const action=card?card.querySelector('.product-stepper:not([hidden])'):trigger;
 if(action&&shortcut.offsetHeight){
  const overlap=action.getBoundingClientRect().bottom+6-shortcut.getBoundingClientRect().top;
  if(overlap>0)window.scrollBy({top:overlap,behavior:'instant'});
 }
 if(card&&event.detail===0&&(trigger.disabled||!trigger.getClientRects().length)){
  // Keep focus in the same action row when the first or last unit changes.
  const next=card.querySelector('.product-stepper:not([hidden]) [data-act=add]:enabled')||
    card.querySelector('.product-stepper:not([hidden]) [data-act=minus]')||
    card.querySelector(':scope > button[data-act=add]:not(.packshot)');
  next.focus({preventScroll:true});
 }
}
let bagOpener;
function openBag(open,trigger){
 $('#mini-bag').hidden=!open;$('#bag-toggle').setAttribute('aria-expanded',String(open));
 if(open&&trigger&&!trigger.closest('#mini-bag'))bagOpener=trigger;
 if(open){paintMiniBag();$('#mini-bag').classList.toggle('floating',$('#bag-toggle').getBoundingClientRect().bottom<=0);
  if(trigger&&!trigger.closest('#mini-bag'))$('#mini-bag [data-close]')?.focus({preventScroll:true});
 }
}
function restoreBagFocus(){
 openBag(false);
 (bagOpener?.isConnected?bagOpener:$('#bag-toggle')).focus({preventScroll:true});
 bagOpener=null;
}
$('#bag-toggle').onclick=e=>{if(state&&bag)openBag($('#mini-bag').hidden,e.detail===0?e.currentTarget:null)};
document.addEventListener('click',e=>{if(e.target.closest('#mini-bag [data-close]')&&e.detail===0)return restoreBagFocus();if(!e.target.closest('#member-dialog')&&(!e.target.closest('.utility')||e.target.closest('[data-close],.view-bag')))openBag(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#member-dialog').open&&!$('#mini-bag').hidden){restoreBagFocus()}});
function total(method){return merchandiseTotal(payable(),currentOffer())+(method==='Delivery'?state.settings.rate:0)}
const memberDialog=$('#member-dialog');
const peekaaOrigin='http://127.0.0.1:4330';
let modalTrigger,verifier;
async function showMemberDialog(trigger){
 if(memberDialog.open)return;
 modalTrigger=trigger;
 $('#popup-error').textContent='';
 memberDialog.showModal();
 const attempt=verifier=crypto.randomUUID()+crypto.randomUUID();
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(attempt));
 if(!memberDialog.open||attempt!==verifier)return;
 const challenge=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 const frame=document.createElement('iframe');frame.title='Peekaa member sign-in';frame.src=peekaaOrigin+'/?challenge='+challenge+'#/customer';
 $('#popup-fields').replaceChildren(frame);
}
memberDialog.addEventListener('close',()=>{
 verifier=null;$('#popup-fields').replaceChildren();
 if(modalTrigger?.isConnected)modalTrigger.focus({preventScroll:true});
});
window.addEventListener('message',async event=>{
 if(!memberDialog.open||event.origin!==peekaaOrigin||event.source!==$('#popup-fields iframe')?.contentWindow)return;
 if(event.data?.type==='peekaa-close'){memberDialog.close();return}
 if(event.data?.type!=='peekaa-signed-in'||!verifier)return;
 try{
  const member=await peekaa('exchange',{code:event.data.code,verifier});
  currentMember=member.id;await saveDraft({path:'member'});
  paintAccount();
  const choice=$('#checkout fieldset');if(choice)choice.outerHTML=checkoutChoice();
  memberDialog.close();
  if(['#account','#orders'].includes(location.hash))await render();
  message('Signed in to Peekaa');
 }catch(e){$('#popup-error').textContent=e.message}
});
$('#member-close').onclick=()=>memberDialog.close();
memberDialog.addEventListener('click',e=>{
 if(e.target!==memberDialog)return;
 const box=memberDialog.getBoundingClientRect();
 if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)memberDialog.close();
});
const draft=sandbox?checkoutDraft(peekaa):null;
let draftLoaded=false;
const customerSignedIn=()=>live?Boolean(peekaaVerified&&peekaaMember):Boolean(sandbox&&currentMember);
function checkoutGate(){
 if(live)return '<div id="peekaa-checkout-gate"><button class="checkout-next" type="button" data-act="peekaa-shop-login">Sign in to check out</button><small>Sign in or create a Peekaa account. Your bag will be here when you return.</small></div>';
 return '<section class="panel" id="peekaa-checkout-gate"><h2>Sign in to continue</h2><p>Use your Peekaa account to buy and track your orders. Your bag is saved while you sign in.</p>'+button('Sign in or create a Peekaa account',live?'peekaa-shop-login':'handoff')+'</section>'}
function checkoutChoice(){
 if(!sandbox)return '';
 return currentMember?'<input type="hidden" name="path" value="member"><p>Checkout with your Peekaa account.</p>':checkoutGate();
}
let latestSave=0;
async function saveDraft(changes={}){
 if(!sandbox)return;
 const sequence=++latestSave;const el=$('#draft-status');if(el)el.textContent='Saving checkout…';
 try{await draft.save(bag,changes);if(el&&sequence===latestSave)el.textContent='Checkout saved'}
 catch(error){if(el)el.textContent=error.message;throw error}
}
async function peekaa(action,body){
 const r=await fetch('/api/peekaa?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:true});
 const data=await r.json();if(!r.ok){if(r.status===401&&['customer-orders','customer-subscribe','checkout'].includes(action))invalidateMember();throw Object.assign(Error(data.error),{status:r.status})}return data;
}
function testReceipt(o,ownerView){
 if(!sandbox||!o.purchase)return '';
 const p=o.purchase, net=remaining(p);
 const refunded=p.total-net.merchandise-net.delivery;
 const member=p.memberId?esc(state.profiles?.[p.memberId] || "Peekaa member"):'Guest';
 return '<h3>Test payment · '+member+'</h3><p>Refunded '+money(refunded)+' · Retained '+money(p.total-refunded)+'</p>'+
 (p.memberId?(p.peekaa?'<p>Peekaa wallet after transaction · '+esc(p.peekaa.balance)+' points</p>':'<p>Earlier simulated wallet</p>'):'<p>Guest checkout · No rewards</p>')+
 (ownerView&&net.merchandise+net.delivery>0?'<form data-refund="'+esc(o.id)+'"><label>Merchandise refund (SGD)<input name="merchandise" type="number" min="0" max="'+net.merchandise/100+'" step=".01" value="0" required></label><label>Delivery refund (SGD)<input name="delivery" type="number" min="0" max="'+net.delivery/100+'" step=".01" value="0" required></label><button>Apply test refund</button> <button name="full" formnovalidate>Refund remaining total</button></form>':'');
}
let sandboxOrders=[], sandboxReadError=false,receiptTimer;
function scheduleTracking(delay=15000){
 clearTimeout(receiptTimer);
 receiptTimer=setTimeout(()=>{receiptTimer=null;if(!trackingRoute(location.hash))return;if(document.hidden)return scheduleTracking(delay);render()},delay);
}
const checkingKey='saqina-checking-order';
let returnState=null;
if(location.hash==='#orders'){
 const url=new URL(location.href),outcome=url.searchParams.get('checkout');
 if(['success','cancel'].includes(outcome)){
  returnState={id:sessionStorage.getItem('saqina-pending-order'),outcome};
  if(outcome==='success'&&returnState.id)sessionStorage.setItem(checkingKey,returnState.id);
  else sessionStorage.removeItem(checkingKey);
  url.searchParams.delete('checkout');
  history.replaceState(history.state,'',url);
 }
}
function customerOrders(){
 if(!live)return '<h1>My orders</h1>'+orderList(false);
 if(!customerSignedIn())return signInView(true);
 return ordersView(shopperOrders,shopperOrdersError,cfg.vapid&&peekaaVerified,returnState);
}
const testItem={id:'sqn-test-oil',name:'SQN face oil · sandbox item',price:testOilPrice,available:99,photo:'/cell-repair-card.webp',brand:'SQN Beauty Expert',eta:'Test checkout',size:'30 ml'};
function voucherOptions(){
 return eligibleBenefits(peekaaMember?.wallet).filter(v=>!sandboxOrders.some(o=>
   o.state==='paid' && o.voucher===v.id && o.period===(v.expires||'ever')));
}
function voucherRef(v){
 return JSON.stringify([peekaaMember.id,v.id,v.expires,v.percent]);
}
function appliedVoucher(){
 const saved=sessionStorage.getItem(voucherKey);
 return voucherOptions().find(v=>voucherRef(v)===saved);
}
function testVoucherForm(){
 if(!customerSignedIn()||!peekaaMember?.wallet?.joined || peekaaMember.wallet.unavailable)return '';
 if(sandboxReadError)return '<p>Test wallet unavailable. Refresh to try again.</p>';
 const applied=appliedVoucher();
 if(!applied){
   sessionStorage.removeItem(voucherKey);
   const vouchers=voucherOptions();
   if(!vouchers.length)return '<p>No voucher is eligible for this Stripe test checkout.</p>'+btn('View my test orders','orders');
   const choices=vouchers.map(v=>'<option value="'+esc(v.id)+'">'+esc(v.label)+'</option>').join('');
   return '<form id="test-voucher" class="panel"><label>Eligible Peekaa vouchers<select required name="voucher"><option value="">Choose your voucher</option>'+choices+'</select></label><button>Apply voucher</button></form>';
 }
 const {discount,total}=voucherTotals(bag[testItem.id],applied);
 return `<form id="test-voucher" class="panel" data-total="${total}" data-applied="${esc(applied.id)}">
   <p>${esc(applied.label)} · −${money(discount)}</p>
   ${button('Remove voucher','remove-voucher')}
   <p><strong>Total due · ${money(total)}</strong></p>
   <button>Continue to Stripe test checkout</button>
 </form>`;
}
function sandboxReceipt(o){
 const payment=({paid:'Paid',pending:'Awaiting payment confirmation',expired:'Expired'})[o.state];
 const voucher=({paid:o.peekaa_used_at?'Used · Peekaa test wallet':'Applied · awaiting Peekaa confirmation',pending:'Reserved · not used',expired:'Released · not used'})[o.state];
 return orderCard({...o,payment,items:[{name:'SQN face oil',qty:o.qty,photo:testItem.photo}]})+
  '<p>Subtotal '+money(o.subtotal)+' · '+esc(o.label)+' −'+money(o.subtotal-o.total)+'</p><p>Test voucher · '+esc(voucher)+'</p>';
}
function sandboxBag(){
 return '<section class="panel"><h2>Stripe test checkout</h2><p>Sandbox items only. The designated demo account uses the selected 10%, 15% or 20% voucher from its actual Peekaa wallet on successful payment. Other accounts keep their live rewards.</p><p>'+esc(testItem.name)+' · S$20.00</p>'+button('−','minus',testItem.id)+' '+bag[testItem.id]+' '+button('+','add',testItem.id)+'<p>Subtotal · '+money(testItem.price*bag[testItem.id])+'</p>'+testVoucherForm()+'</section>'+ (items().some(p=>p.id!==testItem.id)?'<p>Your other items are saved in this bag for a separate checkout.</p>':'');
}
function refreshBag(){
 const before=$('#checkout');
 const keep=live?['#delivery-fields']:items().length?['#checkout']:[];
 patchHTML(main,cart(),{preserve:keep});
 if(live||!$('#destination')?.children.length)fulfil();
 else if(before&&$('#checkout'))updateTotal($('#checkout').elements.namedItem('method').value);
 paintMiniBag()
}
function cart(){
 if(live){
  if(demoPurchases&&bag[testItem.id])return sandboxBag();
  const identity=customerSignedIn()?peekaaMember:null;
  if(checkoutIdentity!==identity?.id)$('#delivery-fields')?.remove();
  checkoutIdentity=identity?.id;
  return bagPage({...portions(),bag,settings:state.settings,member:identity,offer:currentOffer(),paused:offlineCheckout,continueTo:browsePosition?.route,
    requests:requestSummary(),help:customerHelp(),wallet:identity?walletSummary(identity.wallet):'',login:checkoutGate()});
 }

 if(!items().length && requests().length)return '<h1>Your bag</h1>'+requestSummary()+btn('Continue shopping','beauty');
 return '<h1>Your bag</h1>'+requestSummary()+offerMeter(items(),bag,currentOffer(),money)+bagContents();
}
function bagContents(){if(demoPurchases&&bag[testItem.id])return sandboxBag();
 if(items().some(pendingItem))return (offlineCheckout?'':'<p>Saved in your bag. Remove unavailable items or reduce quantities before checkout.</p>')+
  items().map(p=>'<div class="card row" data-product-id="'+esc(p.id)+'"><span>'+esc(p.name)+' · '+bagPrice(p)+'<br><strong>'+esc(availability(p))+'</strong></span>'+quantityControls(p)+button('Remove','remove',p.id)+'</div>').join('')+bagHelp(items(),bag)+btn('Continue shopping','beauty');
 return (items().length>1?'<p>Items may ship separately.</p>':'')+(!items().length?'<p>Your bag is empty.</p>'+btn('Browse pre-orders','shop'):items().map(p=>'<div class="card row" data-product-id="'+esc(p.id)+'"><span>'+esc(p.name)+' · '+esc(productDelivery(p).eta)+' · '+bagPrice(p)+'</span><span>'+button('−','minus',p.id)+' '+bag[p.id]+' '+button('+','add',p.id)+'</span></div>').join('')+customerHelp()+'<form class="panel" id="checkout">'+checkoutChoice()+'<h2>Fulfilment</h2><label>Receive your order<select name="method">'+(live?fulfilmentMethods(state.settings):['Delivery','Pickup']).map(method=>'<option>'+method+'</option>').join('')+'</select></label><div id="destination"></div><small id="draft-status" role="status"></small><ul id="checkout-estimates" aria-label="Delivery estimates" hidden></ul><p id="total"></p>'+(live&&customerSignedIn()?'<details id="return-terms"><summary>Returns policy</summary><p>'+esc(state.settings.returns)+'</p></details>':'')+(live&&!customerSignedIn()?button('Sign in with Peekaa to checkout','peekaa-shop-login'):'<button>'+(live?'Continue to payment':'Place sample pre-order')+'</button>')+'</form>')}
function fulfil(){
 const f=$('#checkout');if(!f)return;
 const m=f.methodChoice?.value||f.elements.namedItem('method')?.value;
 if(live){
  const choice=decideMethod(state.settings);
  for(const radio of f.querySelectorAll('input[name="method"]'))radio.checked=radio.value===choice;
  const postal=f.elements.addressPostal;
  if(postal&&!postal.dataset.bound){postal.dataset.bound='1';bindPostalAutofill(f,{save:()=>{}})}
  updateTotal(choice);
  return
 }
 const delivery=sandbox?input('Delivery address and postal code','destination',draft.fields.destination,'required maxlength="300" autocomplete="street-address"'):'<p>Sample delivery address is used in this preview.</p>';
 patchHTML($('#destination'),m==='Pickup'?'<p>'+esc(state.settings.pickup)+'</p>':delivery);
 updateTotal(m)
}
function updateTotal(m){
 if(live)return updateDelivery($('#checkout'),m,total(m),state.settings.rate);
 $('#total').textContent='Total including '+(m==='Delivery'?money(state.settings.rate)+' delivery':'pickup')+(currentOffer().vip?' · VIP 20% off products':state.settings.discount?' and '+state.settings.discount+'% discount':'')+' · '+money(total(m))}
function orderList(ownerView,list=orders){const visible=sandbox&&!ownerView?list.filter(o=>currentMember&&o.purchase?.memberId===currentMember):list;return visible.length?visible.map(o=>{const flow=stages(o),idx=flow.indexOf(o.stage),next=idx>=0&&flow[idx+1];return '<article class="card" data-order-id="'+esc(o.id)+'"><div class="row"><small>ORDER '+esc(o.id.slice(0,8).toUpperCase())+'</small><strong>'+money(o.total)+'</strong></div><h3>'+esc(o.stage)+'</h3>'+(ownerView?'<p>Customer · '+esc(o.buyer_email||o.buyer||state.profiles?.[o.purchase?.memberId]||'Guest')+'</p>':'')+'<p>'+o.items.map(i=>esc(i.name)+' × '+i.qty+' · '+esc(i.eta||'')).join(', ')+'</p><p>'+esc(o.method)+' · '+esc(o.destination)+'</p>'+deliveryProgress(o,esc)+(o.tracking_number?'<p>'+esc(o.carrier)+' · '+esc(o.tracking_number)+'</p>':'')+(ownerView&&o.method==='Delivery'&&idx>=0?'<form data-tracking="'+esc(o.id)+'">'+input('Carrier','carrier',o.carrier||'')+input('Tracking number','tracking',o.tracking_number||'')+'<button>Save tracking</button></form>':'')+testReceipt(o,ownerView)+(ownerView&&next?button('Mark '+esc(next),'advance',o.id):'')+'</article>'}).join(''):'<p>No orders yet.</p>'}
function productForm(p={}){return '<details><summary>'+esc(p.name||'Add a product')+'</summary><form data-product="'+esc(p.id||'')+'">'+input('Product name','name',p.name,'required maxlength="160"')+input('Unit price (SGD)','price',displayPrice(p)/100||'',(p.id?'':'required ')+'type="number" min=".01" step=".01"')+'<label>Category<select name="category_key"><option value="">Automatic</option>'+productCategories.slice(1).map(([key,label])=>'<option value="'+key+'" '+(p.category_key===key?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>'+input('Estimated arrival','eta',p.eta,'required')+input('Photo URL','photo',p.photo||'','maxlength="1600"')+input(p.id?'Adjust remaining allocation ('+p.available+' currently available)':'Pre-order allocation','adjust',0,'required type="number" step="1"')+'<button>Save product</button></form></details>'}
function salesSummary(){
 const sold=new Map();
 for(const o of orders.filter(o=>o.payment==='Paid'||(!o.payment&&stages(o).includes(o.stage)))){
   for(const i of o.items){
     const key=i.catalog_key||i.id;
     const line=sold.get(key)||{name:i.name,units:0,gross:0};
     line.units+=i.qty;line.gross+=i.price*i.qty;sold.set(key,line);
   }
 }
 return (syncQueue.length?'<h2>Pending Peekaa sync</h2>'+syncQueue.map(e=>'<p>'+esc(e.order_id.slice(0,8))+' · '+(e.event_key.startsWith('refund:')?'Refund':'Sale')+' '+button('Retry sync','retry-sync',e.event_key)+'</p>').join(''):'')+'<h2>Product sales</h2>'+(sold.size?'<table><thead><tr><th>Product</th><th>Units sold</th><th>Before discounts</th></tr></thead><tbody>'+[...sold.values()].sort((a,b)=>b.units-a.units).map(i=>'<tr><td>'+esc(i.name)+'</td><td>'+i.units+'</td><td>'+money(i.gross)+'</td></tr>').join('')+'</tbody></table>':'<p>No confirmed product sales yet.</p>')+
 (ownerTestOrders.length?'<details><summary>Stripe test orders ('+ownerTestOrders.length+')</summary>'+ownerTestOrders.map(o=>'<p>'+esc(o.id.slice(0,8))+' · SQN sandbox oil × '+o.qty+' · '+money(o.total)+' · '+esc(o.state)+'</p>').join('')+'</details>':'');
}
let ownerTab='Inventory', inventoryCategory='all', inventorySearch='', inventoryPage=0, editedProduct='';
function inventoryTable(){
 const labels=new Map(productCategories);
 const rows=state.products.filter(p=>p.id!==testItem.id && matchesCategory(p,inventoryCategory) && [p.name,p.brand,p.catalog_key,p.id].join(' ').toLowerCase().includes(inventorySearch.trim().toLowerCase()))
   .sort((a,b)=>labels.get(categoryOf(a)).localeCompare(labels.get(categoryOf(b))) || a.name.localeCompare(b.name));
 const size=8, pages=Math.max(1,Math.ceil(rows.length/size));
 inventoryPage=Math.min(inventoryPage,pages-1);
 const first=inventoryPage*size;
 return (rows.length?'<table class="inventory-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Adjust stock</th></tr></thead><tbody>'+rows.slice(first,first+size).map(p=>`<tr><td><button class="inventory-name" data-inventory-edit="${esc(p.id)}">${esc(p.name)}</button><small class="inventory-mobile-category">${esc(labels.get(categoryOf(p)))}</small></td><td>${esc(labels.get(categoryOf(p)))}</td><td>${listedPrice(p)}</td><td><b>${p.available}</b></td><td><form class="stock-adjust" data-stock="${esc(p.id)}"><button name="deduct" aria-label="Deduct stock for ${esc(p.name)}" ${p.available?'':'disabled'}>−</button><input name="units" aria-label="Adjustment quantity for ${esc(p.name)}" type="number" min="1" max="99999" step="1" required value="1"><button name="increase" aria-label="Add stock for ${esc(p.name)}">+</button></form></td></tr>`).join('')+'</tbody></table>':'<p>No matching products.</p>')+
 `<div class="inventory-pages"><span>${rows.length?first+1:0}–${Math.min(first+size,rows.length)} of ${rows.length}</span><button data-inventory-page="-1" ${inventoryPage?'':'disabled'}>Previous</button><button data-inventory-page="1" ${inventoryPage+1<pages?'':'disabled'}>Next</button></div>`;
}
function inventory(){
 const catalogue=state.products.filter(p=>p.id!==testItem.id);
 const categories=[...productCategories,['professional','Professional care']];
 const editing=catalogue.find(p=>p.id===editedProduct);
 if(editing || editedProduct==='new')return '<button data-inventory-edit="">← Inventory</button>'+productForm(editing).replace('<details>','<details open>');
 return '<div class="inventory-bar"><h2>Inventory</h2><span>'+catalogue.length+' products · '+catalogue.reduce((n,p)=>n+p.available,0)+' units available</span><button data-inventory-edit="new">Add product</button></div>'+
 '<div class="inventory-filters"><input type="search" id="inventory-search" aria-label="Search inventory" placeholder="Search product or SKU" value="'+esc(inventorySearch)+'"><select id="inventory-category" aria-label="Filter inventory by category">'+categories.map(([key,label])=>'<option value="'+key+'" '+(key===inventoryCategory?'selected':'')+'>'+esc(label)+' ('+catalogue.filter(p=>matchesCategory(p,key)).length+')</option>').join('')+'</select></div><section id="inventory-results">'+inventoryTable()+'</section>';
}
function checkoutSettings(s){
 if(typeof s.checkout_open!=='boolean')return '<p>Online payments are off. Customers can ask about availability on WhatsApp.</p>';
 const switchField=(name,label)=>'<label class="policy-switch"><input type="checkbox" name="'+name+'" '+(s[name]?'checked':'')+(name==='checkout_open'&&(!canOpenCheckout||(!s[name]&&!cfg.paymentsConfigured))?' disabled':'')+'><span>'+label+'</span></label>';
 return '<fieldset class="checkout-controls"><legend>Online orders</legend>'+
  switchField('delivery_enabled','Offer Singapore delivery')+switchField('pickup_enabled','Offer pickup')+
  switchField('checkout_open','Accept paid orders')+
  '<small>Leave paid orders off while setting up. Confirm stock, fees and the returns policy before accepting orders. A zero fee means free delivery.</small></fieldset>'+
  (!canOpenCheckout?'':cfg.vapid?button('Get shop order notifications','owner-alerts'):'<p>Shop alerts are off. Check Orders &amp; delivery for new purchases.</p>');
}
function ownerPage(){
 if(!admin)return '<h1>Owner dashboard</h1><p>Sign in with the designated owner account.</p>'+btn('Store owner sign-in','store-access');
 const s=state.settings;
 const heading='<header class="owner-heading"><h1>Saqina House <small>Owner dashboard</small></h1><a href="#beauty">View shop ↗</a></header>'+
 '<nav class="owner-tabs" aria-label="Owner tools">'+['Inventory','Sales & orders','Settings'].map(tab=>'<button data-owner-tab="'+esc(tab)+'" aria-pressed="'+(ownerTab===tab)+'">'+esc(tab)+'</button>').join('')+'</nav>';
 if(ownerTab==='Inventory')return heading+inventory();
 if(ownerTab==='Sales & orders')return heading+salesSummary()+'<h2>Orders</h2>'+orderList(true);
 return heading+'<h2>Shop settings</h2>'+shopSettingsForm(s);
}
function shopSettingsForm(s){
 return '<form id="settings" class="panel">'+(live?checkoutSettings(s):'')+
  '<fieldset class="checkout-controls"><legend>Delivery and pickup</legend>'+
  input('Delivery rate (SGD)','rate',s.rate/100,'required type="number" inputmode="decimal" step=".01" min="0" max="1000"')+
  '<small>Enter 0 for free delivery.</small>'+
  '<label>Pickup address and instructions<textarea name="pickup" maxlength="300" placeholder="Location, opening hours and collection instructions">'+esc(s.pickup||'')+'</textarea></label></fieldset>'+
  '<label>Returns policy<textarea name="returns" maxlength="3000">'+esc(s.returns||'')+'</textarea></label>'+
  '<details class="promo-settings" '+(s.discount?'open':'')+'><summary>Storewide promotion</summary>'+
  input('Promotion title','promo',s.promo,'maxlength="300"')+
  input('Storewide discount (%)','discount',s.discount,'required type="number" min="0" max="99"')+
  '</details><button>Save settings</button></form>';
}
function walletSummary(wallet,profile=false){
 if(wallet?.loading)return '<p role="status">Loading your rewards…</p>';
 if(!wallet||wallet.unavailable)return '<p>Peekaa wallet temporarily unavailable.</p>'+button('Retry wallet','retry-wallet');
 if(!wallet.joined)return '<p>Join the Saqina House programme in Peekaa to see your rewards here.</p><a href="https://peekaa.asia/app#/b/saqina-house">View Saqina House on Peekaa</a>';
 const rewards=(wallet.rewards||[]).filter(currentReward);
 const benefits=(wallet.benefits||[]).filter(item=>item.available && currentReward(item));
 const available=[...rewards,...benefits];
 const balance=wallet.balance==null?'Balance unavailable':Number(wallet.balance).toLocaleString('en-SG')+' '+(wallet.unit||'points');
 const rows=available.map(item=>{
   const expiry=item.expires?new Date(item.expires).toLocaleDateString('en-SG',{timeZone:'Asia/Singapore',day:'numeric',month:'short',year:'numeric'}):'';
   const discount=item.percent && !item.label?.includes(item.percent+'%')?' · '+item.percent+'% off':'';
   return '<li><strong>'+esc(item.label)+esc(discount)+'</strong>'+(expiry?'<small>Expires '+esc(expiry)+'</small>':'')+'</li>';
 });
 return (profile?'<p class="sh-balance">'+esc(balance)+'</p>':'<h2>Vouchers and rewards</h2><p>'+esc(balance)+'</p>')+
   (rows.length?'<ul class="wallet-items">'+rows.join('')+'</ul>':'<p>No vouchers or rewards are currently available.</p>');
}
const accountTrigger=$('.utility a[href="#account"]');
const panel=document.createElement('section');
panel.id='member-panel';
panel.setAttribute('aria-label','Membership');
panel.hidden=true;
$('.utility nav').after(panel);
let panelOwner=null;
function togglePanel(open,restore=false){
 panel.hidden=!open;
 if(panelOwner)accountTrigger.setAttribute('aria-expanded',String(open));
 if(restore)accountTrigger.focus({preventScroll:true});
}
function paintMenu(signed){
 if(!live||!signed){
   togglePanel(false);
   panelOwner=null;
   panel.replaceChildren();
   for(const key of ['aria-controls','aria-expanded','role'])accountTrigger.removeAttribute(key);
   return;
 }
 if(panelOwner!==peekaaMember.id)togglePanel(false);
 panelOwner=peekaaMember.id;
 accountTrigger.setAttribute('role','button');
 accountTrigger.setAttribute('aria-controls',panel.id);
 accountTrigger.setAttribute('aria-expanded',String(!panel.hidden));
 patchHTML(panel,memberPanel(peekaaMember));
}
accountTrigger.addEventListener('click',e=>{
 if(!live||!customerSignedIn())return;
 e.preventDefault();
 openBag(false);
 $('.browse-menu').open=false;
 togglePanel(panel.hidden);
 if(!panel.hidden&&e.detail===0)panel.querySelector('a,button')?.focus({preventScroll:true});
});
accountTrigger.addEventListener('keydown',e=>{
 if(!panelOwner || ![' ','ArrowDown'].includes(e.key))return;
 e.preventDefault();
 if(panel.hidden)accountTrigger.click();
 else if(e.key===' ')togglePanel(false,true);
 else panel.querySelector('a,button')?.focus();
});
document.addEventListener('keydown',e=>{
 if(!panel.hidden&&e.key==='Escape'){e.preventDefault();togglePanel(false,true)}
});
function outsidePanel(e){
 if(!panel.hidden&&!accountTrigger.contains(e.target)&&!panel.contains(e.target))togglePanel(false);
}
document.addEventListener('focusin',outsidePanel);
document.addEventListener('click',outsidePanel);
panel.addEventListener('click',e=>{
 if(e.target.closest('a,[data-act="peekaa-shop-logout"]'))togglePanel(false,true);
});
window.addEventListener('hashchange',()=>togglePanel(false));
function paintAccount(){
 const label=$('.account-label'), link=label.closest('a');
 const signed=customerSignedIn(), wallet=signed && peekaaMember?.wallet;
 const name=signed ? peekaaMember?.name?.trim().split(/\s+/)[0] || 'My account' : 'Sign in';
 const points=wallet?.joined && !wallet.unavailable && wallet.balance!=null ? Number(wallet.balance).toLocaleString('en-SG')+' '+(wallet.unit||'points') : '';
 label.textContent=name;
 if(points){
   const balance=document.createElement('small');
   balance.textContent=points;
   label.append(balance);
 }
 paintMenu(signed);
 link.setAttribute('aria-label',signed?['My account',name,points].filter(Boolean).join(', '):'Sign in');
}
function memberAccount(){
 if(!live)return account();
 if(!customerSignedIn())return signInView(false);
 return accountView(peekaaMember,walletSummary(peekaaMember.wallet,true),shopperOrders,shopperOrdersError);
}
function account(){if(sandbox)return '<h1>Peekaa account</h1>'+(currentMember?'<div class="card"><strong>'+esc(state.profiles?.[currentMember]||'Member')+'</strong><p id="wallet-balance"></p>'+button('Sign out','member-logout')+'</div>':button('Log In/Sign Up','handoff'))+btn(items().length?'Return to bag':'Shop beauty',items().length?'bag':'beauty');return '<h1>Owner access</h1>'+(live&&!session?'<form class="panel" id="login">'+input('Email','email','','type="email" required')+input('Password','password','','type="password" required minlength="8"')+'<button>Owner sign in</button> <button name="link" formnovalidate>Email sign-in link</button></form>':(live?btn('Open owner workspace','owner')+button('Sign out','logout'):'<p>Sample orders and owner changes are saved on this browser.</p>'))+'<h2>Home screen</h2><p>On iPhone or iPad, open in Safari, tap Share, then Add to Home Screen. On Android, use Install app in the browser menu.</p>'+(live&&session&&cfg.vapid?button('Get shop order notifications','owner-alerts'):'<p>Order history is available under My orders. Device alerts require a connected shop and notification permission.</p>')}
async function sandboxDashboard(){
 const route='#sandbox-owner';
 const request=async(action,payload)=>api('sandbox-owner',action==='logout'?{kind:'Logout'}:payload);
 document.body.classList.add('owner-view');
 main.onclick=main.oninput=main.onchange=null;
 if(!main.querySelector('#ow'))main.textContent='Loading test orders…';
 try{
   const data=await request();
   if(location.hash!==route)return;
   workspace(main,{testOnly:true,products:[],activity:[],orders:[],ownerTestOrders:data.orders,testStock:data.stock,
     api:request,render,esc,money});
 }catch(error){
   if(location.hash!==route)return;
   main.innerHTML=`<form id="sandbox-login" class="panel">
     <h1>Owner sandbox</h1><p>Saqina House · Stripe test orders</p>
     <label>Email<input type="email" name="email" autocomplete="username" required></label>
     <label>Password<input type="password" name="password" autocomplete="current-password" required></label>
     <button>Sign in</button><p role="alert"></p><a href="#beauty">Return to shop</a></form>`;
   const form=$('#sandbox-login');
   const alert=form.querySelector('[role=alert]');
   alert.textContent=error.message;
   form.onsubmit=async e=>{
     e.preventDefault();
     e.stopPropagation();
     const button=form.querySelector('button');
     button.disabled=true;
     try{
       await request('login',{...Object.fromEntries(new FormData(form)),kind:'Login'});
       if(location.hash===route)await render();
     }catch(err){alert.textContent=err.message}
     finally{button.disabled=false}
   };
 }
}
let renderSequence=0;
async function render({memberVerified=false}={}){const sequence=++renderSequence,requestedRoute=location.hash;try{
 captureReceipt();
 const initial = firstCatalog;
 firstCatalog = null;
 const membership = live && !memberVerified ? firstMember ?? readMember() : null;
 if(live&&membership)membership.then(()=>{
   if(sequence!==renderSequence||location.hash!==requestedRoute)return;
   loadRewards();
   paintAccount();
 });
 firstMember = null;
 const nextSession=auth?(await auth.auth.getSession()).data.session:null;
 if(sequence!==renderSequence||location.hash!==requestedRoute)return;
 session=nextSession;
 const nextState=live?((await initial) ?? await publicRead('catalog')):JSON.parse(localStorage.getItem(demoKey)||'null')||structuredClone(seed);
 if(sequence!==renderSequence||location.hash!==requestedRoute)return;
 if(!nextState?.products||!nextState.settings){
   if(requestedRoute==='#owner'){main.replaceChildren();admin=false}
   main.innerHTML='<section class="sh-empty"><h1>We couldn’t load the shop</h1><p>Your bag is saved. Please try again.</p>'+button('Try again','reload-bag')+'</section>';
   return
 }
 state=nextState;
 if(live)offlineCheckout=!(cfg.paymentsConfigured??cfg.checkoutReady)||!acceptsOrders(state.settings);
 state.products=managedCatalog(state.products).filter(p=>listedInStore(p)&&(!live||p.visible===true));
 if(demoPurchases)state.products.push(testItem);
 const data=live?(session&&requestedRoute==='#owner'?await api('orders'):{admin:false,orders:[]}):{admin:true,orders:state.orders};
 if(sequence!==renderSequence||location.hash!==requestedRoute)return;
 canOpenCheckout=data.canReadPeekaaSales===true;
 admin=data.admin;orders=data.orders;ownerTestOrders=data.testOrders||[];syncQueue=data.syncQueue||[];if(!sandbox||!draftLoaded){bag=readBag();if(sandbox){bag=await draft.load(bag);draftLoaded=true;}}
 // A shared login can return into a cached copy of the earlier navigation.
 const shopAction=$('.shop-action');
 if(shopAction)shopAction.textContent=inquiryOnly()?'Browse skincare':'Shop skincare';
 $('#mode').textContent=live?(inquiryOnly()?'All prices in SGD':'Overseas pre-orders · All prices in SGD'):(sandbox?'Local Peekaa wallet · Test payments':'Sample shop · Changes stay on this device · No payments');
 if(sandbox)currentMember=(await peekaa('session',{})).id;
 await membership;
 if(sequence!==renderSequence||location.hash!==requestedRoute)return;
 clearTimeout(receiptTimer);receiptTimer=null;sandboxOrders=[];sandboxReadError=false;shopperOrders=[];shopperOrdersError=false;
 if(live&&customerSignedIn()&&requestedRoute==='#account'){
   document.body.classList.add('sh-member');
   paintMiniBag();
   patchHTML(main,memberAccount());
 }
 if(live&&customerSignedIn()&&/^#(orders|account)/.test(location.hash)){
  try{const identity=peekaaMember.id;const own=await api('customer-orders');if(sequence!==renderSequence||location.hash!==requestedRoute||peekaaMember?.id!==identity)return;shopperOrders=own.orders}catch(error){if(error.status===401)invalidateMember();else shopperOrdersError=true}
 }
 if(cfg.voucherTest&&customerSignedIn()&&(location.hash.startsWith('#test-order/')||(location.hash==='#bag'&&bag[testItem.id]))){
   try{const identity=peekaaMember.id;const r=await fetch('/api/test-voucher',{cache:'no-store'});if(sequence!==renderSequence||location.hash!==requestedRoute||peekaaMember?.id!==identity)return;if(r.status===401){invalidateMember();throw Error()}if(!r.ok)throw Error();sandboxOrders=(await r.json()).orders;}catch{sandboxReadError=true;}
 }
 if(sequence!==renderSequence||location.hash!==requestedRoute)return;
 const checkoutKey='saqina-pending-order';
 if(live && customerSignedIn() && location.hash==='#orders'){
   const pending=sessionStorage.getItem(checkoutKey);
   const placed=shopperOrders.find(o=>o.id===pending);
   if(placed&&returnState?.id!==placed.id)returnState={id:placed.id,outcome:sessionStorage.getItem(checkingKey)===placed.id?'success':null};
   if(placed&&placed.payment!=='Pending')sessionStorage.removeItem(checkingKey);
   if(placed && placed.payment==='Paid'){
     if(sessionStorage.getItem('sqn-pending-key'))for(const line of placed.items){
       const key=line.catalog_key||line.id;
       if(bag[key]>line.qty)bag[key]-=line.qty;
       else delete bag[key];
     }
     persist();
     sessionStorage.removeItem(checkoutKey);
     const retry=sessionStorage.getItem('sqn-pending-key');
     if(retry?.startsWith('sqn-retry-'))sessionStorage.removeItem(retry);
     sessionStorage.removeItem('sqn-pending-key');
   }else if(placed?.payment==='Pending'){
     scheduleTracking(4000);
   }else if(placed?.stage==='Payment expired'){
     const retry=sessionStorage.getItem('sqn-pending-key');
     if(retry?.startsWith('sqn-retry-'))sessionStorage.removeItem(retry);
     sessionStorage.removeItem('sqn-pending-key');
     sessionStorage.removeItem(checkoutKey);
   }
 }
 paintAccount();
 paintMiniBag();
 const route=location.hash.slice(1);
 document.body.classList.toggle('sh-member',live&&(['orders','account','peekaa-checkout','bag'].includes(route)||route.startsWith('test-order/')));
 document.body.classList.toggle('sh-checkout',live&&route==='bag');
 if(route==='sandbox-owner')return sandboxDashboard();
 main.onclick=main.oninput=main.onchange=null;document.body.classList.toggle('owner-view',route==='owner'&&admin);const markup=isFacial(location.hash)?facialStore():route==='bag'?cart():route==='owner'?(admin&&live?null:ownerPage()):cfg.voucherTest&&route.startsWith('test-order/')?null:route==='orders'?customerOrders():route==='store-access'?account():(route==='account'||route==='peekaa-checkout')?memberAccount():route==='wishlist'||route.startsWith('search/')?productList(route):route.startsWith('product/')?productDetail(decodeURIComponent(route.slice(8))):shop();if(markup!==null)patchHTML(main,markup,{preserve:route==='bag'&&live?['#delivery-fields']:[]});if(isFacial(location.hash)&&pendingNavigation!==location.hash)updateFinder(true,false);if(cfg.voucherTest&&route.startsWith('test-order/')){
   const id=route.slice(11);
   const o=customerSignedIn()?sandboxOrders.find(o=>o.id===id):null;
   patchHTML(main,customerSignedIn()?'<section class="sh-client"><a class="sh-back" href="#orders">← My orders</a><div class="sh-top"><h1>Test receipt</h1>'+button('Refresh tracking','refresh-tracking')+'</div><p>Simulation only. No real payment or delivery.</p>'+(o?sandboxReceipt(o):'<p>This order is not available in this Peekaa account.</p>')+'</section>':signInView(true));
   if(o?.state==='pending'||(o?.state==='paid'&&!o.peekaa_used_at)||sandboxReadError)scheduleTracking(4000);
   if(o?.state==='paid'&&sessionStorage.getItem('saqina-test-order')===o.id){delete bag[testItem.id];persist();sessionStorage.removeItem('saqina-test-order');paintMiniBag();}
 }
 if(route==='owner'&&admin&&live){if(!main.querySelector('#ow'))main.textContent='Loading workspace…';
 const info=await api('workspace')
 if(sequence===renderSequence&&location.hash==='#owner')workspace(main,{...info,orders,ownerTestOrders,api,render,esc,money,salesSummary,
   canReadPeekaaSales:data.canReadPeekaaSales,checkoutReady:cfg.paymentsConfigured??cfg.checkoutReady,shopSettings:state.settings,
   settings:()=>shopSettingsForm(state.settings)})
 }
 if(sandbox&&$('#checkout')&&!$('#destination')?.children.length)$('#checkout').elements.namedItem('method').value=draft.fields.method;fulfil();
 if(sandbox&&route==='account'&&currentMember){const el=$('#wallet-balance');const w=await peekaa('wallet',{});el.textContent='Peekaa wallet · '+w.balance+' '+w.unit;}
 revealDestination();
 if(trackingRoute(location.hash)&&!receiptTimer)scheduleTracking();
 }catch(e){
  if(trackingRoute(location.hash))scheduleTracking();
  if(sequence!==renderSequence||location.hash!==requestedRoute)return;
  if(requestedRoute==='#owner'&&[401,403].includes(e.status)){
   admin=false;orders=[];ownerTestOrders=[];syncQueue=[];
   document.body.classList.remove('owner-view');
   main.onclick=main.oninput=main.onchange=null;
   main.innerHTML='<h1>Owner access</h1><p>'+esc(e.message)+'</p>'+(session?button('Sign out','logout'):btn('Sign in','store-access'));
  }else if(main.children.length)message(e.message);else main.textContent=e.message
 }}
$('#category-menu').innerHTML='<a href="#facials">Facial treatments</a>'+[...productCategories,['professional','Professional care']].map(([key,label])=>'<a href="'+(key==='all'?'#beauty':'#category/'+key)+'">'+label+'</a>').join('');
window.addEventListener('hashchange',event=>{
 const hash=location.hash;
 if(hash!=='#orders')returnState=null;
 if(new URL(event.newURL).hash!==hash)return;
 if(hash==='#saqina-sign-in'){location.reload();return}
 if(pendingNavigation!==hash)pendingNavigation=null;
 openBag(false);
 $('.browse-menu').open=false;
 if(isFacial(hash)&&main.querySelector('.facials')){
  updateFinder(true,pendingNavigation===hash);
  pendingNavigation=null;
  return;
 }
 // Filter the existing catalogue immediately while the live refresh runs.
 if(pendingNavigation && collectionRoute(hash) && main.querySelector('oil-feature') && main.querySelector('#collection')){
  patchHTML(main,shop());
  revealDestination();
 }
 if(!pendingNavigation && (['#account','#orders','#bag'].includes(hash)||document.body.classList.contains('sh-member')))window.scrollTo(0,0);
 render();
});
window.addEventListener('focus',()=>{if((trackingRoute(location.hash)||location.hash==='#owner')&&!document.activeElement?.closest('form'))render()});
document.addEventListener('input',e=>{if(e.target.id==='inventory-search'&&!e.target.closest('#ow')){inventorySearch=e.target.value;inventoryPage=0;patchHTML($('#inventory-results'),inventoryTable());return}if(sandbox&&e.target.name==='destination')saveDraft({destination:e.target.value}).catch(err=>message(err.message))});
document.addEventListener('change',e=>{
 if(e.target.id==='inventory-category'){inventoryCategory=e.target.value;inventoryPage=0;patchHTML($('#inventory-results'),inventoryTable());return}
 if(e.target.name==='method'){if(live){rememberMethod(e.target.value);clearProblem();return updateTotal(e.target.value)}if(sandbox)saveDraft({method:e.target.value}).catch(err=>message(err.message));fulfil()}
 if(sandbox&&e.target.name==='path')saveDraft({path:e.target.value}).catch(err=>message(err.message));
});
window.addEventListener('peekaa-rewards-ready',()=>{
 // The initial render paints both the points and prices after the catalogue arrives.
 if(!state||!bag)return;
 paintAccount();
 if(location.hash==='#account' && main.querySelector('.sh-welcome'))patchHTML(main,memberAccount());
 paintMiniBag();
 const route=location.hash.slice(1);
 if(isFacial(location.hash)){patchHTML(main,facialStore());updateFinder()}
 else if(route==='bag')refreshBag();
 else if(route.startsWith('product/'))patchHTML(main,productDetail(decodeURIComponent(route.slice(8))));
 else if(route==='wishlist'||route.startsWith('search/'))patchHTML(main,productList(route));
 else if(route==='promotions'||main.querySelector('.shelf'))patchHTML(main,shop());
});
window.addEventListener('peekaa-session-changed',()=>{
 paintAccount();
 if(['#account','#orders'].includes(location.hash))patchHTML(main,signInView(location.hash==='#orders'));
 render();
});
window.addEventListener('peekaa-member-returned',()=>{
 loadRewards();
 paintAccount();
 render({memberVerified:true});
 message('Signed in with Peekaa');
});
document.addEventListener('click',event=>{
 const link=event.target.closest('a[href^="#"]');
 if(link && !event.defaultPrevented && event.button===0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
    (isFacial(link.hash)||collectionRoute(link.hash)||['#shop','#bag','#wishlist','#orders','#promotions'].includes(link.hash)||link.hash.startsWith('#product/'))){
  pendingNavigation=link.hash;
  if(link.hash==='#bag'&&location.hash!=='#bag'&&live){
   // Keep just the visible product and its screen position for this trip to the bag.
   const card=[...main.querySelectorAll('.sku')].find(el=>{
    const rect=el.getBoundingClientRect();
    return rect.bottom>0&&rect.top<innerHeight;
   });
   browsePosition=card?{route:location.hash||'#shop',id:card.querySelector('.packshot').dataset.id,top:card.getBoundingClientRect().top}:null;
  }
  if(link.hash===location.hash){
   event.preventDefault();
   $('.browse-menu').open=false;
   openBag(false);
   revealDestination();
  }
 }
 guideClick(event);
});
document.addEventListener('click',async e=>{
 if(live && !customerSignedIn() && e.target.closest('a[href="#account"]')){e.preventDefault();openPeekaa();return}
 if(sandbox&&!currentMember&&e.target.closest('.utility a[href="#account"]')){
 e.preventDefault();showMemberDialog(e.target.closest('a'));return}
 const command=e.target.closest('[data-owner-tab],[data-inventory-edit],[data-inventory-page]');
 if(command && admin){
   if(command.hasAttribute('data-inventory-page')){inventoryPage+=Number(command.dataset.inventoryPage);patchHTML($('#inventory-results'),inventoryTable());return}
   if(command.hasAttribute('data-owner-tab')){ownerTab=command.dataset.ownerTab;editedProduct=''}
   else editedProduct=command.dataset.inventoryEdit;
   patchHTML(main,ownerPage());return;
 }
 const t=e.target.closest('[data-act]');if(!t)return;const {act,id}=t.dataset;
 if(act==='see-saved')e.preventDefault();
 if(checkoutBusy&&['add','minus','remove','use-stock','resume-checkout'].includes(act))return;
if(act==='facial-add'||act==='facial-remove'){
  const viewing=act==='facial-add'&&requests().includes(id);
  setRequest(id,act==='facial-add');
  updateFinder();
  if(location.hash==='#bag')refreshBag();
  else if(viewing)openBag(true,e.detail===0?t:null);
  else if(act==='facial-add')updateWhileBrowsing(e,t);
  else paintMiniBag();
  return;
 }
 if(act==='remove-voucher'){
   sessionStorage.removeItem(voucherKey);
   $('#test-voucher').outerHTML=testVoucherForm();
   return;
 }
 try{if(act==='resume-checkout'){
  if(!canReturn()){message(storageNotice);return}
  t.disabled=true;
  try{
   const order=await api('resume-checkout',{id});
   if(sessionStorage.getItem('saqina-pending-order')!==order.orderId)sessionStorage.removeItem('sqn-pending-key');
   sessionStorage.setItem('saqina-pending-order',order.orderId);
   location.assign(order.redirect);
  }finally{t.disabled=false}
  return
 }
 if(act==='use-stock'){
  const line=portions().saved.find(p=>p.id===id);
  if(line&&!savedOnly(line)&&line.available<line.qty){
   bag[id]=line.available;persist();refreshBag();scrollToSection($('.products-to-buy'));
  }
  return
 }
 if(act==='see-saved'){const section=$('#kept-items');section?.focus({preventScroll:true});scrollToSection(section);return}
 if(act==='reload-bag'){await render();return}
 if(act==='refresh-tracking'){await render();return}if(act==='retry-wallet'){await render();return}if(act==='retry-sync'){await api('retry-sync',{key:id});await render();return}if(act==='test-bag'&&demoPurchases){bag[testItem.id]=2;persist();await render();return;}if(act==='peekaa-shop-login'){openPeekaa();return}if(act==='peekaa-shop-logout'){await signOutMember();paintAccount();sessionStorage.removeItem(voucherKey);sessionStorage.removeItem('saqina-receipt');shopperOrders=[];sandboxOrders=[];if(trackingRoute(location.hash))patchHTML(main,customerOrders());await render();return}if(act==='handoff'){showMemberDialog(t);return}if(act==='save'){const ids=new Set(savedIds());if(ids.has(id))ids.delete(id);else ids.add(id);localStorage.setItem(savedKey,JSON.stringify([...ids]));if(location.hash==='#wishlist')await render();else{t.setAttribute('aria-pressed',String(ids.has(id)));t.textContent=ids.has(id)?'♥':'♡'}return}if(act==='member-logout')await peekaa('logout',{});if(act==='remove'){delete bag[id];await saveDraft();persist();paintMiniBag();if(location.hash==='#bag')refreshBag();return}if(act==='add'||act==='minus'){
 const p=state.products.find(p=>p.id===id);if(!p)return;
 const count=bag[id]||0,limit=quantityLimit(p,offlineCheckout);
 if(act==='add'&&count>=limit){message('You’ve reached the available quantity.');return}
 bag[id]=Math.max(0,count+(act==='add'?1:-1));if(!bag[id])delete bag[id];
 await saveDraft();persist();
 if(location.hash!=='#bag'){updateWhileBrowsing(e,t);return}
 refreshBag();return
}
if(act==='advance'){const o=orders.find(o=>o.id===id),f=stages(o),stage=f[f.indexOf(o.stage)+1];if(live)await api('advance',{id,stage});else{o.stage=stage;o.history.push({stage,created:new Date()});persist()}message('Order updated')}
if(act==='alerts'||act==='owner-alerts'){if(!cfg.vapid||!('PushManager' in window)||!('serviceWorker' in navigator))throw Error('Install the home-screen app to enable alerts on this device.');if(!(await workerRegistration))throw Error('Order alerts are unavailable in this browser. Check your orders here.');
const sw=await navigator.serviceWorker.ready;const sub=await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(cfg.vapid.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))});await api(act==='owner-alerts'?'subscribe':'customer-subscribe',sub.toJSON());message('Order alerts enabled')}
if(act==='logout'){
 const sw=await navigator.serviceWorker?.getRegistration().catch(()=>null);
 try{await (await sw?.pushManager?.getSubscription())?.unsubscribe()}catch{}
 const {error}=await auth.auth.signOut({scope:'local'});if(error)throw error;
 session=null;admin=false;orders=[];ownerTestOrders=[];syncQueue=[];
 main.replaceChildren();location.hash='store-access';
}
await render()}catch(e){message(e.message)}});
let checkoutBusy=false;
function setBusy(value){
 checkoutBusy=value;
 const form=$('#checkout');if(!form)return;
 form.setAttribute('aria-busy',String(value));
 form.inert=value;
 const pay=form.querySelector('button[type=submit]');
 if(pay)pay.textContent=value?'Opening secure payment…':'Continue to payment';
}
function clearProblem(){
 const problem=$('#checkout-feedback');
 if(problem){problem.hidden=true;problem.replaceChildren()}
 const invalid=$('#checkout [aria-invalid]');
 invalid?.removeAttribute('aria-invalid');invalid?.removeAttribute('aria-describedby');
 $('#input-issue')?.remove()
}
function showProblem(text,field,recover=false){
 if(location.hash!=='#bag')return;
 if(field){
  const warning=document.createElement('small');warning.id='input-issue';warning.setAttribute('role','alert');warning.textContent=text;
  field.after(warning);field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','input-issue');
  field.addEventListener('input',()=>{field.removeAttribute('aria-describedby');field.removeAttribute('aria-invalid');warning.remove()},{once:true});
  field.focus();field.scrollIntoView({block:'center'});return
 }
 const problem=$('#checkout-feedback');
 if(!problem){message(text);return}
 problem.innerHTML='<p>'+esc(text)+'</p>'+(recover?'<a href="#orders">My orders</a> '+button('Refresh bag','reload-bag'):'');
 problem.hidden=false;problem.focus();problem.scrollIntoView({block:'center'})
}
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,b=Object.fromEntries(new FormData(f));const submit=e.submitter||f.querySelector('button[type=submit],button:not([type])');if(!submit||submit.disabled)return;
const purchasing=live&&f.id==='checkout';
if(purchasing){
 if(checkoutBusy||!customerSignedIn())return;
 clearProblem();
 if(!canReturn()){showProblem(storageNotice);return}
 const invalid=deliveryError(b);
 if(invalid){showProblem(invalid[1],f.elements.namedItem(invalid[0]));return}
 setBusy(true);
}
submit.disabled=true;
try{if(f.id==='test-voucher'){
 if(!customerSignedIn()){openPeekaa();throw Error('Sign in with Peekaa before checkout.')}

 if(!f.dataset.applied){
   const selected=voucherOptions().find(v=>v.id===b.voucher);
   if(!selected)throw Error('Choose an available voucher.');
   sessionStorage.setItem(voucherKey,voucherRef(selected));
   f.outerHTML=testVoucherForm();
   return;
 }
 const applied=appliedVoucher();
 const expectedTotal=Number(f.dataset.total);
 if(!applied || applied.id!==f.dataset.applied || voucherTotals(bag[testItem.id],applied).total!==expectedTotal){
   f.outerHTML=testVoucherForm();
   throw Error('Review your updated bag before checkout.');
 }
 const r=await fetch('/api/test-voucher',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:[{id:testItem.id,qty:bag[testItem.id]}],voucherId:applied.id,expectedTotal})});
 const result=await r.json();if(!r.ok){if(r.status===401)invalidateMember();throw Object.assign(Error(result.error),{status:r.status})}if(result.order)sessionStorage.setItem('saqina-test-order',result.order);location.assign(result.url);return;
}if(f.id==='product-search'){if(b.query.trim())location.hash='search/'+encodeURIComponent(b.query.trim());return}if(sandbox&&f.dataset.refund){const o=orders.find(order=>order.id===f.dataset.refund), net=remaining(o.purchase), full=submit.name==='full';
 const merchandise=full?net.merchandise:Math.round(Number(b.merchandise)*100),delivery=full?net.delivery:Math.round(Number(b.delivery)*100);
 const operationKey='saqina-refund-'+o.id+'-'+net.merchandise+'-'+net.delivery+'-'+merchandise+'-'+delivery;
 const operation=sessionStorage.getItem(operationKey)||crypto.randomUUID();sessionStorage.setItem(operationKey,operation);
 if(o.purchase.peekaa)o.purchase.peekaa=await peekaa('refund',{order:o.id,operation,merchandise,delivery});
 refundPurchase(o.purchase,operation,merchandise,delivery);persist();message('Test refund applied')}
if(f.id==='login'){const result=submit.name==='link'?await auth.auth.signInWithOtp({email:b.email,options:{shouldCreateUser:false,emailRedirectTo:location.origin}}):await auth.auth[submit.name==='signup'?'signUp':'signInWithPassword'](b);if(result.error)throw result.error;if(result.data.session){session=result.data.session;const access=await api('orders');location.hash=access.admin?'owner':items().length?'bag':'orders'}message(result.data.session?'Signed in':'Check your email to confirm your account')}
if(f.id==='settings'){if(live)for(const key of ['checkout_open','delivery_enabled','pickup_enabled'])if(f.elements.namedItem(key))b[key]=f.elements.namedItem(key).checked;b.rate=Math.round(Number(b.rate)*100);b.discount=Number(b.discount);if(live)await api('settings',b);else{state.settings=b;persist()}message('Settings saved')}
if(f.dataset.tracking){
 if(live)await api('tracking',{...b,id:f.dataset.tracking});
 else{const o=orders.find(o=>o.id===f.dataset.tracking);o.carrier=b.carrier;o.tracking_number=b.tracking;persist();}
 message('Tracking saved');
}
if(f.dataset.stock){
 const product=state.products.find(p=>p.id===f.dataset.stock);
 const delta=Number(b.units)*(submit.name==='deduct'?-1:1);
 if(f.dataset.saving)return;
 f.dataset.saving='true';
 try{
   if(live)product.available=(await api('stock',{id:product.id,delta})).available;
   else{if(product.available+delta<0)throw Error('Insufficient remaining stock.');product.available+=delta;persist()}
   if(location.hash==='#owner')patchHTML(main,ownerPage());
   message(product.name+' · '+product.available+' available');return;
 }finally{delete f.dataset.saving}
}
if(f.hasAttribute('data-product')){b.id=f.dataset.product;b.price=b.price===''?null:Math.round(Number(b.price)*100);b.adjust=Number(b.adjust);if(live)await api('product',b);else{const p=state.products.find(p=>p.id===b.id);const available=(p?.available||0)+b.adjust;if(available<0)throw Error('Remaining allocation must be zero or more.');const updated={...b,id:b.id||crypto.randomUUID(),photo:b.photo||'',catalogOnly:b.price===null,available};if(p)Object.assign(p,updated);else state.products.push(updated);persist()}editedProduct='';message('Catalogue updated')}
if(f.id==='checkout'){if(sandbox)await saveDraft();if((live||sandbox)&&!customerSignedIn()){if(live)openPeekaa();else showMemberDialog(submit);throw Error('Sign in with Peekaa before checkout. Your bag is saved.')}const lines=payable();if(!lines.length||lines.some(i=>i.catalogOnly||i.qty>i.available))throw Error('Review available quantities in your bag.');
if(live){
 const payload={items:lines.map(({id,qty})=>({id,qty})),total:total(b.method),method:b.method,policy:state.settings.returns};
 if(b.method==='Delivery'){
  payload.recipient=b.recipient.trim();payload.phone=b.phone.trim();
  payload.destination=formatSingaporeAddress({street:b.addressStreet.trim(),building:b.addressBuilding.trim(),unit:b.addressUnit.trim(),postal:b.addressPostal.trim()});
 }else payload.pickup=state.settings.pickup;
 // Retain only a request fingerprint and a random retry token in this tab.
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([peekaaMember.id,payload])));
 const key='sqn-retry-'+Array.from(new Uint8Array(hash)).join('.');
 const attempt=sessionStorage.getItem(key)||crypto.randomUUID();sessionStorage.setItem(key,attempt);
 if(!sessionStorage.writable()){showProblem(storageNotice);return}
 let result;
 try{result=await api('checkout',{...payload,attempt})}
 catch(err){if(err.status===409)sessionStorage.removeItem(key);throw err}
 sessionStorage.setItem('saqina-pending-order',result.orderId);sessionStorage.setItem('sqn-pending-key',key);
 location.assign(result.redirect);return
}
let purchase;const orderKey='saqina-attempt-'+JSON.stringify([lines.map(i=>[i.id,i.qty]),total(b.method),b.method,b.path,b.alias]);const order=sessionStorage.getItem(orderKey)||crypto.randomUUID();sessionStorage.setItem(orderKey,order);
if(sandbox){let memberId=null;
 if(!currentMember)throw Error('Sign in with Peekaa to continue.');memberId=currentMember;
 purchase=testPurchase(memberId,total(b.method),b.method==='Delivery'?state.settings.rate:0);if(memberId)purchase.peekaa=await peekaa('sale',{order,memberId,merchandise:purchase.total-purchase.delivery,delivery:purchase.delivery})}
const stage='Pre-order confirmed';state.orders.unshift({purchase,id:order,total:total(b.method),items:lines,stage,method:b.method,destination:b.method==='Pickup'?state.settings.pickup:(b.destination||'Sample delivery address'),history:[{stage,created:new Date()}]});for(const i of lines)state.products.find(p=>p.id===i.id).available-=i.qty;bag={};await saveDraft({destination:'',method:'Delivery',path:'member'});persist();sessionStorage.removeItem(orderKey);location.hash='orders';message('Sample pre-order placed')}
await render()}catch(e){
 if(purchasing&&e.status!==401){
  setBusy(false);
  if(e.status===409||e.status===400){await render();showProblem(e.message,null,true)}
  else showProblem('We couldn’t open payment. Check My orders before trying again.',null,true);
 }else{
  message(e.message);
  if(e.status===401&&live){await render();scrollToSection($('#peekaa-checkout-gate'))}
 }
}finally{if(purchasing)setBusy(false);submit.disabled=false}});
// A restricted browser can block notifications. Shopping must still work.
const workerRegistration=(async()=>{
 try{return await navigator.serviceWorker?.register('/sw.js')}catch{return null}
})();
if(sharedSignIn && live && location.origin==='https://saqinahouse.com'){
 await firstMember;
 if(location.hash==='#account'&&!customerSignedIn())openPeekaa(true);
}
const initialRoute=location.hash;
await render();
if(initialRoute===location.hash && (initialRoute.startsWith('#category/')||initialRoute==='#collection')){
 scrollToSection(main.querySelector('#collection'),false);
}
if(returned!==null){
 if(customerSignedIn() && returned===peekaaMember.id)message('Signed in with Peekaa');
 else returnProblem();
}
}
