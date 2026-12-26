import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindPostalAutofill} from '../src/postal-autofill.js';

const first={street:'1 Example Street',building:'Sample A'};
const second={street:'2 Example Street',building:'Sample B'};
function field(){
 const events={};
 return {
  value:'',isConnected:true,
  addEventListener(name,handler){events[name]=handler},
  set(value,name='input'){this.value=value;return events[name]()}
 };
}
function checkout(lookup){
 const postal=field(),street=field(),building=field(),unit=field(),status={textContent:''};
 const choices={
  ownerDocument:{createElement:()=>({})},children:[],
  replaceChildren(){this.children=[]},append(button){this.children.push(button)}
 };
 const form={
  elements:{addressPostal:postal,addressStreet:street,addressBuilding:building,addressUnit:unit},
  querySelector:selector=>selector==='[data-address-status]'?status:choices
 };
 const values=()=>[street.value,building.value,unit.value];
 const saved=[];
 bindPostalAutofill(form,{lookup,save:()=>saved.push(values())});
 return {postal,street,building,unit,choices,status,values,saved};
}

test('a new or incomplete postal code immediately clears stale suggestions, even offline',async()=>{
 const lookups=[];
 const x=checkout(async code=>{
  lookups.push(code);
  if(code==='000003')throw Error('Offline');
  return {addresses:code==='000001'?[first]:[]};
 });
 for(const next of ['000002','000003','00000']){
  await x.postal.set('000001');
  assert.deepEqual(x.values(),[first.street,first.building,'']);
  const pending=x.postal.set(next);
  assert.deepEqual(x.values(),['','','']);
  assert.deepEqual(x.saved.at(-1),x.values());
  await pending;
  if(next==='000002')assert.match(x.status.textContent,/No address found/);
  if(next==='000003')assert.match(x.status.textContent,/unavailable/);
 }
 assert(!lookups.includes('00000'));
});

test('manual edits and unit survive a new code until the shopper chooses a replacement',async()=>{
 const x=checkout(async code=>({addresses:[code==='000001'?first:second]}));
 await x.postal.set('000001');
 x.street.set('Edited street');x.unit.value='#01-01';
 await x.postal.set('000002','change');
 assert.deepEqual(x.values(),['Edited street','','#01-01']);
 assert.match(x.status.textContent,/Choose a suggestion/);
 assert.equal(x.choices.children.length,1);
 x.choices.children[0].onclick();
 assert.deepEqual(x.values(),[second.street,second.building,'#01-01']);
 assert.match(x.status.textContent,/Check your unit/);
 x.building.value='Manual building';
 await x.postal.set('');
 assert.deepEqual(x.values(),['','Manual building','#01-01']);
});

test('old choices cannot be applied after changing codes or typing a manual correction',async()=>{
 const x=checkout(async code=>({addresses:code==='000001'?[first]:[first,second]}));
 await x.postal.set('000001');
 await x.postal.set('000002');
 assert.deepEqual(x.values(),['','','']);
 const old=x.choices.children[0];assert.equal(old.type,'button');
 await x.postal.set('000003');
 await x.postal.set('000002');
 old.onclick();
 assert.deepEqual(x.values(),['','','']);
 const button=x.choices.children[1];
 x.building.set('Manual');
 assert.equal(x.choices.children.length,0);
 button.onclick();
 assert.deepEqual(x.values(),['','Manual','']);
});

test('delayed results, failures and disconnected forms cannot replace a more recent address',async()=>{
 const requests=[];
 const x=checkout(()=>new Promise((resolve,reject)=>requests.push({resolve,reject})));
 const pending=['000001','000002','000003'].map(code=>x.postal.set(code));
 requests[2].resolve({addresses:[second]});await pending[2];
 requests[0].resolve({addresses:[first]});requests[1].reject(Error('Old request'));
 await Promise.all(pending);
 assert.deepEqual(x.values(),[second.street,second.building,'']);
 assert.match(x.status.textContent,/Address found/);
 const last=x.postal.set('000004');
 x.postal.isConnected=false;
 requests[3].resolve({addresses:[first]});await last;
 assert.deepEqual(x.values(),['','','']);
});

test('lookup respects manual edits during a request, including changes without an input event',async()=>{
 for(const emit of [true,false]){
  let finish;
  const x=checkout(()=>new Promise(resolve=>{finish=resolve}));
  const pending=x.postal.set('000001');
  if(emit)x.street.set('Manual');else x.street.value='Manual';
  finish({addresses:[first]});await pending;
  assert.deepEqual(x.values(),['Manual','','']);
  assert.match(x.status.textContent,/changes are kept/);
  assert.equal(x.choices.children.length,0);
 }
});
