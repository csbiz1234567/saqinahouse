import {listedInStore} from './storefront-visibility.js'
import {searchTerms} from './language.js'
import {productCategories} from './product-categories.js'

const categories=productCategories.slice(1)
const categoryNames=Object.fromEntries(categories)
export const hidden=p=>!p.visible||!listedInStore(p)
const status=p=>!p.available?'Out of stock':p.available<=p.threshold?'Low stock':'In stock'
export const tabs=['All products','In stock','Low stock','Out of stock','Pre-order','Hidden','Incoming']
export function matchesStock(p,filter){
 if(filter==='All products')return true
 if(filter==='Hidden')return hidden(p)
 if(filter==='Incoming')return p.incoming>0
 if(hidden(p))return false
 if(filter==='Review')return p.available<=p.threshold
 if(filter==='Pre-order')return p.preorder
 return status(p)===filter
}

// The label on a bottle can say 30ml while its catalogue record says 30 ml.
const normalize=text=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
 .replace(/(\d)\s+(ml|mg|g|kg|l)\b/g,'$1$2').trim()
export function matchesProduct(p,query){
 const terms=normalize(query)
 if(!terms)return true
 const haystack=normalize([searchTerms(p,categoryNames[p.cat]),p.sku,p.size,p.variant].join(' '))
 // A complete YOUXI code identifies one item. A 270g size must never
 // match the last two digits of a different code such as YOUXI 5 27.
 const sku=p.sku?.toLowerCase()||''
 const code=terms.replace(/[\s-]+/g,'')
 if(/^youxi[\s-]+\d+[\s-]+\d+$/.test(terms))return terms.replace(/[\s-]+/g,'-')===sku
 if(code&&sku.replace(/-/g,'').includes(code))return true
 return terms.split(/\s+/).every(t=>haystack.includes(t))
}
export function findProducts(rows,{category,query,filter}){
 return rows.filter(p=>(!category||category===p.cat)&&matchesStock(p,filter)&&matchesProduct(p,query))
}
export function inventoryView({rows,query,category,filter,E,options}){
 const chip=i=>{
  const count=rows.filter(p=>matchesStock(p,tabs[i])).length
  const label=i===1?'Stock OK':tabs[i]
  return '<button type="button" data-do="tab:'+i+'" aria-pressed="'+(filter===tabs[i])+'"><span>'+label+'</span> <b>'+count+'</b></button>'
 }
 const other=[1,4,5,6]
 const active=category||other.includes(tabs.indexOf(filter))
 return '<div class="inventory-tools">'+
  '<div class="tools"><label class="stock-search"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>'+
  '<input id="inventory-search" type="search" placeholder="Name, size or SKU" aria-label="Search inventory" autocomplete="off" value="'+E(query)+'"></label>'+
  '<button type="button" aria-controls="stock-extra" aria-expanded="'+!!active+'" data-do="filters"><svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><path d="M3 6h18M6 12h12M9 18h6"/></svg>Filters</button></div>'+
  '<div id="stock-extra" '+(active?'':'hidden')+'><select aria-label="Category">'+options([['','All categories'],...categories],category)+'</select>'+
  '<div class="stock-tabs">'+other.map(chip).join('')+'</div></div>'+
  '<div class="stock-tabs" role="group" aria-label="Stock filters">'+[0,2,3].map(chip).join('')+'</div></div><div id="results"></div>'
}

export function inventoryResults({rows,items,chosen,filtered,filter,selecting,E,moneyOf,photo,btn}){
 const cell=(p,key,text,label)=>'<button type="button" class="stock-value" data-do="cell:'+E(p.id)+':'+key+'" aria-label="'+E(label)+' · '+E(text)+'">'+E(text)+'</button>'
 function row(p){
  const id=E(p.id)
  const state=hidden(p)?'Hidden':status(p)
  const info=[p.size,p.variant,!p.sku.startsWith('sh-')&&p.sku].filter(Boolean).join(' · ')
  const pick='<label class="stock-pick"><input type="checkbox" aria-label="Select '+E(p.name)+'" data-pick="'+id+'" '+(chosen.has(p)?'checked':'')+'></label>'
  const balance=(label,key)=>'<div><span>'+label+'</span>'+(['physical','incoming'].includes(key)?cell(p,key,p[key],label):'<b>'+p[key]+'</b>')+'</div>'
  const preorder=p.preorder&&p.incoming>0&&p.physical<=p.reserved&&p.available>0
  return '<div class="stock-row" role="group" aria-label="'+E(p.name)+'" data-product-id="'+id+'">'+(selecting?pick:'')+
   '<div class="identity">'+photo(p)+'<div><strong>'+cell(p,'name',p.name,'Product name')+'</strong>'+
   '<small>'+E(info)+'</small><div class="stock-meta">'+cell(p,'price',moneyOf(p),'Selling price')+
   '<span class="level level-'+tabs.indexOf(state)+'">'+(preorder&&state==='In stock'?'Pre-order only':state)+'</span>'+
   (p.preorder&&(!preorder||state!=='In stock')?'<span>Pre-order</span>':'')+'</div></div></div>'+
   '<div class="balances">'+balance('On hand','physical')+balance('Reserved','reserved')+balance('Incoming','incoming')+balance('Available','available')+'</div>'+
   '<div class="row-actions">'+btn('Update stock','stock:'+id,'primary')+
    (p.incoming?btn('Receive stock','stock:'+id+':Receive'):'')+
    btn('Edit product','edit:'+id,'link')+'</div></div>'
 }
 const selectAll=items.length?'<label class="pick-all"><input type="checkbox" data-all '+(chosen.size===items.length?'checked':'')+' aria-label="Select all filtered products">Select all</label>':''
 const controls=selecting?selectAll+(chosen.size?btn('Bulk edit ('+chosen.size+')','bulk','primary'):'')+btn('Done','select','link'):
  '<span role="status">'+(filtered?items.length+' of '+rows.length+' products':rows.length+' products')+'</span>'+
  (filter==='Review'?'<span>Low / out of stock</span>':'')+
  (filtered?btn('Clear filters','clear','link'):'')+
  (items.length?btn('Select','select','link'):'')
 return '<div class="stock-toolbar">'+controls+'</div>'+
  '<div class="scroll stock-list'+(selecting?' selecting':'')+'">'+(items.length?items.map(row).join(''):'<div class="empty-stock"><h3>No matching products</h3>'+
   (filtered?'<p>Try another name or clear the filters.</p>':btn('Add product','edit','primary'))+'</div>')+'</div>'
}
