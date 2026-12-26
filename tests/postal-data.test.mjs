import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lookupLocalPostal} from '../src/postal-autofill.js';
const fetcher=async path=>Response.json(JSON.parse(await readFile(new URL('../public'+path,import.meta.url),'utf8')));
test('local snapshot fills real known addresses and preserves leading zero codes',async()=>{
 assert.deepEqual((await lookupLocalPostal('200640',fetcher)).addresses,[{street:'640 ROWELL ROAD',building:'HDB-ROWELL COURT',postal:'200640'}]);
 assert.equal((await lookupLocalPostal('018906',fetcher)).addresses[0].street,'1 STRAITS BOULEVARD');
 assert.deepEqual(await lookupLocalPostal('000000',fetcher),{addresses:[]});
});
test('incomplete postal codes make no lookup request',async()=>{
 for(const code of ['12345','abc123','1234567'])assert.deepEqual(await lookupLocalPostal(code,()=>{throw Error('Unexpected lookup')}),{addresses:[]});
});
test('all shards contain only clean matching postal records with bounded shipping fields',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../public/sg-postal-source.json',import.meta.url),'utf8'));let codes=0;
 for(let i=0;i<100;i++){
  const sector=String(i).padStart(2,'0'),data=JSON.parse(await readFile(new URL('../public/sg-postal-'+sector+'.json',import.meta.url),'utf8'));
  for(const [code,rows] of Object.entries(data)){codes++;assert.match(code,/^[0-9]{6}$/);assert.equal(code.slice(0,2),sector);assert.ok(rows.length);for(const [street,building] of rows){assert.ok(street.length>0&&street.length<=120);assert.ok(building.length<=80)}}
 }
 assert.equal(codes,manifest.postalCodes);
});
