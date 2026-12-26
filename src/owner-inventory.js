import {productDelivery} from './fulfilment.js'
import {listedInStore} from './storefront-visibility.js'
import {searchTerms} from './language.js'
import {productCategories} from './product-categories.js'

const categories=productCategories.slice(1)
const categoryNames=Object.fromEntries(categories)
const hidden=p=>!p.visible||!listedInStore(p)
const status=p=>!p.available?'Out of stock':p.available<=p.threshold?'Low stock':'In stock'
export const tabs=['All products','In stock','Low stock','Out of stock','Pre-order','Hidden']
export function matchesStock(p,filter){
 if(filter==='All products')return true
 if(filter==='Hidden')return hidden(p)
 if(hidden(p))return false
 if(filter==='Review')return p.available<=p.threshold
 if(filter==='Pre-order')return p.preorder
 return status(p)===filter
}
export function findProducts(rows,{category,query,filter}){
 const terms=query.toLowerCase().trim().split(/\s+/)
 return rows.filter(p=>{
  if(category&&category!==p.cat||!matchesStock(p,filter))return false
  const haystack=[searchTerms(p,categoryNames[p.cat]),p.sku,p.size,p.variant].join(' ').toLowerCase()
  return terms.every(t=>haystack.includes(t))
 })
}

export function inventoryView({rows,query,category,filter,E,options}){
 const filters=[0,2,3,1,4,5].map(i=>{
  const count=rows.filter(p=>matchesStock(p,tabs[i])).length
  return '<button type="button" data-do="tab:'+i+'" aria-pressed="'+(filter===tabs[i])+'">'+(i===1?'Stock OK':tabs[i])+' <b>'+count+'</b></button>'
 })
 return '<div class="inventory-tools">'+
  '<div class="tools"><label class="stock-search"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>'+
  '<input id="inventory-search" type="search" placeholder="Name or SKU" aria-label="Search inventory" value="'+E(query)+'"></label>'+
  '<select aria-label="Category">'+options([['','Category'],...categories],category)+'</select></div>'+
  '<div class="stock-tabs" role="group" aria-label="Stock filters">'+filters.join('')+(filter==='Review'?'<button type="button" aria-pressed="true" data-do="clear">Low / out of stock ×</button>':'')+'</div></div><div id="results"></div>'
}

export function inventoryResults({rows,items,chosen,filtered,E,moneyOf,photo,btn}){
 const cell=(p,key,text,label)=>'<button type="button" class="stock-value" data-do="cell:'+E(p.id)+':'+key+'" aria-label="'+E(label)+' · '+E(text)+'">'+E(text)+'</button>'
 function row(p){
  const delivery=productDelivery(p)
  const id=E(p.id)
  const state=hidden(p)?'Hidden':status(p)
  const info=[p.size,p.variant,p.sku].filter(Boolean).join(' · ')
  return '<div class="stock-row" data-product-id="'+id+'">'+
   '<label class="stock-pick"><input type="checkbox" aria-label="Select '+E(p.name)+'" data-pick="'+id+'" '+(chosen.has(p)?'checked':'')+'></label>'+
   '<div class="identity">'+photo(p)+'<div><strong>'+cell(p,'name',p.name,'Product name')+'</strong>'+
   '<small>'+E(info)+'</small><div class="stock-meta">'+cell(p,'price',moneyOf(p),'Selling price')+
   '<span class="level level-'+tabs.indexOf(state)+'">'+state+'</span>'+(p.preorder?'<span>Pre-order</span>':'')+'</div></div></div>'+
   '<div class="balances">'+[['On hand','physical'],['Reserved','reserved'],['Incoming','incoming'],['Available','available']].map(([label,k])=>
    '<div><span>'+label+'</span>'+(k==='physical'||k==='incoming'?cell(p,k,p[k],label):'<b>'+p[k]+'</b>')+'</div>').join('')+'</div>'+
   '<div class="row-actions">'+btn('Update stock','stock:'+id,'primary')+btn('Edit product','edit:'+id,'link')+'</div>'+
   '<details class="stock-details"><summary>Product details</summary><div><span>Category</span>'+cell(p,'cat',categoryNames[p.cat],'Category')+
   '<span>Delivery ETA</span>'+(delivery.fixed?'<b>'+E(delivery.eta)+'</b>':cell(p,'eta',delivery.eta,'Delivery ETA'))+
   '<span>Fulfilment type</span>'+cell(p,'preorder',p.preorder?'Pre-order':'Ready stock','Fulfilment type')+
   (!listedInStore(p)?'<strong>This product is excluded from the storefront.</strong>':'')+'</div></details></div>'
 }
 const selected=chosen.size
 const selectAll=items.length?'<label class="pick-all"><input type="checkbox" data-all '+(selected===items.length?'checked':'')+' aria-label="Select all filtered products">Select all</label>':''
 return '<div class="stock-toolbar">'+selectAll+
  '<span role="status">'+(selected?selected+' selected':filtered?items.length+' of '+rows.length+' products':rows.length+' products')+'</span>'+
  (filtered?btn('Clear filters','clear','link'):'')+
  (selected?btn('Bulk edit ('+selected+')','bulk'):'')+'</div>'+
  '<div class="scroll stock-list">'+(items.length?items.map(row).join(''):'<div class="empty-stock"><h3>No matching products</h3>'+
   (filtered?'<p>Try another name or clear the filters.</p>':btn('Add product','edit','primary'))+'</div>')+'</div>'
}
