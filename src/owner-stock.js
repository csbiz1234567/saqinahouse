// The server records movements. Let the owner enter the result of a count instead.
export const stockModes = [
 ['Count','Set the total on hand','Total units on hand','Count everything here, including units reserved for orders.'],
 ['Increase','Add new stock','Units to add','Use this only for new stock that was never marked incoming.'],
 ['Decrease','Remove stock','Units to remove','For damage, loss or stock taken off the shelf.'],
 ['Receive','Receive incoming stock','Units received','Move units from incoming to on hand without counting them twice.'],
 ['Incoming','Add incoming stock','Units on the way','Only include confirmed incoming units.'],
 ['Reduce incoming','Reduce incoming stock','Units no longer expected','Remove units that will no longer arrive.']
]

export function stockChange(product,{mode,qty,note=''}){
 const {physical,incoming,reserved,preorder,id,revision}=product
 const operation=stockModes.find(([key])=>key===mode)
 if(!operation||!/^\d+$/.test(qty)||!Number.isSafeInteger(+qty))throw Error('Enter a whole number.')
 const n=+qty
 const delta=mode==='Count'?n-physical:n
 if(!delta)throw Error(mode==='Count'?'This matches the current count.':'Enter at least one unit.')
 if(Math.abs(delta)>99999)throw Error('Change up to 99,999 units at a time.')
 const movement=mode==='Count'?(delta>0?'Increase':'Decrease'):mode
 const amount=Math.abs(delta)
 const onHand=physical+({Increase:amount,Decrease:-amount,Receive:amount}[movement]||0)
 const onOrder=incoming+({Receive:-amount,Incoming:amount,'Reduce incoming':-amount}[movement]||0)
 if(onHand<0)throw Error('You can only remove units you have on hand.')
 if(onOrder<0)throw Error('This exceeds the incoming quantity.')
 const available=onHand+(preorder?onOrder:0)-reserved
 if(available<0)throw Error('Keep enough stock for existing reservations.')
 if(Math.max(onHand,onOrder,available)>2147483647)throw Error('Enter a smaller quantity.')
 return {physical:onHand,incoming:onOrder,available,
  payload:{kind:'Stock',id,rev:revision,mode:movement,qty:amount,note:note.trim()||operation[1]}}
}

export function stockDialog({product:p,E,modal,input,photo,firstMode='Count'}){
 const incoming=p.incoming>0
 const line=(label,value)=>'<div><span>'+label+'</span><b>'+value+'</b></div>'
 const summary=after=>'<div class="stock-summary">'+
  [['On hand','physical'],['Reserved','reserved'],['Incoming','incoming'],['Available','available']]
   .map(([label,k])=>line(label,p[k]+(after&&after[k]!=null&&after[k]!==p[k]?' → '+after[k]:''))).join('')+'</div>'
 const choice=(key,label)=>'<button type="button" data-movement="'+key+'" '+(key==='Decrease'&&!Math.min(p.physical,p.available)?'disabled':'')+'>'+label+'</button>'
 const mode=key=>stockModes.find(([id])=>id===key)
 const info=[p.size,p.variant,p.sku].filter(Boolean).join(' · ')
 modal('Update stock',
  '<div class="identity stock-item">'+photo(p)+'<div><strong>'+E(p.name)+'</strong><small>'+E(info)+'</small></div></div>'+
  '<input type="hidden" name="mode"><div class="stock-choices" role="group" aria-label="What changed?">'+
  choice('Count','Count')+choice('Increase','Add')+choice('Decrease','Remove')+'</div>'+
  (incoming?'<div class="receive-choice">'+choice('Receive','<span>Receive stock</span> · <span>'+p.incoming+' incoming</span>')+'</div>':'')+
  '<label for="count-qty" data-count-label></label>'+
  '<div class="count-stepper"><button type="button" data-step="-1" aria-label="One less">−</button>'+
  '<input id="count-qty" type="number" inputmode="numeric" name="qty" step="1" required aria-describedby="count-hint">'+
  '<button type="button" data-step="1" aria-label="One more">+</button></div>'+
  '<p id="count-hint"></p><div aria-live="polite" data-review></div>'+
  (p.preorder&&incoming?'<p>Available stock includes incoming pre-orders.</p>':'')+
  '<details class="more-stock"><summary>Manage incoming stock</summary><div class="stock-choices">'+
   choice('Incoming','Add incoming stock')+(incoming?choice('Reduce incoming','Reduce incoming stock'):'')+'</div></details>'+
  '<details class="more-stock"><summary>Add a note</summary>'+input('Note (optional)','note','','text','maxlength="300"')+'</details>',
  'Save stock',f=>stockChange(p,f).payload)
 const form=document.querySelector('#ow dialog form')
 const {qty,mode:movement}=form.elements, save=form.querySelector('.end .primary')
 const review=form.querySelector('[data-review]')
 const stepDown=form.querySelector('[data-step="-1"]')
 const stepUp=form.querySelector('[data-step="1"]')
 function preview(){
  save.disabled=true
  review.innerHTML=summary()
  const base=qty.value===''?movement.value==='Count'?p.physical:0:+qty.value
  stepDown.disabled=base<=Number(qty.min)
  stepUp.disabled=base>=Number(qty.max)
  if(!qty.value&&!qty.validity.badInput)return
  try{
   const result=stockChange(p,{mode:movement.value,qty:qty.value})
   review.innerHTML=summary(result)
   save.disabled=!!save.dataset.stale||!form.checkValidity()
  }catch(error){
   let extra=''
   if(error.message.includes('reservations')){
    const limit=movement.value==='Count'?Math.max(0,p.reserved-(p.preorder?p.incoming:0)):Math.min(p.available,movement.value==='Decrease'?p.physical:p.incoming)
    extra=movement.value==='Count'?'<span>Minimum on hand</span> · '+limit:'<span>Maximum to remove</span> · '+limit
   }
   review.insertAdjacentHTML('beforeend','<p class="stock-warning"><span>'+E(error.message)+'</span> '+extra+'</p>')
  }
 }
 function reset(key){
  const [,,label,hint]=mode(key)
  movement.value=key
  form.querySelectorAll('[data-movement]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.movement===key)))
  form.querySelector('[data-count-label]').textContent=label
  form.querySelector('#count-hint').innerHTML='<span>'+E(hint)+'</span>'+
   (incoming&&['Count','Increase'].includes(key)?' <span>For a delivery already listed as incoming, tap Receive stock.</span>':'')
  qty.min=key==='Count'?0:1
  qty.max=key==='Count'?p.physical+99999:['Receive','Reduce incoming'].includes(key)?Math.min(p.incoming,99999):key==='Decrease'?Math.min(p.physical,99999):99999
  qty.value=key==='Count'?'':key==='Receive'?qty.max:1
  qty.placeholder=key==='Count'?String(p.physical):''
  form.querySelector('details.more-stock').open=['Incoming','Reduce incoming'].includes(key)
  preview()
  qty.focus({preventScroll:true})
  qty.select()
 }
 for(const b of form.querySelectorAll('[data-movement]'))b.onclick=()=>reset(b.dataset.movement)
 for(const b of [stepDown,stepUp])b.onclick=()=>{
  const current=qty.value===''?movement.value==='Count'?p.physical:0:+qty.value
  qty.value=current+Number(b.dataset.step)
  qty.dispatchEvent(new Event('input',{bubbles:true}))
 }
 qty.oninput=preview
 reset(firstMode)
}
