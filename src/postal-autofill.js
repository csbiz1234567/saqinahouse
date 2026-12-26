const shards=new Map();
export async function lookupLocalPostal(postal,fetcher=fetch){
 if(!/^[0-9]{6}$/.test(postal))return {addresses:[]};
 const sector=postal.slice(0,2);
 if(!shards.has(sector))shards.set(sector,fetcher('/sg-postal-'+sector+'.json').then(async response=>{if(!response.ok)throw Error('Address list unavailable');return response.json()}).catch(error=>{shards.delete(sector);throw error}));
 const data=await shards.get(sector);
 return {addresses:(data[postal]||[]).map(([street,building])=>({street,building,postal}))};
}
export function bindPostalAutofill(form,{save,lookup=lookupLocalPostal}){
 const postal=form.elements.addressPostal,street=form.elements.addressStreet,building=form.elements.addressBuilding;
 if(!postal)return;
 const status=form.querySelector('[data-address-status]'),choices=form.querySelector('[data-address-choices]');
 const generated=new Map();
 const manual='Address edited manually. Your changes are kept.';
 let sequence=0,lastCode=postal.value;
 function edited(){
  sequence++;
  choices.replaceChildren();
  if(status.textContent&&status.textContent!==manual)status.textContent=manual;
 }
 for(const field of [street,building])field.addEventListener('input',()=>{
  generated.delete(field);
  edited();
 });
 function apply(address){
  sequence++;
  street.value=address.street;building.value=address.building;
  generated.set(street,street.value);generated.set(building,building.value);
  choices.replaceChildren();
  status.textContent=form.elements.addressUnit?.value.trim()?'Address found. Check your unit number below.':'Address found. Enter your unit number below.';
  save(form);
 }
 async function update(){
  const request=++sequence,code=postal.value;
  choices.replaceChildren();status.textContent='';
  if(code!==lastCode){
   lastCode=code;
   // Remove only this lookup's own values, before a new result or manual fallback.
   let cleared=false;
   for(const [field,value] of generated){
    if(value&&field.value===value){field.value='';cleared=true}
   }
   generated.clear();
   if(cleared)save(form);
  }
  if(!/^[0-9]{6}$/.test(code))return;
  status.textContent='Looking up address…';
  const before=[street.value,building.value];
  const current=()=>request===sequence&&postal.isConnected&&postal.value===code;
  const changed=()=>street.value!==before[0]||building.value!==before[1];
  try{
   const {addresses}=await lookup(code);
   if(!current())return;
   if(changed()){edited();return}
   if(!addresses?.length){status.textContent='No address found. Check your postal code or enter the address manually.';return}
   const hasManual=[street,building].some(field=>field.value.trim()&&field.value!==generated.get(field));
   if(addresses.length===1&&!hasManual){apply(addresses[0]);return}
   status.textContent=hasManual?'Check your address. Choose a suggestion to replace the street and building.':'Select your building:';
   for(const address of addresses){
    const button=choices.ownerDocument.createElement('button');
    button.type='button';button.className='address-result';
    button.textContent=[address.street,address.building].filter(Boolean).join(' · ');
    button.onclick=()=>{
     if(!current())return;
     if(changed()){edited();return}
     apply(address);
    };
    choices.append(button);
   }
  }catch(error){if(current()&&error.name!=='AbortError')status.textContent='Address lookup is unavailable. Please enter your address manually.'}
 }
 postal.addEventListener('input',update);
 postal.addEventListener('change',()=>{if(postal.value!==lastCode)return update()});
}
