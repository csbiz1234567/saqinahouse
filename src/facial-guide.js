import {scrollToSection} from './section-scroll.js';
// The YOUXI chart describes studio pairings. Only link matching catalogue
// entries. The professional 500ml serums are different from base serums.
const collagen = ['rCollagen Firming Kit','youxi-7-42'];
const routines = [
 {key:'tone',label:'Dark spots & dullness',signs:'Uneven tone, dullness or marks left by blemishes.',
  set:['Astaxanthin Rejuvenation Set','youxi-7-12'],serum:['Idebenone Base Serum'],row:878},
 {key:'dry',label:'Dryness',signs:'Skin feels dry or tight, especially after cleansing.',
  set:['Hyaluronic Acid Moisturizing Kit Set','youxi-7-10'],serum:['Low-Molecular HA Base Serum','youxi-4-19'],row:1049},
 {key:'sensitive',label:'Sensitivity',signs:'Skin feels sensitive or looks flushed. Check with us before trying a new formula.',
  set:collagen,serum:['Blue Copper Peptide Base Serum'],row:1219},
 {key:'lines',label:'Fine lines',signs:'Fine lines, especially when skin feels dry or less firm.',
  set:collagen,serum:['Fullerene Base Serum','youxi-4-3'],row:1392},
 {key:'oil',label:'Oil & clogged pores',signs:'Shine, visible pores, uneven texture or frequent blemishes.',
  set:['Lactobionic Acid Oil-Control Set','youxi-7-11'],serum:['Lactobionic Acid Base Serum'],row:1564}
];
const examples = [
 ['cheeks','Three cheek comparisons',45,262,1164,726],
 ['temple','Temple and cheek',87,276,1080,742],
 ['complexion','Forehead and cheeks',28,277,1198,711],
 ['profile','Cheek in profile',31,278,1192,692]
];
let concern='tone', slide=0;
const ask = text=>'https://wa.me/6582187571?text='+encodeURIComponent('Hi Saqina House, '+text);
const chat = (text,label)=>`<a href="${ask(text)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
function pairing(r,product){
 const row=([name,id],title)=>{
  const item=id&&product(id);
  return `<div class="guide-item"><div><small>${title}</small>
   ${item?.details||`<strong>${name}</strong><span>Ask us about availability</span>`}</div>${item?.action||''}</div>`;
 };
 return `<div class="routine" data-routine="${r.key}" ${concern===r.key?'':'hidden'}>
  <div class="guide-intro"><span class="pair-photo" style="background-position: -890px -${r.row}px" aria-hidden="true"></span>
  <p>${r.signs}</p></div>
  ${row(r.set,'Set')}${row(r.serum,'Pair with')}
  <div class="guide-links">${chat('could you check if the '+r.set[0]+' with '+r.serum[0]+' would suit me and confirm the price?','Ask about this pairing')}
  ${r.key==='oil'?'':`<a href="#facials/${r.key}">View facial ↓</a>`}</div>
 </div>`;
}
// Frame the paired photographs together, leaving the original pixels and
// side-by-side order untouched. Opening the dialog shows the entire poster.
function photo([id,label,x,y,w,h],thumb=false){
 return `<span class="compare-frame" style="aspect-ratio:${w}/${h}"><img src="/facial-${id}.jpg" loading="lazy"
 alt="${thumb?'':label+' · Before on the left, after on the right'}"
 style="width:${1254/w*100}%;left:${-x/w*100}%;top:${-y/h*100}%"></span>`;
}
export function facialGuide(product){
 const [file,label]=examples[slide];
 return `<div class="facial-guide">
 <section id="skin-guide" aria-labelledby="guide-title"><small>YOUXI · Product guide</small><h2 id="guide-title">Shop by skin concern</h2>
 <div class="skin-options" role="group" aria-label="Choose a skin concern">${routines.map(r=>`<button type="button" data-concern="${r.key}" aria-pressed="${r.key===concern}">${r.label}</button>`).join('')}</div>
 <div aria-live="polite">${routines.map(r=>pairing(r,product)).join('')}</div></section>
 <section id="comparisons" aria-labelledby="gallery-title"><small>Saqina House · Photo gallery</small><h2 id="gallery-title">Before &amp; after</h2>
 <div class="photo-labels" aria-hidden="true"><span>Before</span><span>After</span></div>
 <button class="photo-open" type="button" aria-haspopup="dialog" aria-label="Enlarge the before and after photos">${photo(examples[slide])}</button>
 <div class="photo-summary"><span aria-live="polite">${slide+1} / ${examples.length} · ${label}</span><button type="button" class="photo-open">Enlarge ⤢</button></div>
 <div class="photo-options" role="group" aria-label="Select a comparison">${examples.map((item,i)=>`<button type="button" data-slide="${i}" aria-label="${item[1]}" aria-pressed="${i===slide}">${photo(item,true)}</button>`).join('')}</div>
 <p>Results vary from person to person. Lighting and angles differ. The photos don’t specify which products or treatments were used.</p>
 <dialog aria-label="Before and after photos"><div class="photo-tools"><button type="button" data-zoom aria-pressed="false">Zoom in +</button><button type="button" data-dismiss autofocus>Close ×</button></div>
 <div class="photo-scroll" tabindex="0"><img loading="lazy" src="/facial-${file}.jpg" alt="${label} · Before on the left, after on the right"></div></dialog>
 </section></div>`;
}
export function selectConcern(root,key){
 if(!routines.some(r=>r.key===key))return;
 concern=key;
 for(const b of root.querySelectorAll('[data-concern]'))b.setAttribute('aria-pressed',String(b.dataset.concern===concern));
 for(const panel of root.querySelectorAll('[data-routine]'))panel.hidden=panel.dataset.routine!==concern;
}
function setZoom(dialog,zoomed){
 const control=dialog.querySelector('[data-zoom]');
 control.setAttribute('aria-pressed',String(zoomed));
 control.textContent=zoomed?'Zoom out −':'Zoom in +';
 const frame=dialog.querySelector('.photo-scroll');
 frame.classList.toggle('zoomed',zoomed);
 frame.scrollTo((frame.scrollWidth-frame.clientWidth)/2,(frame.scrollHeight-frame.clientHeight)/2);
}
export function guideClick(event){
 const btn=event.target.closest('.facial-guide button');
 if(!btn)return;
 const root=btn.closest('.facial-guide');
 const dialog=root.querySelector('dialog');
 if(btn.dataset.concern){
  selectConcern(root,btn.dataset.concern);
  scrollToSection(root.querySelector('[data-routine]:not([hidden])'));
 }else if(btn.dataset.slide){
  slide=Number(btn.dataset.slide);
  const [file,label]=examples[slide];
  for(const b of root.querySelectorAll('[data-slide]'))b.setAttribute('aria-pressed',String(b===btn));
  root.querySelector('button.photo-open').innerHTML=photo(examples[slide]);
  root.querySelector('.photo-summary span').textContent=(slide+1)+' / '+examples.length+' · '+label;
  const full=root.querySelector('dialog img');
  full.src='/facial-'+file+'.jpg';
  full.alt=label+' · Before on the left, after on the right';
 }else if(btn.classList.contains('photo-open')){
  dialog.showModal();
  setZoom(dialog,false);
 }else if(btn.hasAttribute('data-dismiss'))dialog.close();
 else if(btn.hasAttribute('data-zoom'))setZoom(dialog,btn.getAttribute('aria-pressed')!=='true');
}
