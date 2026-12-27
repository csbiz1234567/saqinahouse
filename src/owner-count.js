import {matchesProduct} from './owner-inventory.js'
import {stockChange} from './owner-stock.js'

// Counts are physical totals, never increments. An untouched field is deliberately
// different from a recorded zero, including when a search hides that field.
export function countedStock(product,value){
 if(value==='')return null
 if(/^\d+$/.test(value)&&Number(value)===product.physical)return {unchanged:true}
 const {physical,available}=stockChange(product,{mode:'Count',qty:value})
 return {id:product.id,rev:product.revision,physical,available}
}

export function countSheet({products,modal,api,E,photo}){
 const initial=products.slice()
 const identity=p=>photo(p)+'<div><strong>'+E(p.name)+'</strong><small>'+
  E([p.size,p.variant,!p.sku.startsWith('sh-')&&p.sku].filter(Boolean).join(' · '))+'</small></div>'
 const balance=p=>'<span>'+p.physical+' on hand</span>'+
  (p.reserved?' · <span>'+p.reserved+' reserved</span>':'')+
  (p.incoming?' · <span>'+p.incoming+' incoming</span>':'')
 const row=p=>'<div class="count-row"><div class="count-product">'+identity(p)+'</div>'+
  '<div class="count-was">'+balance(p)+'</div>'+
  '<input type="text" maxlength="10" inputmode="numeric" enterkeyhint="next" autocomplete="off" placeholder="—" aria-label="'+E([p.name,p.size,p.variant].filter(Boolean).join(' · '))+'">'+
  '<small class="count-error" role="status"></small></div>'
 const sheet='<div class="count-entry"><p>Enter the total on hand, including reserved items. Leave a box blank to skip it.</p>'+
  (initial.some(p=>p.incoming)?'<p>Use Receive stock for deliveries already listed as incoming.</p>':'')+
  '<div class="count-find"><input type="search" placeholder="Name, size or SKU" aria-label="Search this count" autocomplete="off">'+
  '<button type="button" class="link">Clear</button></div>'+
  '<div class="count-rows">'+initial.map(row).join('')+'</div><p hidden class="no-count-match">No matching products</p></div>'+
  '<div hidden class="count-review"><p>Only these products will change. Reservations and incoming stock stay the same.</p><div></div></div>'
 let reviewing=false
 const submit=()=>{
  if(!reviewing)return
  const rows=changes().map(({id,rev,physical})=>({id,rev,physical}))
  if(!rows.length||invalid())throw Error('Check the highlighted counts.')
  return {kind:'Count',rows}
 }
 const form=modal('Count stock',sheet,'Save counts',submit)
 form.classList.add('count-sheet')
 const d=form.closest('dialog')
 d.classList.add('count-dialog')
 const entry=form.querySelector('.count-entry'),review=form.querySelector('.count-review')
 const rows=[...form.querySelectorAll('.count-row')]
 const inputs=rows.map(r=>r.querySelector('input'))
 const drafts=initial.map(()=>null)
 const stale=new Set()
 const search=form.querySelector('[type=search]')
 const save=form.querySelector('.end .primary'),cancel=form.querySelector('.end [data-do=close]')
 save.insertAdjacentHTML('beforebegin','<button type="button" class="primary count-next">Review</button>')
 const next=form.querySelector('.count-next')
 // The modal submit handler always targets the actual submit button.
 save.type='submit'
 form.querySelector('.fields').insertAdjacentHTML('beforebegin','<div class="count-progress" role="status"></div>')
 const progress=form.querySelector('.count-progress')
 const changes=()=>drafts.filter(x=>x?.id)
 const invalid=()=>stale.size>0||drafts.some(x=>x?.error)
 function update(){
  const n=changes().length
  const filled=drafts.filter(Boolean).length
  progress.innerHTML='<span>'+filled+' of '+initial.length+' counted</span> · <span>'+n+(n===1?' change':' changes')+'</span>'+
    (filled&&!n&&!invalid()?' · <span>No changes needed.</span>':'')+
    (invalid()?' · <span>Check the highlighted counts.</span>':'')
  save.disabled=!n||invalid()||!reviewing
  const complete=filled>0&&!n&&!invalid()
  cancel.hidden=complete
  next.disabled=!filled&&!invalid()
  next.textContent=invalid()?'Check counts':complete?'Done':'Review'
 }
 function check(i){
  const field=inputs[i]
  stale.delete(i)
  try{drafts[i]=countedStock(initial[i],field.value.trim())}
  catch(e){drafts[i]={error:e.message}}
  const error=drafts[i]?.error
  field.setAttribute('aria-invalid',String(!!error))
  rows[i].querySelector('.count-error').textContent=error||''
  rows[i].classList.toggle('changed',!!drafts[i]?.id)
  update()
 }
 function filter(){
  rows.forEach((r,i)=>{r.hidden=!matchesProduct(initial[i],search.value)})
  form.querySelector('.no-count-match').hidden=rows.some(r=>!r.hidden)
  form.querySelector('.fields').scrollTop=0
 }
 search.oninput=filter
 form.querySelector('.count-find button').onclick=()=>{search.value='';filter();search.focus()}
 inputs.forEach((field,i)=>{field.oninput=()=>check(i)})
 form.onkeydown=e=>{
  if(e.key!=='Enter'||!e.target.matches('input'))return
  e.preventDefault()
  const field=inputs.find((_,i)=>i>inputs.indexOf(e.target)&&!rows[i].hidden)
  if(field){field.focus({preventScroll:true});field.closest('.count-row').scrollIntoView({block:'nearest'})}
  else next.focus()
 }
 function stage(confirm){
  reviewing=confirm
  entry.hidden=confirm
  review.hidden=!confirm
  save.hidden=!confirm
  next.hidden=confirm
  cancel.textContent=confirm?'Back':'Cancel'
  form.querySelector('#owner-dialog-title').textContent=confirm?'Review counts':'Count stock'
  form.querySelector('.fields').scrollTop=0
  update()
 }
 function focusEntry(i){
  if(i<0)return
  if(rows[i].hidden){search.value='';filter()}
  inputs[i].focus({preventScroll:true})
  inputs[i].select()
  rows[i].scrollIntoView({block:'center'})
 }
 function firstError(){
  focusEntry(inputs.findIndex((_,i)=>stale.has(i)||drafts[i]?.error))
 }
 review.onclick=e=>{
  const edit=e.target.closest('[data-count-edit]')
  if(!edit)return
  stage(false)
  focusEntry(Number(edit.dataset.countEdit))
 }
 next.onclick=()=>{
  if(invalid())return firstError()
  if(!changes().length)return leave()
  review.querySelector('div').innerHTML=drafts.map((record,i)=>{
   if(!record?.id)return ''
   const p=initial[i]
   return '<div class="count-diff"><div class="count-product">'+identity(p)+
    '<button type="button" class="link" data-count-edit="'+i+'" aria-label="Edit · '+E(p.name)+'">Edit</button></div>'+
    '<div><span>On hand</span> <b>'+p.physical+' → '+record.physical+'</b></div>'+
    '<div><span>Available</span> <b>'+p.available+' → '+record.available+'</b></div></div>'
  }).join('')
  stage(true)
  cancel.focus()
 }
 function warnOnRefresh(e){
  if(d.open&&d.contains(form)&&(changes().length||invalid())){
   e.preventDefault()
   e.returnValue=true
  }
 }
 window.addEventListener('beforeunload',warnOnRefresh)
 d.addEventListener('close',()=>window.removeEventListener('beforeunload',warnOnRefresh),{once:true})
 function leave(){
  if(form.inert)return
  if(reviewing){stage(false);next.focus();return}
  if((!invalid()&&!changes().length)||confirm(document.documentElement.lang.startsWith('zh')?'放弃未保存的盘点数量？':'Discard your unsaved counts?'))d.close()
 }
 form.onclick=e=>{
  if(!e.target.closest('[data-do="close"]'))return
  e.stopPropagation()
  leave()
 }
 d.oncancel=e=>{e.preventDefault();leave()}
 form.onStockConflict=async()=>{
  const {products:fresh}=await api('workspace')
  const latest=new Map(fresh.map(p=>[p.id,p]))
  initial.forEach((p,i)=>{
   const record=latest.get(p.id)
   if(record?.revision===p.revision)return
   if(!record)throw Error('Refresh the product list.')
   initial[i]={...p,...record,sku:p.sku,size:record.size??p.size}
   rows[i].classList.remove('changed')
   rows[i].querySelector('.count-product').innerHTML=identity(initial[i])
   rows[i].querySelector('.count-was').innerHTML=balance(initial[i])
   if(!inputs[i].value)return
   stale.add(i)
   drafts[i]=null
   const before=inputs[i].value
   inputs[i].value=''
   inputs[i].setAttribute('aria-invalid','true')
   rows[i].querySelector('.count-error').innerHTML='<span>Stock changed. Count again.</span> <span>Previous entry</span> · '+E(before)
  })
  stage(false)
  firstError()
 }
 stage(false)
}
