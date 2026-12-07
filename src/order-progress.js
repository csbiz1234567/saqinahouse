import {parcelTrackingUrl} from './fulfilment.js';

const singaporeDate=new Intl.DateTimeFormat('en-SG',{timeZone:'Asia/Singapore',day:'numeric',month:'short',year:'numeric'});
function formatDate(value) {
 return value&&Number.isFinite(Date.parse(value))?singaporeDate.format(new Date(value)):'';
}

export function deliveryEstimate(window, latest) {
 const from=formatDate(window?.from), through=formatDate(window?.through||latest);
 if(!through)return '';
 if(!from)return 'Estimated delivery by '+through;
 return 'Estimated delivery '+(from===through?through:from+' – '+through);
}

export function deliveryProgress(order,escape) {
 const date=value=>{const d=new Date(value);return Number.isFinite(+d)?' · '+escape(d.toLocaleString('en-SG',{timeZone:'Asia/Singapore'})):''};
 const timeline=events=>(events||[]).length?'<ol>'+events.map(e=>'<li>'+escape(e.stage||e.next)+date(e.at||e.created||e.time)+'</li>').join('')+'</ol>':'';
 const estimates=order.method==='Delivery'&&order.payment==='Paid'&&
  !['Cancelled','Delivered','Returned','Closed'].includes(order.fulfilment)
  ?(order.items||[]).map(item=>[item.name,deliveryEstimate(item.delivery,item.due)])
    .filter(([,estimate])=>estimate)
    .map(([name,estimate])=>'<li>'+escape(name)+' · '+escape(estimate)+'</li>').join('')
  :'';
 return '<section class="delivery-progress" aria-label="Delivery progress"><h3>Delivery progress</h3><p><strong>'+escape(order.fulfilment||order.stage||'Awaiting confirmation')+'</strong></p>'+(estimates?'<ul aria-label="Delivery estimates">'+estimates+'</ul>':'')+timeline(order.timeline||order.history)+
  (order.parcels||[]).map((p,i)=>{
   const url=parcelTrackingUrl(p.trackingUrl);
   return '<section data-key="parcel-'+i+'"><h4>Parcel '+(i+1)+' · '+escape(p.status)+'</h4><p>'+escape(p.courier)+(p.tracking?' · Tracking reference: '+escape(p.tracking):'')+'</p>'+(url?'<p><a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">Track parcel '+(i+1)+'</a></p>':'')+timeline(p.timeline)+'</section>';
  }).join('')+'</section>';
}
export const trackingRoute=hash=>hash==='#orders'||hash.startsWith('#test-order/');
