import {categoryOf} from './product-categories.js';
import {menuCatalog} from './menu-catalog.js';
import {merchandiseTotal} from './member-pricing.js';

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
  return '<aside class="facial-note"><a href="#facials/'+concern+'">Find a facial for your skin →</a><br>Spending S$500 on skincare in one bill? <a href="#facials/offer">Check the Dermafloral offer</a> before purchase.</aside>';
}
export function offerMeter(lines,bag,offer,money) {
  const stats = estimate(lines,bag,offer);
  if (!stats) return '';
  const {amount,remaining} = stats;
  return `<aside class="facial-note" data-key="facial-estimate">
    <strong>Dermafloral · S$500 on one bill</strong>
    <progress aria-label="Estimated skincare spend" value="${Math.min(amount,50000)}" max="50000"></progress>
    ${money(amount)} estimated skincare spend. ${remaining ? money(remaining)+' to S$500.' : 'Check the offer before paying.'}
    <br><a href="#facials/offer">Confirm qualifying products and facial price →</a>
  </aside>`;
}
