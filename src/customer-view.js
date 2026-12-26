import {vipEligible} from './member-pricing.js';
import {parcelTrackingUrl,fulfilmentLabel} from './fulfilment.js';
import {deliveryEstimate} from './order-progress.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=cents=>'S$'+(cents/100).toFixed(2);
const date=value=>value && Number.isFinite(Date.parse(value))?new Date(value).toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Singapore'}):'';
const icons={
 box:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5',
 truck:'M2 17V5h12v12H8m6-9h4l4 5v4h-2m-6 0h2 M8 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M20 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
 bag:'M5 7h14l2 14H3z M9 10V6a3 3 0 0 1 6 0v4',
 heart:'M12 21 3 12C-3 4 7 0 12 7c5-7 15-3 9 5z',
 tick:'m5 12 4 4L19 6',
 arrow:'M4 12h16m-6-6 6 6-6 6',
 refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',
 gift:'M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8C1 8 7-4 12 8c11 0 5-12 0 0'
};
export const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
export function signInView(orders){
 return `<section class="sh-client sh-invite"><div><span class="sh-kicker">Saqina House</span><h1>Sign in with Peekaa</h1><p>${orders?'Use the account you ordered with to see your purchases and track your parcels.':'See your rewards, track orders and pick up where you left off.'}</p>
 <button data-act="peekaa-shop-login">Sign in or create an account ${icon('arrow')}</button>
 <p class="sh-note">After sign-in, you’ll return to Saqina House.</p><a href="#beauty">Continue shopping</a></div></section>`;
}
export function accountView(member,walletHtml,orders,failed){
 const first=member.name?.trim().split(/\s+/)[0];
 const latest=orders[0];
 const links=[['orders','box','My orders',failed?'Check order status':latest?'Latest order · '+orderStatus(latest):'Track deliveries and view receipts'],['wishlist','heart','Wish list','Your saved favourites'],['bag','bag','Shopping bag','Review your items']];
 return `<section class="sh-client"><div class="sh-welcome"><span class="sh-kicker">My account</span>
 <h1>${first?'Hello, '+esc(first):'Welcome back'}</h1><a href="#beauty">Continue shopping ${icon('arrow')}</a></div>
 <div class="sh-columns"><section class="sh-rewards"><h2>${icon('gift')} My rewards</h2>${vipEligible(member.wallet)?'<p><strong>Saqina VIP · 20% off products</strong>'+(member.wallet.membership.ends_at==='infinity'?' · Lifetime':'')+'</p>':''}${walletHtml}</section>
 <nav aria-label="My shopping">${links.map(([url,symbol,title,detail])=>`<a href="#${url}">${icon(symbol)}<span>${title}<small>${esc(detail)}</small></span>${icon('arrow')}</a>`).join('')}</nav></div>
 <button class="sh-text" data-act="peekaa-shop-logout">Sign out of this shop</button></section>`;
}
const complete=new Set(['Delivered','Collected','Picked up','Completed']);
const stopped=new Set(['Partially returned','Cancelled','Returned','Refunded','Payment expired','Failed','Expired']);
function orderStatus(o){
 if(o.processing)return 'Payment processing';
 if(o.refunded_cents>0&&o.refunded_cents===o.total)return 'Refunded';
 const states=[o.payment,o.fulfilment,o.stage];
 const status=states.find(s=>stopped.has(s)) || (o.payment && !['Paid','Partially refunded'].includes(o.payment)?o.payment:null) || o.fulfilment || o.stage || 'Awaiting confirmation';
 return ({Pending:'Awaiting payment',Expired:'Payment expired',Closed:'Partially returned'})[status] || fulfilmentLabel(o,status);
}
function progress(o,status){
 if(stopped.has(status)||['Split shipment','Delivery exception','Partial pickup','Pickup issue'].includes(status)||o.payment!=='Paid')return '';
 const pickup=o.method==='Pickup';
 const steps=pickup?['Confirmed','Preparing','Ready','Collected']:['Confirmed','Preparing','Shipped','Delivered'];
 const step=complete.has(status)?3:/shipped|out for delivery|in transit|ready for (pickup|collection)/i.test(status)?2:/pack|prepar|ordered overseas|arrived|ready to ship/i.test(status)?1:0;
 return `<ol class="sh-steps" aria-label="Order progress">${steps.map((text,i)=>`<li class="${i<=step?'reached':''}" ${i===step?'aria-current="step"':''}><span>${i<=step?icon('tick'):''}</span>${text}</li>`).join('')}</ol>`;
}
function history(o,parcels){
 const entries=new Map();
 function add(events,prefix=''){
  for(const e of events||[]){
   const stage=e.stage||e.next, at=e.at||e.created||e.time;
   if(!stage)continue;
   const key=[prefix,stage,Date.parse(at)].join('|');
   entries.set(key,{stage:prefix+fulfilmentLabel(o,stage),at});
  }
 }
 add(o.history);add(o.timeline);
 parcels.forEach((p,i)=>add(p.timeline,parcels.length>1?'Parcel '+(i+1)+' · ':''));
 return entries.size?`<h3>Order updates</h3><ul class="sh-history">${[...entries.values()].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).map(e=>`<li>${esc(e.stage)}<time>${date(e.at)}</time></li>`).join('')}</ul>`:'';
}
function tracking(p,i,multi){
 const href=parcelTrackingUrl(p.trackingUrl);
 const description=[multi?'Parcel '+(i+1)+' · '+(p.status||''):'',p.courier,p.tracking].filter(Boolean).join(' · ');
 if(!description&&!href)return '';
 return `<div class="sh-track"><span>${esc(description)}</span>${href?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="Track parcel ${i+1}">Track parcel${multi?' '+(i+1):''} ↗</a>`:''}</div>`;
}
export function orderCard(o){
 const items=o.items||[],parcels=o.parcels||[],status=orderStatus(o);
 const delivered=complete.has(status),pickup=o.method==='Pickup';
 const estimates=!pickup&&!delivered&&status!=='Delivery exception'&&!stopped.has(status)&&o.payment==='Paid'?items.map(i=>deliveryEstimate(i.delivery,i.due)).filter(Boolean):[];
 const same=estimates.length===items.length&&new Set(estimates).size===1;
 const estimate=same?estimates[0]:estimates.length?'Items may arrive separately':'';
 const arrived=delivered?[...(o.timeline||[]),...(o.history||[])].find(e=>fulfilmentLabel(o,e.stage)===status):null;
 const when=arrived?date(arrived.at||arrived.created):'';
 const trackingRows=parcels.map((p,i)=>tracking({...p,status:fulfilmentLabel(o,p.status)},i,parcels.length>1)).join('');
 return `<article class="sh-order" data-order-id="${esc(o.id)}">
 <header><span>Order #${esc(o.id.slice(0,8).toUpperCase())}${o.created?' · '+date(o.created):''}</span><strong>${money(o.total)}</strong></header>
 <div class="delivery-progress"><h2>${icon(delivered?'tick':pickup?'bag':'truck')}${esc(status)}</h2>
 ${estimate||when?`<p>${esc(estimate||when)}</p>`:''}${progress(o,status)}</div>
 ${items.map(i=>`<div class="sh-item">${i.photo&&/^\/(?!\/)/.test(i.photo)?`<img src="${esc(i.photo)}" width="64" height="64" alt="">`:icon('box')}<div><strong>${esc(i.name)}</strong><small>${esc([i.size,i.variant,'Qty '+i.qty].filter(Boolean).join(' · '))}</small>${!same&&estimates.length?'<small>'+esc(deliveryEstimate(i.delivery,i.due))+'</small>':''}</div></div>`).join('')}
 ${o.can_resume&&!o.processing&&o.payment==='Pending'?'<button type="button" data-act="resume-checkout" data-id="'+esc(o.id)+'">Resume payment</button>':''}
 ${trackingRows||(!pickup&&o.tracking_number?tracking({courier:o.carrier,tracking:o.tracking_number},0,false):'')}
 <details><summary>View details</summary><div class="sh-detail"><div>${esc(pickup?'Collection':'Delivery')}${o.destination?' · '+esc(o.destination):''}</div>
 ${o.payment?'<div>Payment · '+esc(o.payment)+(o.refunded_cents?' · Refunded '+money(o.refunded_cents):'')+'</div>':''}${history(o,parcels)}</div></details></article>`;
}
// A redirect says where the shopper came from. Only their verified order confirms payment.
export function checkoutResult(order,outcome){
 if(!order)return '';
 const reference='#'+esc(order.id.slice(0,8).toUpperCase());
 let title,body;
 if(order.refunded_cents||!['Pending','Expired','Paid'].includes(order.payment)||order.fulfilment==='Cancelled'&&order.payment==='Paid')return '';
 if(order.payment==='Paid'){
  title='Payment received';
  body=order.method==='Pickup'?'We’ll prepare your order. Check here before you collect it.':'Your order is confirmed. Track delivery here.';
 }else if(order.payment==='Expired'){
  title='Payment expired';
  body='Your reservation ended. Check your bag for current availability.';
 }else if(order.processing||outcome==='success'){
  title='Checking payment';
  body='Please don’t pay again. This page will update when your payment is confirmed.';
 }else{
  title='Payment not completed';
  body=order.can_resume?'Resume the payment below to finish this order.':'Refresh to check the latest status before trying again.';
 }
 return '<section id="payment-result" role="status" class="'+(order.payment==='Paid'?'received':'waiting')+'"><b>'+title+'</b><span>'+reference+' · '+money(order.total)+'</span><p>'+body+'</p>'+(order.payment==='Expired'?'<a href="#bag">Return to bag</a>':'')+'</section>';
}
export function ordersView(orders,failed,alerts,returning){
 const selected=orders.find(o=>o.id===returning?.id);
 const checking=selected?.payment==='Pending'&&returning?.outcome==='success';
 const list=selected?[{...selected,processing:selected.processing||checking,can_resume:selected.can_resume&&!checking},...orders.filter(o=>o!==selected)]:orders;

 return `<section class="sh-client"><a class="sh-back" href="#account">← My account</a>
 <div class="sh-top"><h1>My orders</h1><button class="sh-text" data-act="refresh-tracking" aria-label="Refresh tracking">${icon('refresh')} Refresh</button></div>
 ${failed?'':checkoutResult(selected,returning?.outcome)}
 <section id="customer-orders">${failed?'<div class="sh-empty"><h2>We couldn’t load your orders</h2><p>Refresh to try again.</p></div>':orders.length?list.map(orderCard).join(''):`<div class="sh-empty">${icon('bag')}<h2>No orders yet</h2><p>Your purchases and delivery updates will appear here.</p><a class="btn" href="#beauty">Explore skincare</a></div>`}</section>
 ${orders.length&&alerts?'<button data-act="alerts" class="sh-text">Get order notifications</button>':''}</section>`;
}

export function memberPanel(member){
 const wallet=member.wallet;
 const name=member.name?.trim()||'Member';
 let summary;
 if(!wallet||wallet.loading)summary='<p role="status">Loading your rewards…</p>';
 else if(wallet.unavailable)summary='<p>Rewards are temporarily unavailable.</p><button data-act="retry-wallet">Try again</button>';
 else if(!wallet.joined)summary='<a href="https://wa.me/6582187571?text=Hi%20Saqina%20House%2C%20how%20can%20I%20join%20your%20rewards%20programme%3F" target="_blank" rel="noopener noreferrer">Ask about joining Saqina House rewards ↗</a>';
 else {
  const tier=typeof wallet.tier==='string'&&wallet.tier.trim()||'Not assigned';
  const balance=wallet.balance;
  const points=balance!=null&&balance!==''&&Number.isFinite(Number(balance))?
   '<b>'+Number(balance).toLocaleString('en-SG')+'</b> '+esc(wallet.unit||'points'):'Balance unavailable';
  summary='<div class="sh-tier"><span>Tier</span><strong>'+esc(tier)+'</strong></div><div class="sh-points">'+points+'</div>';
 }
 return `<div class="sh-card-face"><div class="sh-member-name">${esc(name)}</div>${summary}${vipEligible(wallet)?'<strong>Saqina VIP · 20% off products</strong>':''}</div>
 <a href="#account">${icon('gift')} My account &amp; rewards ${icon('arrow')}</a>
 <a href="#orders">${icon('box')} My orders ${icon('arrow')}</a>
 <button data-act="peekaa-shop-logout">Sign out</button>`;
}
