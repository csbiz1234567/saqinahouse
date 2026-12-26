// Shared between the storefront and API. Unconfigured stores stay enquiry-only.
export function fulfilmentMethods(s){
 const methods=[];
 if(s.delivery_enabled===true&&Number.isSafeInteger(s.rate)&&s.rate>=0)methods.push('Delivery');
 if(s.pickup_enabled===true&&s.pickup?.trim())methods.push('Pickup');
 return methods;
}
export function policyIssues(s){
 const problems=[];
 if(!s.returns?.trim())problems.push('Add the returns policy.');
 if(!s.delivery_enabled&&!s.pickup_enabled)problems.push('Select delivery or pickup.');
 if(s.delivery_enabled&&(!Number.isSafeInteger(s.rate)||s.rate<0))problems.push('Confirm the delivery fee.');
 if(s.pickup_enabled&&!s.pickup?.trim())problems.push('Add the pickup location and instructions.');
 return problems;
}
export const acceptsOrders=s=>s?.checkout_open===true&&!policyIssues(s).length;
export function validContact(name,phone){
 return typeof name==='string'&&name.trim().length>=2&&name.trim().length<=100&&!/[\x00-\x1f]/.test(name)
   &&typeof phone==='string'&&phone.length<=28&&/^(?:\+65)?[3689]\d{7}$/.test(phone.replace(/[ -]/g,''));
}
