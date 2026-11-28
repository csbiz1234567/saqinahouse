// Explicit local integration check. Requires the running disposable fixture.
import assert from 'node:assert/strict';
import {bridge} from '../scripts/peekaa-local.mjs';
import {randomUUID} from 'node:crypto';
const device=randomUUID(),other=randomUUID(),order=randomUUID(),operation=randomUUID();
const credential={alias:'test-'+randomUUID().slice(0,18),membership:'new',passphrase:randomUUID()};
const buyer=await bridge('join',credential,device);
const control=await bridge('join',{...credential,alias:'other-'+randomUUID().slice(0,18)},other);
assert.notEqual(buyer.id,control.id);
const sale={order,memberId:buyer.id,merchandise:5600,delivery:500};
await assert.rejects(bridge('sale',{...sale,memberId:control.id},device),/member changed/);
const partial={order,operation,merchandise:2400,delivery:0};
const full={order,operation:randomUUID(),merchandise:3200,delivery:500};
for(const [action,data,expected] of [['sale',sale,56],['sale',sale,56],['refund',partial,32],['refund',partial,32],['refund',full,0],['refund',full,0]]){
 assert.equal((await bridge(action,data,device)).balance,expected);
 assert.equal((await bridge('wallet',{},device)).balance,expected);
 assert.equal((await bridge('wallet',{},other)).balance,0);
 console.log(action,expected,'points; control wallet 0');
}
assert.equal((await bridge('join',{...credential,membership:'returning'},randomUUID())).id,buyer.id);
await assert.rejects(bridge('refund',full,other),/unavailable/);
