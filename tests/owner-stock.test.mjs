import test from 'node:test'
import assert from 'node:assert/strict'
import {stockChange} from '../src/owner-stock.js'

const product={id:'oil',physical:9,incoming:6,reserved:3,available:6,revision:17,preorder:false}
const change=(mode,qty,overrides={})=>stockChange({...product,...overrides},{mode,qty})
test('a shelf count records only the difference with the original revision',()=>{
 assert.deepEqual(change('Count','12'),{physical:12,incoming:6,available:9,
  payload:{kind:'Stock',id:'oil',rev:17,mode:'Increase',qty:3,note:'Set the total on hand'}})
 assert.equal(change('Count','4').payload.mode,'Decrease')
 assert.equal(change('Count','0',{reserved:0}).available,0)
 assert.equal(change('Count','0',{preorder:true}).available,3)
 assert.equal(stockChange(product,{mode:'Increase',qty:'2',note:'  box  '}).payload.note,'box')
})
test('receiving a shipment counts it once and preserves reservations',()=>{
 for(const [mode,onHand,incoming] of [['Increase',13,6],['Decrease',5,6],['Receive',13,2],['Incoming',9,10],['Reduce incoming',9,2]]){
  for(const preorder of [true,false]){
   const result=change(mode,'4',{preorder})
   assert.equal(result.physical,onHand)
   assert.equal(result.incoming,incoming)
   assert.equal(result.available,onHand+(preorder?incoming:0)-3)
  }
 }
})
test('invalid quantities, over-receipts, unchanged counts and shortfalls are blocked',()=>{
 for(const qty of ['','-1','4.2','0','9','1e2','100009'])assert.throws(()=>change('Count',qty))
 for(const mode of ['Receive','Reduce incoming','Decrease','fake'])assert.throws(()=>change(mode,'7'))
 assert.throws(()=>change('Increase','0'))
 assert.throws(()=>change('Reduce incoming','6',{physical:1,preorder:true}))
})
