// The Stripe sandbox accepts percentage benefits on its dedicated test item.
export const testOilPrice = 2000;
export function currentReward(item) {
  return !item.expires || Date.parse(item.expires) > Date.now();
}
export function eligibleBenefits(wallet) {
  if (!wallet?.joined || wallet.unavailable) return [];
  return (wallet.benefits || []).filter(v => v.id && v.available && currentReward(v)
    && Number.isInteger(v.percent) && v.percent > 0 && v.percent <= 100);
}
export function voucherTotals(qty, benefit) {
  const subtotal = qty * testOilPrice;
  const discount = Math.round(subtotal * benefit.percent / 100);
  return {subtotal, discount, total: subtotal - discount};
}
