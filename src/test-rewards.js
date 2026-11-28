// Local fixture programme. Amounts are integer SGD cents. Delivery earns nothing.
export function testPurchase(memberId, total, delivery) {
  return {memberId, total, delivery, refunds: []};
}

export function refundPurchase(purchase, id, merchandise, delivery = 0) {
  const previous = purchase.refunds.find(refund => refund.id === id);
  if (previous) {
    if (previous.merchandise !== merchandise || previous.delivery !== delivery) throw Error('Refund reference already used.');
    return;
  }
  const retained = remaining(purchase);
  if (![merchandise, delivery].every(n => Number.isSafeInteger(n) && n >= 0) ||
      merchandise + delivery === 0 || merchandise > retained.merchandise || delivery > retained.delivery)
    throw Error('Refund must fit the remaining merchandise and delivery amounts.');
  purchase.refunds.push({id, merchandise, delivery});
}

export function remaining(purchase) {
  return purchase.refunds.reduce((net, r) => ({
    merchandise: net.merchandise - r.merchandise, delivery: net.delivery - r.delivery
  }), {merchandise: purchase.total - purchase.delivery, delivery: purchase.delivery});
}

export function earned(purchase) {
  const value = purchase.memberId ? remaining(purchase).merchandise : 0;
  return {points: Math.floor(value / 100), stamps: value >= 5000 ? 1 : 0};
}

export function wallet(orders, id) {
  let points = 0, stamps = 0;
  for (const {purchase} of orders) {
    if (!id || purchase?.memberId !== id) continue;
    const award = earned(purchase);
    points += award.points;
    stamps += award.stamps;
  }
  return {points, stamps, tier: points >= 50 ? 'Silver' : 'Member'};
}
