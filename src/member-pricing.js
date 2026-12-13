// Stable Saqina VIP plan identifier. Earned tiers and reward points never qualify.
const vipPlan='7e33cc99-fd24-4d97-bcfb-c2acfa515852';
export function vipEligible(wallet,now=Date.now()){
 const m=wallet?.membership;
 return wallet?.joined===true && !wallet.unavailable && m?.active===true &&
  m.plan_id===vipPlan && m.paid_cents===9900 && m.discount_percent===20 &&
  Date.parse(m.starts_at)<=now && (m.ends_at==='infinity'||Date.parse(m.ends_at)>now);
}
export function productOffer(settings,wallet){
 const publicRate=Number(settings.discount)||0;
 const vip=vipEligible(wallet)&&publicRate<=20;
 return {vip,percent:vip?20:publicRate};
}
export const unitPrice=(price,offer)=>Math.round(price*(100-offer.percent)/100);
export function merchandiseTotal(lines,offer){
 // VIP quantities use the exact price shown on each card. Preserve public promotion rounding.
 if(offer.vip)return lines.reduce((sum,p)=>sum+unitPrice(p.price,offer)*p.qty,0);
 return unitPrice(lines.reduce((sum,p)=>sum+p.price*p.qty,0),offer);
}
