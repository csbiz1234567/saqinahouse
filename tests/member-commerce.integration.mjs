// Isolated local PostgreSQL + stub payment transport. No production database or payment calls.
import postgres from 'postgres';
import assert from 'node:assert/strict';
import {memberOrders,customerAction} from '../server/member-commerce.js';
const port=Number(process.env.SAQINA_MEMBER_TEST_PORT);
assert.equal(port,45563,'This test must target the dedicated local fixture database.');
const admin=postgres({host:'127.0.0.1',port,database:'postgres',username:'saqina_test',max:1});
const sql=postgres({host:'127.0.0.1',port,database:'postgres',username:'saqina_test',max:1});
const a={id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'},b={id:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'};
const product='11111111-1111-4111-8111-111111111111';
let paymentCalls=0,verifyCalls=0;
try{
 await admin.unsafe(`create schema saqina;
 create role saqina_runtime_test;
 create table saqina.settings(rate int,pickup text,returns text,discount int);
 insert into saqina.settings values(500,'Synthetic pickup',null,0);
 create table saqina.products(id uuid primary key,catalog_key text,name text,photo text,size text,variant text,price int,eta text,visible boolean,physical int,reserved int default 0,available int generated always as (physical-reserved) stored,min_days int,max_days int,business boolean,check(reserved>=0 and physical>=reserved));
 create table saqina.orders(id uuid primary key,buyer uuid not null,buyer_email text,peekaa_member uuid,created timestamptz default now(),stage text default 'Awaiting payment',payment text default 'Pending',fulfilment text default 'Awaiting stock',items jsonb,total int,method text,destination text,terms jsonb,parcels jsonb default '[]');
 create table saqina.events(id bigint generated always as identity,order_id uuid,stage text,created timestamptz default now());
 create table saqina.subscriptions(endpoint text primary key,recipient uuid,subscription jsonb);
 grant usage on schema saqina to saqina_runtime_test;
 grant select,insert,update on all tables in schema saqina to saqina_runtime_test;
 grant usage on all sequences in schema saqina to saqina_runtime_test;
 alter table saqina.orders enable row level security;
 create policy server_orders on saqina.orders to saqina_runtime_test using(true) with check(true);
 alter table saqina.products enable row level security;
 create policy server_products on saqina.products to saqina_runtime_test using(true) with check(true);`);
 await admin`insert into saqina.products(id,catalog_key,name,price,eta,visible,physical,min_days,max_days,business) values(${product},'synthetic-oil','Synthetic oil',2000,'1–3 days',true,10,1,3,false)`;
 // Earlier linked orders are recoverable even when buyer was a different shop identity.
 await admin`insert into saqina.orders(id,buyer,peekaa_member,created,items,total,method,destination) values('22222222-2222-4222-8222-222222222222',${b.id},${a.id},now()-interval '6 months','[]',1000,'Pickup','Historical linked order'),('33333333-3333-4333-8333-333333333333',${a.id},null,now(),'[]',1000,'Pickup','Unlinked historical order')`;
 await sql`set role saqina_runtime_test`;
 assert.equal((await sql`select current_user`)[0].current_user,'saqina_runtime_test');
 const stripe={checkout:{sessions:{create:async(payload,options)=>{paymentCalls++;assert.equal(payload.mode,'payment');assert.equal(payload.line_items[0].price_data.unit_amount,4000);assert.equal(payload.success_url,'https://saqina-house.vercel.app/#orders');assert.ok(options.idempotencyKey);return {url:'https://checkout.stripe.com/synthetic'}}}}};
 const body={items:[{id:product,qty:2}],total:4000,method:'Pickup',buyer:b.id,peekaa_member:b.id,memberId:b.id};
 const req={method:'POST',headers:{host:'saqina-house.vercel.app',origin:'https://saqina-house.vercel.app',authorization:'Bearer unrelated-shop-token'}};
 const options={action:'checkout',body,sql,stripe,webhookSecret:'fixture',origin:'https://saqina-house.vercel.app',expirePayment:async()=>{throw Error('Unexpected payment failure')}};
 const response=()=>({json(value){this.value=value}});
 const before=(await admin`select count(*)::int as n from saqina.orders`)[0].n;
 await assert.rejects(customerAction(req,response(),options),{status:401});
 assert.equal(paymentCalls,0);assert.equal((await admin`select count(*)::int as n from saqina.orders`)[0].n,before);assert.equal((await admin`select reserved from saqina.products`)[0].reserved,0);
 const verified={...options,verifyMember:async()=>{verifyCalls++;return a}};
 await assert.rejects(customerAction({...req,headers:{...req.headers,origin:'https://attacker.example'}},response(),verified),{status:403});assert.equal(verifyCalls,0);
 // A stocked item on hold cannot be ordered by either public key or raw inventory ID.
 await admin`update saqina.products set catalog_key='youxi-8-17' where id=${product}`;
 for(const id of [product,'youxi-8-17']){
   await assert.rejects(customerAction(req,response(),{...verified,body:{...body,items:[{id,qty:2}]}}),/Availability changed/);
   assert.equal(paymentCalls,0);
   assert.equal((await admin`select reserved from saqina.products`)[0].reserved,0);
 }
 await admin`update saqina.products set catalog_key='synthetic-oil' where id=${product}`;
 const res=response();assert.equal(await customerAction(req,res,verified),true);assert.equal(paymentCalls,1);
 const [saved]=await admin`select * from saqina.orders where id=${res.value.orderId}`;
 assert.equal(saved.buyer,a.id);assert.equal(saved.peekaa_member,a.id);assert.equal(saved.buyer_email,null);assert.equal(saved.total,4000);
 assert.deepEqual(saved.items[0].leadTime,{min_days:1,max_days:3,business:false});
 assert.equal((await admin`select reserved from saqina.products`)[0].reserved,2);
 const own=await memberOrders(sql,a),other=await memberOrders(sql,b);
 assert.equal(own.length,2);assert.ok(own.some(o=>o.destination==='Historical linked order'));assert.ok(!own.some(o=>o.destination==='Unlinked historical order'));assert.equal(other.length,0);
 // Tampered totals roll back stock reservations and never create a payment session.
 await assert.rejects(customerAction(req,response(),{...verified,body:{...body,total:1}}),/Pricing changed/);
 assert.equal(paymentCalls,1);assert.equal((await admin`select reserved from saqina.products`)[0].reserved,2);
 // Session failure also occurs before mutation even if a previous verified identity existed.
 await assert.rejects(customerAction(req,response(),{...verified,verifyMember:async()=>{throw Object.assign(Error('Expired sign-in'),{status:401})}}),{status:401});
 assert.equal(paymentCalls,1);assert.equal((await admin`select reserved from saqina.products`)[0].reserved,2);
 console.log('Local PostgreSQL passed: guest/shop-only checkout rejected, CSRF rejected, verified ownership ignores forged IDs, historical account recovery, cross-account isolation, pricing rollback and expired-session rejection.');
}finally{await sql.end();await admin.end()}
