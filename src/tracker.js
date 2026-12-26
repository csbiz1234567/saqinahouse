import {patchHTML} from './patch-html.js'
import {fulfilmentLabel,buyerLabel} from './fulfilment.js'
const day = date => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Singapore'}).format(new Date(date))
export function tracker(el,orders,E,money,detail,test,state,peekaaSales){
 const today=day(Date.now())
 const dates=orders.concat(test?[]:peekaaSales||[]).sort((a,b)=>Date.parse(b.created_at||b.created)-Date.parse(a.created_at||a.created)).map(o=>({...o,date:day(o.created_at||o.created),customer:buyerLabel(o)}))
 let html=`<div class="box pad" data-key="sales-filters"><div class="filters">
 <label data-key="sales-source" ${test?'hidden':''}>Source<select id="source"><option value="">All sources</option><option>Website</option><option>Peekaa</option></select></label>
 <label data-key="sales-period">Period<select id="period"><option>All time</option><option>Today</option><option>Last 7 days</option><option>This month</option><option>Custom</option></select></label>
 <label data-key="sales-from">From<input type="date" id="from"></label><label data-key="sales-through">Through<input type="date" id="through"></label>
 <label data-key="sales-payment">Payment<select id="payment"><option value="">All payments</option>${[...new Set(dates.map(o=>o.payment))].map(v=>'<option>'+E(v)+'</option>').join('')}</select></label>
 <label data-key="sales-search">Search<input type="search" placeholder="Order, customer or product"></label>
 <button type="button" id="reset-sales">Clear filters</button></div><p aria-live="polite"></p></div><div class="results" data-key="sales-results"></div>`
 if(!detail){
  const week=dates.filter(o=>o.payment==='Paid'&&o.date>=day(Date.now()-6*86400000)&&o.date<=today)
  html=('<div class="box pad brief"><div><h3>Past 7 days</h3><strong>'+money(week.reduce((n,o)=>n+Number(o.total),0))+'</strong> · '+week.length+' paid orders · '+(test?'Stripe test':peekaaSales?'Website + Peekaa':'Website only')+'</div>'+(test?'':'<a target="_blank" rel="noopener" href="https://www.peekaa.asia/business#/dashboard">Open Peekaa dashboard ↗</a>')+'</div><h2>Performance</h2>')+html
 }
 patchHTML(el,html,{preserve:['.results']})
 const $=s=>el.querySelector(s),from=$('#from'),to=$('#through'),period=$('#period'),payment=$('#payment'),search=$('[type=search]')
 const source=$('#source')
 if(test||peekaaSales===undefined)source.parentElement.remove()
 else if(!peekaaSales){source.lastElementChild.disabled=true;el.insertAdjacentHTML('afterbegin','<div class="notice">Peekaa unavailable. Showing website sales only. Refresh to retry.</div>')}
 const controls=[period,from,to,payment,search,source]
 controls.forEach((field,i)=>{if(state[i]!=null)field.value=state[i]})
 // A previously selected Peekaa filter must not hide all website orders during an outage.
 if(peekaaSales===null&&source.value==='Peekaa')source.value=''
 function update(){
  controls.forEach((field,i)=>{state[i]=field.value})
  const target=$('.results')
  if(from.value&&to.value&&from.value>to.value){$('p').textContent='Choose an end date on or after the start date.';patchHTML(target,'');return}
  const list=dates.filter(o=>(!source.value||(o.source||"Website")===source.value)&&(!from.value||o.date>=from.value)&&(!to.value||o.date<=to.value)&&(!payment.value||o.payment===payment.value)&&[o.id,o.customer,...o.items.map(i=>i.name)].join(' ').toLowerCase().includes(search.value.trim().replace(/^#/,'').toLowerCase()))
  $('p').textContent=(test?'Stripe test orders':source.value||(peekaaSales?'Website + Peekaa':'Website orders'))+' · '+(from.value||'Beginning')+' – '+(to.value||'Latest')+' · Singapore order dates · '+list.length+' matching'
  const paid=list.filter(o=>o.payment==='Paid'),amount=paid.reduce((a,o)=>a+Number(o.total),0)
  const web=paid.filter(o=>!o.source||o.source==='Website')
  const refunded=web.reduce((sum,o)=>sum+Number(o.refunded_cents||0),0)
  const retained=web.reduce((sum,o)=>sum+Number(o.total),0)-refunded
  const products=new Map()
  for(const o of paid)for(const i of o.items)if(!o.source||i.type==="retail")products.set(i.name,(products.get(i.name)||0)+Number(i.qty))
  const metrics=[['Paid sales',money(amount)],['Paid orders',paid.length],['Average paid order',paid.length?money(Math.round(amount/paid.length)):'—'],['Units ordered',[...products.values()].reduce((x,y)=>x+y,0)]]
  let results='<div class="metrics">'+metrics.map(([label,n])=>'<div class="metric"><span>'+label+'</span><b>'+n+'</b></div>').join('')+'</div><p>Paid totals include discounts and delivery charges where applicable, before refunds. Units include returns.</p>'+(refunded?'<p>Website refunds · '+money(refunded)+'　Website sales after refunds · '+money(retained)+'</p>':'')+
   (!detail?'<div class="box pad"><h3>Top products by paid units</h3>'+([...products].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,n])=>'<p>'+E(name)+' · '+n+'</p>').join('')||'<p>No paid orders in this selection.</p>')+'<button data-do="nav:6">Sales tracker →</button></div>':
   '<div class="box ledger"><table><thead><tr><th>Order / date</th><th>Source / customer</th><th>Items</th><th>Payment</th><th>Fulfilment</th><th>Order total</th></tr></thead><tbody>'+list.map(o=>`<tr data-order-id="${E((o.source||'Website')+':'+o.id)}"><td>${o.source?'#'+E(o.id.slice(0,8)):'<button data-do="sale:'+E(o.id)+'">#'+E(o.id.slice(0,8))+'</button>'}<br>${o.date}</td><td>${o.source?"Peekaa":"Website · "+E(o.customer)}</td><td>${o.items.map(i=>E(i.name)+' × '+Number(i.qty)).join('<br>')}</td><td>${E(o.payment)}${o.payment_method?'<br>'+E(o.payment_method==='paynow'?'PayNow':'Card'):''}${o.refunded_cents?'<br>Refunded '+money(o.refunded_cents):''}</td><td>${E(test&&o.fulfilment==='Delivered'?'Completed':fulfilmentLabel(o,o.fulfilment))}</td><td>${money(o.total)}</td></tr>`).join('')+'</tbody></table>'+(!list.length?'<p class="pad">No matching orders.</p>':'')+'</div>')
  if(!detail&&paid.length)results+=trends(paid,money)
  patchHTML(target,results)
 }
 period.onchange=()=>{
  if(period.value==='Custom')return
  from.value=['',today,day(Date.now()-6*86400000),today.slice(0,8)+'01'][period.selectedIndex]
  to.value=from.value?today:''
  update()
 }
 from.onchange=to.onchange=()=>{period.value='Custom';update()}
 source.onchange=payment.onchange=search.oninput=update
 $('#reset-sales').onclick=()=>{source.selectedIndex=period.selectedIndex=payment.selectedIndex=0;search.value='';period.onchange()}
 update()
}

function trends(paid,money){
 const days=Array(7).fill(0),buckets=new Map()
 const byMonth=paid.length&&Date.parse(paid[0].date)-Date.parse(paid.at(-1).date)>86400000*31
 for(const o of paid){
  days[new Date(o.date).getUTCDay()]++
  const date=o.date.slice(0,byMonth?7:10)
  buckets.set(date,(buckets.get(date)||0)+Number(o.total))
 }
 const chart=(title,data,format)=>{
  const max=Math.max(1,...data.map(x=>x[1]))
  return '<section class="box pad"><h3>'+title+'</h3>'+data.map(([label,value])=>'<div class="trend"><span>'+label+'</span><meter min="0" max="'+max+'" value="'+value+'"></meter><b>'+format(value)+'</b></div>').join('')+'</section>'
 }
 return '<h2>Understand your business</h2><div class="trends">'+chart('Busiest days · paid orders',['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i)=>[d,days[(i+1)%7]]),String)+chart('Revenue over time · '+(byMonth?'monthly':'daily'),[...buckets].reverse(),money)+'</div>'
}
