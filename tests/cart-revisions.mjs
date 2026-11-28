import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {bridge} from '../scripts/peekaa-local.mjs';

const device=randomUUID(),writer=randomUUID();
const contents={bag:{powder:2},method:'Delivery',destination:'Preview desk',path:'guest'};
assert.equal((await bridge('draft-read',{},device)).revision,0);
assert.equal((await bridge('draft-save',{writer,contents,revision:0},device)).revision,1);
const edit={...contents,method:'Pickup'};
assert.equal((await bridge('draft-save',{writer,contents:edit,revision:1},device)).revision,2);
await assert.rejects(bridge('draft-save',{writer:randomUUID(),contents,revision:1},device),/another tab/);
assert.deepEqual((await bridge('draft-read',{},device)).contents,edit);
assert.equal((await bridge('draft-read',{},randomUUID())).contents,null);
console.log('Stale cart updates rejected; independent browser has an empty cart.');
