import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {countedStock} from '../src/owner-count.js'
import {matchesProduct} from '../src/owner-inventory.js'
import {menuCatalog} from '../src/menu-catalog.js'
import {manage,photoType} from '../server/workspace.js'

const product={id:'00000000-0000-0000-0000-000000000abc',revision:70,physical:9,reserved:4,incoming:5,preorder:false}
const row={id:product.id,physical:14,rev:product.revision}
test('blank, unchanged and zero are different, and counts cannot strand a reservation',()=>{
 assert.equal(countedStock(product,''),null)
 assert.deepEqual(countedStock(product,'09'),{unchanged:true})
 assert.deepEqual(countedStock(product,'14'),{...row,available:10})
 assert.throws(()=>countedStock(product,'0'),/reservations/)
 assert.equal(countedStock({...product,preorder:true},'0').available,1)
 for(const entry of ['1.5','1e1','-1','<','NaN'])assert.throws(()=>countedStock(product,entry),/whole number/)
})
test('owner can search across languages, accents, label spacing and product codes',()=>{
 const find=q=>menuCatalog.filter(p=>matchesProduct({...p,sku:p.id},q)).map(p=>p.id)
 for(const name of ['repair 30 ml cell','cell repair 30ml','SQNcellrepair','细胞修护'])assert.deepEqual(find(name),['sqn-cell-repair'])
 assert.deepEqual(find('lumiere'),['sqn-lumiere'])
 for(const name of ['YOUXI 5 27','youxi-5-27','collagen spray'])assert.deepEqual(find(name),['youxi-5-27'])
})
test('a batch submits only stock fields, rejects duplicate entries and reports a stale revision',async()=>{
 let updates=0
 const query=async(strings,...args)=>{
  if(strings[0].startsWith('select set_config'))return []
  assert.match(strings[0],/update saqina.products as product/)
  assert.deepEqual(args[0],[row])
  updates++
  return []
 }
 query.json=x=>x
 const count=rows=>manage({begin:fn=>fn(query)},{kind:'Count',rows},'Sample owner')
 for(const invalid of [[],[null],new Array(251).fill(row),[row,{...row,id:row.id.toUpperCase()}],
  [{...row,id:'wrong'}],[{...row,rev:null}],[{...row,physical:1.5}],[{...row,physical:-1}]]){
  await assert.rejects(count(invalid),{status:409})
 }
 assert.equal(updates,0)
 await assert.rejects(count([{...row,price:100,reserved:0}]),{status:409,message:'Stock changed. No counts were saved.'})
 assert.equal(updates,1)
})
test('owner photos retain their actual encoding and unsupported content is rejected',async()=>{
 const bytes=name=>readFile(new URL('../public/'+name,import.meta.url))
 assert.equal(photoType(await bytes('cell-repair-card.webp')),'image/webp')
 assert.equal(photoType(await bytes('sqn-lumiere.jpg')),'image/jpeg')
 assert.equal(photoType(Buffer.from('not a product image')),null)
 assert.equal(photoType(Buffer.from([255,216,255])),null)
})
