export function deliveryProgress(order,escape) {
 const date=value=>{const d=new Date(value);return Number.isFinite(+d)?' · '+escape(d.toLocaleString('en-SG',{timeZone:'Asia/Singapore'})):''};
 const timeline=events=>(events||[]).length?'<ol>'+events.map(e=>'<li>'+escape(e.stage||e.next)+date(e.at||e.created||e.time)+'</li>').join('')+'</ol>':'';
 return '<section class="delivery-progress" aria-label="Delivery progress"><h3>Delivery progress</h3><p><strong>'+escape(order.fulfilment||order.stage||'Awaiting confirmation')+'</strong></p>'+timeline(order.timeline||order.history)+
  (order.parcels||[]).map((p,i)=>'<section data-key="parcel-'+i+'"><h4>Parcel '+(i+1)+' · '+escape(p.status)+'</h4><p>'+escape(p.courier)+(p.tracking?' · Tracking reference: '+escape(p.tracking):'')+'</p>'+timeline(p.timeline)+'</section>').join('')+'</section>';
}
export const trackingRoute=hash=>hash==='#orders'||hash.startsWith('#test-order/');
export function receiptProof(storage) {
 try {const proof=JSON.parse(storage.getItem('saqina-receipt'));return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(proof?.order)&&/^cs_test_[a-zA-Z0-9]{24,180}$/.test(proof?.receipt)?proof:null}catch{return null}
}
