import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSingaporeAddress,formatSingaporeAddress} from '../src/singapore-address.js';
test('existing single-line addresses remain intact for review',()=>{
 const original='Saved address, #01-02, Singapore 123456';
 assert.equal(parseSingaporeAddress(original).street,original);
});
test('optional building and unit fields retain their positions across saved-cart reloads',()=>{
 for(const a of [{street:'123 Example Road',building:'',unit:'',postal:'012345'},{street:'123 Example Road',building:'Example Building',unit:'#05-12',postal:'123456'},{street:'123 Example Road',building:'',unit:'#05-12',postal:''}])assert.deepEqual(parseSingaporeAddress(formatSingaporeAddress(a)),a);
});
