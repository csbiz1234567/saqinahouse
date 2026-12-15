import {facialGuide,selectConcern} from './facial-guide.js';
const sessions = new Map([
 ['raspberry','Purlés 128 Raspberry · S$98'],
 ['boosters','Full facial with two boosters · S$150'],
 ['pn','PN Nucleo Vital · S$398 trial / S$598 regular'],
 ['perfect','Purlés Perfect Skin · S$480'],
 ['derma','Dermafloral 3-in-1 · S$498']
]);
export const isFacial = hash => hash === '#facials' || hash.startsWith('#facials/');
const key = 'saqina-facial-requests-v1';
export function requests(){
 const saved = new Set((sessionStorage.getItem(key)||'').split(','));
 return [...sessions.keys()].filter(id=>saved.has(id));
}
export function setRequest(id,add){
 if(!sessions.has(id))return;
 const ids = new Set(requests());
 if(add)ids.add(id);else ids.delete(id);
 sessionStorage.setItem(key,[...ids].join(','));
}
const requestLabel = id => requests().includes(id)?'View request in bag':'Save facial to bag';
function requestButton(id){
 return `<button type="button" data-act="facial-add" data-id="${id}">${requestLabel(id)}</button>`;
}
export function requestSummary(){
 const ids=requests();
 if(!ids.length)return '';
 const names=ids.map(id=>sessions.get(id));
 const msg=encodeURIComponent('Hi Saqina House, could you confirm prices and appointment times for '+names.join(', ')+'?');
 return `<section class="facial-note facial-requests"><strong>Facial requests</strong>
 <p>Saved in this tab. Booking and payment are separate from skincare checkout.</p>
 ${ids.map((id,i)=>`<div>${names[i]} <button type="button" data-act="facial-remove" data-id="${id}" aria-label="Remove ${names[i]}">Remove</button></div>`).join('')}
 <a target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=${msg}">Request appointment via WhatsApp ↗</a></section>`;
}
export function updateFinder(scroll=false){
 const root=document.querySelector('.facials');
 if(!root)return;
 const choices=[...root.querySelectorAll('#finder nav a')];
 const selected=choices.find(a=>a.hash===location.hash)||choices[0];
 for(const link of choices)link.setAttribute('aria-current',String(link===selected));
 const filter=selected.hash.split('/')[1];
 const guideLink=root.querySelector('#matching-guide');
 guideLink.hidden=selected===choices[0]||filter==='offer';
 guideLink.href='#facials/skin-guide/'+filter;
 const cards=[...root.querySelectorAll('[data-focus]')];
 for(const card of cards)card.hidden=selected!==choices[0]&&!card.dataset.focus.split(' ').includes(selected.hash.split('/')[1]);
 root.querySelector('#result').textContent=selected===choices[0]?'':selected.textContent+' · '+cards.find(c=>!c.hidden).querySelector('h3').textContent;
 for(const b of root.querySelectorAll('[data-act="facial-add"]'))b.textContent=requestLabel(b.dataset.id);
 if(scroll){
  const section=location.hash.split('/')[1];
  const focus=section==='skin-guide'?location.hash.split('/')[2]:section;
  selectConcern(root,focus==='radiance'?'tone':focus);
  if(!section)window.scrollTo(0,0);
  else root.querySelector(['packages','skin-guide','comparisons'].includes(section)?'#'+section:'#finder').scrollIntoView();
 }
}
export function facialView(pair,product){
 return `<section class="facials" data-key="facials">
 <nav class="facial-nav" aria-label="Treatment navigation"><a href="#shop">← Home</a><a href="#beauty">Shop skincare</a><a href="#facials/packages">Full facial</a><a href="#bag">View bag →</a></nav>
<section class="hero">
<div><small>Singapore &nbsp; / &nbsp; Beauty studio</small><h1>Facial <i>treatments</i></h1>
<p>Choose a single session from S$98 or explore a full facial with two boosters.</p>
<a class="button" href="#facials/finder">Find my facial ↓</a> <a href="#facials/skin-guide">Product guide ↓</a> &nbsp; <a href="#facials/comparisons">Before &amp; after ↓</a></div>
<img src="/facial-ritual.jpg" alt="A facial mask being applied with a soft brush"></section>
${facialGuide(product)}
<section id="finder"><small>The facial finder</small><h2>Choose your facial</h2>
<nav aria-label="Filter by skin concern">
<a href="#facials/finder" aria-current="true">All facials</a><a href="#facials/sensitive">Sensitive skin</a><a href="#facials/dry">Dryness</a><a href="#facials/radiance">Dullness</a><a href="#facials/tone">Uneven tone</a><a href="#facials/lines">Fine lines</a><a href="#facials/offer">Skincare offer</a></nav>
<p id="result" role="status"></p><a hidden id="matching-guide">See matching skincare ↑</a></section>
<div class="grid">
<article id="raspberry" data-focus="sensitive">
<div class="visual"></div><div class="copy"><small>Normal &amp; sensitive skin</small>
<h3>Purlés 128 Raspberry Concentrate</h3>
<p class="price">S$98 <span>per session</span></p>
<p>Raspberry concentrate paired with nano-needling. If your skin is sensitive, check with our team before choosing this technique.</p>
<p class="note">Full facial with two boosters · S$150 total</p>
${requestButton('raspberry')}<a class="ask" target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=Hi%20Saqina%2C%20could%20I%20compare%20the%20S%2498%20Raspberry%20session%20and%20S%24150%20two-booster%20facial%3F">Compare both options ↗</a>
<a href="#category/moisturisers">Explore moisturisers →</a>${pair('youxi-3-43')}</div></article>
<article id="pn" data-focus="dry tone lines">
<div class="visual"></div><div class="copy"><small>Hydration &amp; uneven tone</small>
<h3>PN Nucleo Vital</h3><p class="price">S$398 <span>first trial</span></p>
<p>Ask about this facial with hyaluronic acid and PDRN if dryness, uneven tone or the appearance of fine lines is your priority.</p>
<p class="note">Regular session S$598 · Save S$200 on your first trial</p>
${requestButton('pn')}<a class="ask" target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=Hi%20Saqina%2C%20am%20I%20eligible%20for%20the%20S%24398%20PN%20Nucleo%20Vital%20trial%3F">Check trial eligibility ↗</a>
<a href="#category/serums">Explore serums →</a>${pair('youxi-3-73')}</div></article>
<article id="perfect" data-focus="radiance">
<div class="visual"></div><div class="copy"><small>Texture &amp; radiance</small>
<h3>Purlés Perfect Skin</h3><p class="price">S$480 <span>per session</span></p>
<p>For skin that feels rough or looks dull, this facial focuses on a softer feel and a more luminous finish.</p>
${requestButton('perfect')}<a class="ask" target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=Hi%20Saqina%2C%20when%20is%20the%20S%24480%20Purl%C3%A9s%20Perfect%20Skin%20facial%20available%3F">Check availability ↗</a>
<a href="#category/masks">Explore face masks →</a>${pair('youxi-3-61')}</div></article>
<article id="derma" data-focus="offer">
<div class="visual"></div><div class="copy"><small>Skincare purchase offer</small>
<h3>Dermafloral 3-in-1</h3><p class="price">S$498 <span>per session</span></p>
<p>This treatment features BioVita Exosome Skin Solution. Planning to restock your skincare? Ask about the offer before you pay.</p>
<p class="note">S$500 in skincare on one bill. Confirm qualifying items and the final facial price with us.</p>
${requestButton('derma')}<a class="ask" target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=Hi%20Saqina%2C%20which%20products%20count%20towards%20S%24500%20on%20one%20bill%20and%20what%20will%20I%20pay%20for%20Dermafloral%3F">Confirm the offer ↗</a>
<a href="#beauty">Shop skincare →</a>${pair('sqn-lumiere')}</div></article>
</div>
<section id="packages"><div><small>Full facial &nbsp; / &nbsp; One visit</small><h2>Two boosters, one facial</h2>
<p>Choose the S$150 full facial or the S$98 Raspberry session. Ask which boosters are available before booking.</p>
${requestButton('boosters')}<br><a target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=Hi%20Saqina%2C%20which%20boosters%20can%20I%20choose%20for%20the%20S%24150%20full%20facial%3F">Ask about boosters ↗</a></div>
<div><small>Appointments</small><h2>Plan your visit</h2><p>For the facials above, confirm your treatment, price and time on WhatsApp. Peekaa lists separate services at different prices.</p>
<a class="button" target="_blank" rel="noopener noreferrer" href="https://www.peekaa.asia/#/b/saqina-house">Other services on Peekaa ↗</a> <a target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=Hi%20Saqina%2C%20could%20you%20help%20me%20choose%20a%20facial%3F">WhatsApp us ↗</a></div></section>

 <nav class="facial-nav"><a href="#shop">← Home</a><a href="#bag">View bag →</a></nav>
 </section>`;
}
