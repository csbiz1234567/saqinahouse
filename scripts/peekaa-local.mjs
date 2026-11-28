// Local fixture transport. No hosted endpoint, credentials or externally supplied actor IDs.
import postgres from 'postgres';
import {createHash,randomUUID,scryptSync,timingSafeEqual} from 'node:crypto';
const sql=postgres({host:'127.0.0.1', port:55483, database:'saqina_peekaa_local',username:'postgres',password:'',max:4,idle_timeout:2});
async function principal(tx,id) {
  await tx`select set_config('request.jwt.claim.sub',${id},true),
    set_config('request.jwt.claims',${JSON.stringify({sub:id,role:'authenticated'})},true)`;
  await tx`set local role authenticated`;
}
async function wallet(tx,m,actor) {
  await principal(tx,actor);
  const [{cards}]=await tx`select public.customer_get_wallet() cards`;
  await tx`reset role`;
  const card=cards.find(c=>c.business.slug==='saqina-local');
  if(!card?.loyalty.enabled)throw Error('Peekaa wallet unavailable');
  return {balance:card.loyalty.balance,unit:card.loyalty.unit};
}
function cents(n){if(!Number.isSafeInteger(n)||n<0||n>10000000)throw Error('Invalid test amount');return n;}
export async function bridge(action,b,device){
  return sql.begin(async tx=>{
    if(action==='draft-read'||action==='draft-save'){
      await tx`select pg_advisory_xact_lock(hashtextextended(${device},1))`;
      const [row]=await tx`select contents,writer,revision::integer from saqina_preview.checkout_drafts where device=${device}`;
      if(action==='draft-read')return row||{revision:0,contents:null};
      const {bag,method,destination,path}=b.contents||{};
      if(!bag||typeof bag!=='object'||Array.isArray(bag)||Object.keys(bag).length>100||
        !Object.entries(bag).every(([id,n])=>/^[a-zA-Z0-9_-]{1,100}$/.test(id)&&Number.isInteger(n)&&n>=1&&n<=99)||
        !['Pickup','Delivery'].includes(method)||typeof destination!=='string'||destination.length>300||
        !['member','guest'].includes(path))throw Error('Invalid checkout draft.');
      const contents={bag,method,destination,path};
      if(row&&JSON.stringify([row.contents.method,row.contents.destination,row.contents.path,Object.entries(row.contents.bag).sort()])===
        JSON.stringify([method,destination,path,Object.entries(bag).sort()]))return row;
      if(typeof b.writer!=='string'||!/^[0-9a-f-]{36}$/.test(b.writer))throw Error('Invalid cart request');
      if((row?.revision||0)!==b.revision)throw Error('Your cart changed in another tab. Refresh to load the saved cart.');
      const [saved]=await tx`insert into saqina_preview.checkout_drafts(device,revision,contents,writer) values(${device},1,${tx.json(contents)},${b.writer})
        on conflict(device) do update set revision=saqina_preview.checkout_drafts.revision+1, contents=excluded.contents,writer=excluded.writer
        returning revision::integer`;
      return saved;
    }
    const [m]=await tx`select * from saqina_preview.merchant`;
    if(action==='join'){
      const alias=String(b.alias).toLowerCase().trim(), pass=b.passphrase;
      if(!/^[a-z0-9_-]{3,40}$/.test(alias)||typeof pass!=='string'||pass.length<8||pass.length>100)throw Error('Use an invented username and a test passphrase of 8–100 characters.');
      const email=alias+'@saqina.example.test';
      let [user]=await tx`select id,encrypted_password from auth.users where email=${email}`;
      if(b.membership==='new'){
        if(user)throw Error('Test username is taken. Choose sign in.');
        const id=randomUUID(), hash=scryptSync(pass,id,32).toString('hex');
        [user]=await tx`insert into auth.users(instance_id,id,aud,role,email,phone,encrypted_password,phone_confirmed_at,created_at,updated_at)
          values('00000000-0000-0000-0000-000000000000',${id},'authenticated','authenticated',${email},'658'||lpad(nextval('saqina_preview.phone')::text,7,'0'),${hash},now(),now(),now()) returning id`;
        await principal(tx,user.id);
        await tx`select public.customer_register_verified_phone(${alias},date '1995-05-05','female','en',true,true,false,${randomUUID()})`;
        await tx`reset role`;
      }else if(!user||!timingSafeEqual(scryptSync(pass,user.id,32),Buffer.from(user.encrypted_password,'hex')))throw Error('Check your test username and passphrase.');
      return enroll(user.id);
    }
    if(action==='exchange'){
      const hash=v=>createHash('sha256').update(String(v)).digest('hex');
      const [grant]=await tx`delete from saqina_preview.login_codes where hash=${hash(b.code)} and challenge=${hash(b.verifier)} and expires_at>now() returning actor`;
      if(!grant)throw Error('Sign-in expired. Reopen Peekaa to continue.');
      await principal(tx,grant.actor);
      const [{profile}]=await tx`select public.customer_get_profile()->'profile' profile`;
      await tx`reset role`;
      if(!profile)throw Error('Finish your Peekaa registration first.');
      return enroll(grant.actor);
    }
    async function enroll(actor){
      await principal(tx,actor);
      await tx`select public.customer_join_business_from_qr_v89(${m.token},${randomUUID()})`;
      await tx`reset role`;
      const [link]=await tx`select l.client_id from public.customer_links l join public.customer_identities i on i.id=l.identity_id where i.auth_user_id=${actor} and l.business_id=${m.business} and l.state='verified'`;
      if(!link)throw Error('Merchant membership was not verified.');
      await tx`insert into saqina_preview.sessions values(${device},${actor},${link.client_id}) on conflict(device) do update set actor=excluded.actor,client=excluded.client`;
      return {id:link.client_id,...await wallet(tx,m,actor)};
    }
    const [session]=await tx`select * from saqina_preview.sessions where device=${device}`;
    if(action==='session')return {id:session?.client||null};
    if(action==='logout'){await tx`delete from saqina_preview.sessions where device=${device}`;return {};}
    if(!session)throw Error('Sign in to your local Peekaa test member.');
    if(action==='wallet')return wallet(tx,m,session.actor);
    if(action==='sale'&&session.client!==b.memberId)throw Error('The signed-in member changed. Review checkout again.');
    const order=b.order;
    await tx`select pg_advisory_xact_lock(hashtextextended(${order},0))`;
    let [o]=await tx`select * from saqina_preview.orders where id=${order}`;
    if(o&&(o.device!==device||o.actor!==session.actor))throw Error('Order unavailable for this member.');
    const merch=cents(b.merchandise), delivery=cents(b.delivery);
    await principal(tx,m.actor);
    if(action==='sale'&&!o){
      if(!merch)throw Error('Empty sale');
      const [{sale}]=await tx`select public.record_quick_sale(${m.business},${merch},'cash',${session.client},${m.staff},${m.branch},'Local Saqina checkout',${order},true)#>>'{sale,id}' sale`;
      await tx`reset role`;
      await tx`insert into saqina_preview.orders values(${order},${device},${session.actor},${session.client},${sale},${merch},${delivery})`;
    }else if(action==='refund'){
      if(!o)throw Error('Unknown test order');
      await tx`reset role`;
      const [prior]=await tx`select * from saqina_preview.operations where id=${b.operation}`;
      if(prior&&(prior.order_id!==order||prior.merchandise!==merch||prior.delivery!==delivery))throw Error('Conflicting refund request');
      if(!prior){
        if(!merch&&!delivery||merch>o.merchandise||delivery>o.delivery)throw Error('Refund exceeds remaining value');
        let sale=o.sale;
        await principal(tx,m.actor);
        if(merch===o.merchandise&&merch>0)await tx`select public.reverse_sale(${m.business},${sale},'Local checkout refund',${b.operation},'Local preview','none')`;
        else if(merch>0){const [r]=await tx`select public.correct_quick_sale_amount_v84(${m.business},${sale},${o.merchandise-merch},${b.operation},'Local checkout partial refund')->>'replacement_sale_id' sale`;sale=r.sale;}
        await tx`reset role`;
        await tx`update saqina_preview.orders set sale=${sale},merchandise=merchandise-${merch},delivery=delivery-${delivery} where id=${order}`;
        await tx`insert into saqina_preview.operations values(${b.operation},${order},${merch},${delivery})`;
      }
    }else if(action!=='sale')throw Error('Unknown action');
    await tx`reset role`;
    return wallet(tx,m,session.actor);
  });
}
