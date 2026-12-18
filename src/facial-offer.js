import {categoryOf} from './product-categories.js';
import {menuCatalog} from './menu-catalog.js';
import {merchandiseTotal} from './member-pricing.js';

export const facialDeal = 'Spend S$500 on skincare in one bill and get a FREE Dermafloral 3-in-1 facial';
export const facialTerms = 'Spend S$500 or more on eligible skincare in one bill after discounts.';
const known = new Set(menuCatalog.map(p => p.id));
const face = new Set(['oils','cleansers','toners','serums','moisturisers','masks']);
export function skincare(p) {
  return known.has(p.id) && face.has(categoryOf(p)) && !/body|hair|shampoo/i.test(p.name);
}
// Informational estimate only. No entitlement, checkout or voucher state.
export function estimate(lines, bag, offer) {
  const selected = lines.filter(p => skincare(p) && !p.catalogOnly &&
    Number.isSafeInteger(p.price) && p.price > 0 && Number.isSafeInteger(bag[p.id]) &&
    bag[p.id] > 0 && bag[p.id] <= p.available);
  if (!selected.length) return null;
  const amount = merchandiseTotal(selected.map(p => ({price:p.price,qty:bag[p.id]})),offer);
  return {amount,remaining:Math.max(0,50000-amount)};
}
export function facialPrompt(p) {
  if (!skincare(p)) return '';
  const concern = /sooth|gentle/i.test(p.name) ? 'sensitive' :
    /hydrat|hyaluronic/i.test(p.name) ? 'dry' : /bright/i.test(p.name) ? 'radiance' : 'finder';
  return `<aside class="facial-note facial-promo"><strong>${facialDeal}.</strong>
    <span>Worth S$498. Eligible skincare only, after discounts.</span>
    <a href="#facials/offer">How to claim your free facial →</a>
    <a href="#facials/${concern}">Find a facial for your skin →</a></aside>`;
}
export function offerMeter(lines,bag,offer,money) {
  const stats = estimate(lines,bag,offer);
  if (!stats) return '';
  const {amount,remaining} = stats;
  return `<aside class="facial-note" data-key="facial-estimate">
    <strong>FREE Dermafloral 3-in-1 facial with S$500 in skincare</strong>
    <progress aria-label="Estimated skincare spend" value="${Math.min(amount,50000)}" max="50000"></progress>
    Estimated skincare total after discounts is ${money(amount)}. ${remaining ? 'Spend '+money(remaining)+' more on eligible skincare in this order.' : 'Your bag meets the S$500 minimum. Book your free facial after purchase.'}
    <br><a href="#facials/offer">How to claim your free facial →</a>
  </aside>`;
}
