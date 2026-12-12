import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/member.js';

test('Peekaa return validates the identity and profile before issuing a bounded shop cookie',async t=>{
 const origin='https://saqina-house.vercel.app';
 const token='fixture.signature';
 async function call(method,headers={},body={}) {
   const res={headers:{},statusCode:200,setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},json(x){this.data=x},end(){}};
   await handler({method,body,headers:{host:'saqina-house.vercel.app',origin,...headers}},res);
   return res;
 }
 let allowed=false,calls=0;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   assert.equal(url,'https://www.peekaa.asia/api/saqina-membership');
   assert.deepEqual(JSON.parse(options.body),{action:'verify',ticket:token,...(calls++<2?{identityOnly:true}:{})});
   return Response.json(allowed?{member:{id:'test-id',name:'Test member'},exp:Date.now()/1000+120}:{},{status:allowed?200:401});
 });
 assert.equal((await call('GET')).data.member,null);
 assert.equal((await call('POST',{origin:'https://example.org'},{token})).statusCode,403);
 assert.equal((await call('POST',{}, {token})).statusCode,401);
 allowed=true;
 const accepted=await call('POST',{}, {token});
 assert.deepEqual(accepted.data.member,{id:'test-id',name:'Test member'});
 const cookie=accepted.headers['Set-Cookie'];assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);
 assert.deepEqual((await call('GET',{cookie:cookie.split(';')[0]})).data,accepted.data);
 assert.match((await call('DELETE')).headers['Set-Cookie'],/Max-Age=0/);
});
