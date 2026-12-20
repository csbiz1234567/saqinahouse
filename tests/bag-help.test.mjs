import test from 'node:test';
import assert from 'node:assert/strict';
import {bagHelp} from '../src/customer-help.js';
import {chinese} from '../src/language.js';
import {menuCatalog} from '../src/menu-catalog.js';

test('WhatsApp drafts include quantities and names only, in English and Chinese',()=>{
 const bag=Object.fromEntries(menuCatalog.map((p,i)=>[p.id,i+1]));
 const markup=bagHelp(menuCatalog,bag);
 const messages=[...markup.matchAll(/href="([^"]+)"/g)].map(([,href])=>{
  const url=new URL(href);
  assert.equal(url.origin+url.pathname,'https://wa.me/6582187571');
  return url.searchParams.get('text');
 });
 assert.ok(messages.length>1);
 for(const translate of [s=>s,chinese]){
  const lines=messages.flatMap(message=>translate(message).split('\n').slice(1));
  assert.deepEqual(lines,menuCatalog.map((p,i)=>(i+1)+' × '+translate(p.name)));
 }
});
