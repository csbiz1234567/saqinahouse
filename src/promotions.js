// Display offers separately from the optional storewide price override.
// A saved item is not a purchase. Eligibility is checked after payment.
export function promotions(){
 return `<section class="offers">
 <h1>Promotions</h1>
 <article class="gift">
 <img src="/facial-ritual.jpg" alt="">
 <div><small>One session worth S$498</small>
 <h2>Spend S$500 on skincare in one bill and get a FREE Dermafloral 3-in-1 facial.</h2>
 <p>Eligible skincare only. Your total must reach S$500 after discounts.</p>
 <a href="#facials/offer">How to claim your free facial →</a></div></article>
 <div class="offer-list">
 <article><h2>Saqina VIP · 20% off products</h2>
 <p>Lifetime membership costs S$99 once. Sign in after payment and activation to see your member prices.</p>
 <a target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=Hi%20Saqina%20House%2C%20how%20do%20I%20join%20the%20S%2499%20lifetime%20VIP%20membership%3F">Ask how to join on WhatsApp ↗</a><br>
 <a href="#account">Check my membership →</a></article>
 <article><h2>PN Nucleo Vital</h2><p>Regular session S$598 · Save S$200 on your first trial</p>
 <a href="#facials/dry">First trial S$398 →</a></article>
 <article><h2>Purlés 128 Raspberry Concentrate</h2><a href="#facials/sensitive">S$98 per session →</a></article>
 <article><h2>Full facial with two boosters</h2><a href="#facials/packages">S$150 total →</a></article>
 <article><h2>Purlés Perfect Skin</h2><a href="#facials/radiance">S$480 per session →</a></article>
 </div><a href="#beauty">Shop skincare →</a></section>`;
}
