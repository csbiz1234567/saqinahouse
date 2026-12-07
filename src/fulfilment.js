export const steps={
 'Awaiting stock':['Packing','Cancelled'],Packing:['Ready to ship','Cancelled'],
 'Ready to ship':['Shipped','Cancelled'],Shipped:['In transit','Out for delivery','Delivery exception','Delivered','Returned'],
 'In transit':['Out for delivery','Delivery exception','Delivered','Returned'],
 'Out for delivery':['Delivery exception','Delivered','Returned'],
 'Delivery exception':['In transit','Out for delivery','Delivered','Returned'],Delivered:['Returned']
}
export function due(date,p){
 if(p.max_days==null)return null
 const d=new Date(+new Date(date)+28800000)
 for(let n=p.max_days;n>0;){d.setUTCDate(d.getUTCDate()+1);if(!p.business||![0,6].includes(d.getUTCDay()))n--}
 d.setUTCHours(23,59,59,999)
 return new Date(+d-28800000).toISOString()
}
export function deliveryWindow(date, product) {
 const {min_days: min, max_days: max, business} = product;
 if(!Number.isInteger(min)||!Number.isInteger(max)||min<0||min>max||max>365)return null;
 return {from:due(date,{max_days:min,business}),through:due(date,product)};
}

export function parcelTrackingUrl(value) {
 if(typeof value!=='string'||value.length>2000)return null;
 try {
  const url=new URL(value);
  return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;
 } catch {return null;}
}

export function remaining(o){
 return o.items.map(i=>({...i,qty:i.qty-o.parcels.reduce((n,p)=>n+(p.units[i.id]||0),0)})).filter(i=>i.qty>0)
}
