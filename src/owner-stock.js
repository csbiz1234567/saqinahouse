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

export function stockDialog({product:p,E,modal,input,select,photo,firstMode}){
 const modes=stockModes.filter(([key])=>p.incoming>0||!['Receive','Reduce incoming'].includes(key))
 const line=(label,value)=>'<div><span>'+label+'</span><b>'+value+'</b></div>'
 const summary=(after)=>'<div class="stock-summary">'+
  [['On hand','physical'],['Reserved','reserved'],['Incoming','incoming'],['Available','available']]
   .map(([label,k])=>line(label,p[k]+(after&&after[k]!=null&&after[k]!==p[k]?' → '+after[k]:''))).join('')+'</div>'
 modal('Update stock',
  '<div class="identity stock-item">'+photo(p)+'<div><strong>'+E(p.name)+'</strong><small>'+E([p.size,p.variant,p.sku].filter(Boolean).join(' · '))+'</small></div></div>'+
  select('What changed?','mode',modes,firstMode||'Count')+
  '<label><span data-count-label></span><input type="number" inputmode="numeric" name="qty" step="1" required aria-describedby="count-hint"></label>'+
  '<p id="count-hint"></p><div aria-live="polite" data-review></div>'+
  (p.preorder?'<p>Available stock includes incoming pre-orders.</p>':'')+
  input('Note (optional)','note','','text','maxlength="300"'),
  'Save stock',f=>stockChange(p,f).payload)
 const form=document.querySelector('#ow dialog form')
 const {qty,mode}=form.elements, save=form.querySelector('.primary')
 const review=form.querySelector('[data-review]')
 function preview(){
  save.disabled=true
  review.innerHTML=summary()
  if(!qty.value&&!qty.validity.badInput)return
  try{
   const result=stockChange(p,{mode:mode.value,qty:qty.value})
   review.innerHTML=summary(result)
   save.disabled=!!save.dataset.stale||!form.checkValidity()
  }catch(error){
   review.insertAdjacentHTML('beforeend','<p class="stock-warning">'+E(error.message)+'</p>')
  }
 }
 function reset(){
  const [,,label,hint]=modes.find(([key])=>key===mode.value)
  form.querySelector('[data-count-label]').textContent=label
  form.querySelector('#count-hint').textContent=p.incoming&&['Count','Increase'].includes(mode.value)?'If an expected shipment arrived, choose “Receive incoming stock” instead.':hint
  qty.value=''
  qty.min=mode.value==='Count'?0:1
  preview()
 }
 mode.onchange=reset
 qty.oninput=preview
 reset()
 qty.focus()
}
