import {fulfilmentMethods,validContact} from './checkout-policy.js';
import {productDelivery,deliveryWindow} from './fulfilment.js';
import {deliveryEstimate} from './order-progress.js';
import {merchandiseTotal} from './member-pricing.js';
import {bagHelp} from './customer-help.js';
import {offerMeter} from './facial-offer.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=cents=>'S$'+(cents/100).toFixed(2);
const methodKey='saqina-fulfilment';
export function rememberMethod(value){
 try{sessionStorage.setItem(methodKey,value)}catch{}
}
export function decideMethod(settings){
 const allowed=fulfilmentMethods(settings);
 let preferred;
 try{preferred=sessionStorage.getItem(methodKey)}catch{}
 return allowed.includes(preferred)?preferred:allowed[0];
}
export function splitBag(items,bag,paused){
 const ready=[],saved=[];
 for(const p of items){
  const qty=bag[p.id];
  if(!Number.isInteger(qty)||qty<1||qty>99)continue;
  const orderable=!paused&&!p.catalogOnly&&Number.isInteger(p.price)&&p.price>0&&p.available>=qty;
  (orderable?ready:saved).push({...p,qty});
 }
 return {ready,saved};
}
// An enquiry records what the shopper wants. Only purchasable items are capped by stock.
export const enquiryItem=(p,paused)=>paused||p.catalogOnly||!(p.price>0)||!(p.available>0);
export const quantityLimit=(p,paused)=>enquiryItem(p,paused)?99:Math.min(99,p.available);
export function quantityControls(p,count,paused=false){
 const control=(label,act,description,disabled=false)=>'<button type="button" data-act="'+act+'" data-id="'+esc(p.id)+'" aria-label="'+description+' '+esc(p.name)+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
 return '<span class="bag-quantity">'+control('−','minus','Decrease quantity of')+'<output>'+count+'</output>'+control('+','add','Increase quantity of',count>=quantityLimit(p,paused))+'</span>';
}
function productLine(p,problem,canReduce=false,paused=false){
 const id=esc(p.id),name=esc(p.name);
 const details=esc([p.size,p.variant].filter(Boolean).join(' · '));
 const picture=p.photo?'<img src="'+esc(p.photo.endsWith('cell-repair-editorial.webp')?'/cell-repair-card.webp':p.photo)+'" alt="">':'';
 const price=problem?'':money(p.price*p.qty);
 return '<article class="purchase-item" data-product-id="'+id+'">'+
 '<a href="#product/'+encodeURIComponent(p.id)+'" tabindex="-1" aria-hidden="true">'+picture+'</a>'+
 '<div><div class="item-title"><a href="#product/'+encodeURIComponent(p.id)+'">'+name+'</a><b>'+price+'</b></div>'+
 (details?'<small>'+details+'</small>':'')+
 (problem?'<strong class="issue">'+esc(problem)+'</strong>':'')+
 (canReduce?'<button type="button" class="use-stock" data-act="use-stock" data-id="'+id+'">Use available quantity</button>':'')+
 '<div class="change-qty">'+quantityControls(p,p.qty,paused)+'<button type="button" data-act="remove" data-id="'+id+'" aria-label="Remove '+name+'">Remove</button></div></div></article>';
}
function savedLines(saved,bag,paused){
 if(!saved.length)return '';
 const help=bagHelp(saved,bag,true,paused);
 return '<section class="purchase-panel kept" data-key="held" id="kept-items" tabindex="-1"><h2>Saved for later</h2><p>'+(paused?'Online ordering is paused. Send your list to check availability.':'These items are excluded from payment.')+'</p>'+
 (paused?help:'')+
 saved.map(p=>{
  const canReduce=!paused&&!p.catalogOnly&&p.price>0&&p.available>0&&p.available<p.qty;
  return productLine(p,paused?'Ask about availability':canReduce?'Only '+p.available+' available':'Currently unavailable',canReduce,paused);
 }).join('')+
 (paused?'':help)+'</section>';
}
function methodOptions(s,method){
 return '<fieldset class="shipping-choices"><legend>How would you like your order?</legend><div>'+
 fulfilmentMethods(s).map(m=>'<label data-key="'+m+'"><input type="radio" name="method" value="'+m+'"'+(m===method?' checked':'')+'><span>'+m+'</span><b>'+(m==='Pickup'||s.rate===0?'Free':money(s.rate))+'</b></label>').join('')+
 '</div></fieldset>';
}
const field=(label,name,attrs)=>'<label class="field-'+name+'"><span>'+label+'</span><input name="'+name+'" '+attrs+'></label>';
function deliveryFields(member){
 if(!member)return '';
 return '<fieldset id="delivery-fields" data-key="delivery-'+esc(member.id)+'"><legend>Delivery details</legend>'+
 field('Recipient name','recipient','required minlength="2" maxlength="100" autocomplete="shipping name"')+
 field('Singapore phone','phone','required type="tel" maxlength="28" autocomplete="shipping tel" inputmode="tel"')+
 field('Singapore postal code','addressPostal','required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="shipping postal-code"')+
 '<div class="postal-help"><small data-address-status role="status"></small><div data-address-choices></div></div>'+
 field('Block and street','addressStreet','required maxlength="140" autocomplete="shipping address-line1"')+
 field('Building (optional)','addressBuilding','maxlength="80" autocomplete="shipping address-line2"')+
 field('Unit (if applicable)','addressUnit','maxlength="40" autocomplete="shipping address-line3"')+
 '<small class="address-note"><span>Check the suggested address. You can correct it manually.</span> <a href="/sg-postal-source.json" target="_blank" rel="noopener">Address source</a></small></fieldset>';
}
function estimateList(ready){
 const now=new Date();
 const estimates=ready.map(p=>{const {leadTime,eta}=productDelivery(p);return deliveryEstimate(deliveryWindow(now,leadTime))||eta});
 const same=new Set(estimates).size===1;
 return '<ul id="checkout-estimates">'+(same?'<li>'+esc(estimates[0])+'</li>':estimates.map((e,i)=>'<li>'+esc(ready[i].name)+' · '+esc(e)+'</li>').join(''))+'</ul>';
}
export function bagPage({ready,saved,bag,settings,member,offer,paused,requests,help,wallet,login,continueTo='#beauty'}){
 const kept=savedLines(saved,bag,paused);
 const heading='<div class="purchase-title"><h1>Your bag</h1><a href="'+esc(continueTo)+'">Continue shopping</a></div>';
 const shell=html=>'<section class="sh-client shopping">'+heading+html+'</section>';
 if(!ready.length)return shell(kept+requests+(kept||requests?'':'<div class="sh-empty"><h2>Your bag is empty.</h2><a class="btn" href="#beauty">Shop skincare</a></div>'));
 const method=decideMethod(settings),subtotal=merchandiseTotal(ready,offer);
 const savings=ready.reduce((sum,p)=>sum+p.price*p.qty,0)-subtotal;
 const extras=offerMeter(ready,bag,offer,money);
 const waiting=member?.wallet?.loading;
 return shell('<form id="checkout" novalidate>'+
 '<section class="purchase-panel products-to-buy"><h2>Order summary</h2>'+
 ready.map(p=>productLine(p)).join('')+
 (savings?'<div class="sum saving"><span>'+(offer.vip?'VIP · 20% off products':'Discount')+'</span><span>−'+money(savings)+'</span></div>':'')+
 (saved.length?'<a class="saved-link" href="#kept-items" data-act="see-saved">Some items are saved for later</a>':'')+'</section>'+
 '<section class="purchase-panel shipping">'+methodOptions(settings,method)+
 '<div id="destination"><div id="pickup-note">'+esc(settings.pickup)+'</div>'+estimateList(ready)+
 (ready.length>1?'<small id="separate-shipping">Items may ship separately.</small>':'')+
 (fulfilmentMethods(settings).includes('Delivery')?deliveryFields(member):'')+'</div></section>'+
 '<section class="purchase-panel confirm"><div class="sum"><span>Subtotal</span><span>'+money(subtotal)+'</span></div>'+
 '<div class="sum"><span id="method-label"></span><span id="fee"></span></div>'+
 '<div class="sum" id="total"><strong>Total</strong><strong id="amount"></strong></div>'+
 '<details id="return-terms"><summary>Returns policy</summary><p>'+esc(settings.returns)+'</p></details>'+
 '<div id="checkout-feedback" tabindex="-1" role="alert" hidden></div>'+
 (member?'<button class="checkout-next" type="submit" '+(waiting?'disabled':'')+'>'+(waiting?'Checking member prices…':'Continue to payment')+'</button><small>Review and pay securely on Stripe.</small>':login)+'</section>'+
 '</form><div class="purchase-extra">'+kept+requests+
 (extras||wallet?'<details><summary>Rewards and offers</summary>'+extras+wallet+'</details>':'')+(kept?'':help)+'</div>');
}
export function updateDelivery(form,method,amount,fee){
 const delivery=method==='Delivery';
 const fields=form.querySelector('#delivery-fields');
 if(fields){fields.hidden=!delivery;fields.disabled=!delivery}
 for(const id of ['checkout-estimates','separate-shipping']){
  const el=form.querySelector('#'+id);if(el)el.hidden=!delivery;
 }
 form.querySelector('#pickup-note').hidden=delivery;
 form.querySelector('#method-label').textContent=method;
 form.querySelector('#fee').textContent=delivery&&fee?money(fee):'Free';
 form.querySelector('#amount').textContent=money(amount);
}
export function deliveryError(data){
 if(data.method!=='Delivery')return;
 if((data.recipient||'').trim().length<2)return ['recipient','Enter the recipient’s full name.'];
 if(!validContact(data.recipient,data.phone))return ['phone','Enter an 8-digit Singapore phone number.'];
 if(!/^\d{6}$/.test(data.addressPostal||''))return ['addressPostal','Enter a 6-digit postal code.'];
 if(!data.addressStreet?.trim())return ['addressStreet','Enter your block and street.'];
}
