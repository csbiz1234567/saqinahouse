import test from 'node:test';
import assert from 'node:assert/strict';
import {memberFor,sameOrigin} from '../server/peekaa-identity.js';
const id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
test('Peekaa identity fails closed for missing, malformed, expired, rejected or unavailable verification',async t=>{
 let calls=0,result={member:{id},exp:Date.now()/1000+120},status=200;
 t.mock.method(globalThis,'fetch',async(url,options)=>{calls++;assert.equal(url,'https://www.peekaa.asia/api/saqina-membership');assert.deepEqual(JSON.parse(options.body),{action:'verify',ticket:'fixture.signature'});return Response.json(result,{status})});
 for(const cookie of ['', '__Host-saqina-member=forged', '__Host-saqina-member='+'.'.repeat(4000)])await assert.rejects(memberFor({headers:{cookie}}),{status:401});
 assert.equal(calls,0);
 const req={headers:{cookie:'__Host-saqina-member=fixture.signature'}};
 assert.equal((await memberFor(req)).id,id);
 result={member:{id},exp:Date.now()/1000-1};await assert.rejects(memberFor(req),{status:401});
 result={member:{id:'forged-account'},exp:Date.now()/1000+120};await assert.rejects(memberFor(req),{status:401});
 status=401;await assert.rejects(memberFor(req),{status:401});
 status=503;await assert.rejects(memberFor(req),{status:503});
});
test('cookie-authenticated customer writes require the actual site origin',()=>{
 const req=origin=>({headers:{host:'saqina-house.vercel.app',origin}});
 sameOrigin(req('https://saqina-house.vercel.app'));
 for(const origin of [undefined,'https://attacker.example','null'])assert.throws(()=>sameOrigin(req(origin)),{status:403});
});

test('order identity checks skip wallet reads while voucher checks keep them',async t=>{
 const req={headers:{cookie:'__Host-saqina-member=fixture.signature'}};
 const seen=[];
 t.mock.method(globalThis,'fetch',async(_,options)=>{
  seen.push(JSON.parse(options.body));
  return Response.json({member:{id},exp:Date.now()/1000+100});
 });
 await memberFor(req,{identityOnly:true});
 await memberFor(req);
 assert.deepEqual(seen,[{action:'verify',ticket:'fixture.signature',identityOnly:true},{action:'verify',ticket:'fixture.signature'}]);
});
