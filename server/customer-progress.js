import {parcelTrackingUrl} from '../src/fulfilment.js';

// Customer-facing fulfilment only: staff identities and delivery evidence stay private.
export function customerProgress(order) {
 const event=e=>({stage:e.stage||e.next,at:e.at||e.created||e.time});
 return {...order,
  timeline:(order.timeline||[]).map(event),
  parcels:(order.parcels||[]).map(p=>{
   const trackingUrl=parcelTrackingUrl(p.trackingUrl);
   return {courier:p.courier,tracking:p.tracking,status:p.status,timeline:(p.timeline||[]).map(event),...(trackingUrl?{trackingUrl}:{})};
  })
 };
}
