import {menuCatalog} from './menu-catalog.js';

const catalogueKeys = new Set(menuCatalog.map(p => p.id));
const pdfKeys = new Set(menuCatalog.filter(p => p.sourcePage).map(p => p.id));
const standardDelivery = {eta:'About 2 days after payment', leadTime:{min_days:2,max_days:2,business:false}};

function validDays(min, max) {
 return Number.isInteger(min)&&Number.isInteger(max)&&min>=0&&min<=max&&max<=365;
}

export function productDelivery(product) {
 const key=product.catalog_key||product.id;
 if(pdfKeys.has(key))return {fixed:true,eta:'Within 1 month after payment',leadTime:{months:1}};
 if(catalogueKeys.has(key))return {fixed:true,...standardDelivery};
 const {min_days,max_days,business}=product;
 return validDays(min_days,max_days)
  ? {eta:product.eta,leadTime:{min_days,max_days,business}}
  : standardDelivery;
}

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
 if(product.months===1){
  const local=new Date(+new Date(date)+28800000);
  const day=local.getUTCDate();
  local.setUTCDate(1);
  local.setUTCMonth(local.getUTCMonth()+2,0);
  local.setUTCDate(Math.min(day,local.getUTCDate()));
  local.setUTCHours(23,59,59,999);
  return {from:null,through:new Date(+local-28800000).toISOString()};
 }
 const {min_days: min, max_days: max, business} = product;
 if(!validDays(min,max))return null;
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
