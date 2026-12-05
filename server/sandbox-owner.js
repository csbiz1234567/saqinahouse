import {createHmac, timingSafeEqual, scryptSync} from 'node:crypto';
import {manage} from './workspace.js';
import {sameStorefrontOrigin} from './shop-origin.js';

const account = 'owner@example.test';
const cookie = '__Host-saqina-sandbox';
const lifetime = 3600;

export function testOrders(sql) {
  return sql`select id,qty,label,total,state,created_at,parcels,fulfilment,timeline,peekaa_used_at,
    (select physical from saqina.test_stock) as physical,
    (select reserved from saqina.test_stock) as reserved
    from saqina.test_orders order by created_at desc`;
}

export async function sandboxOwner(req,res,sql,body) {
  const config = process.env.SANDBOX_OWNER_AUTH;
  if (!config || !/^(sk|rk|rkcs)_test_/.test(process.env.STRIPE_TEST_SECRET_KEY || ''))
    return res.status(503).json({error:'Sandbox unavailable.'});
  const [salt, verifier, key] = config.trim().split('.');
  const sign = expires => createHmac('sha256',key).update(account+'|'+expires).digest('hex');
  const setCookie = (value,age) => res.setHeader('Set-Cookie',
    cookie+'='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict');
  if (req.method==='POST') {
    if (!sameStorefrontOrigin(req.headers))
      return res.status(403).json({error:'Open the sandbox on Saqina House.'});
    if (body.kind==='Logout') {
      setCookie('',0);
      return res.json({ok:true});
    }
    if (body.kind==='Login') {
      if (body.email!==account || typeof body.password!=='string' || body.password.length>128 ||
          !timingSafeEqual(scryptSync(body.password,salt,32),Buffer.from(verifier,'hex')))
        return res.status(401).json({error:'Check your sandbox email and password.'});
      const expires = String(Date.now()+lifetime*1000);
      setCookie(expires+'.'+sign(expires),lifetime);
      return res.json({ok:true});
    }
  }
  const value = (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='));
  const [expires,signature] = (value?.slice(cookie.length+1)||'').split('.');
  if (!(Number(expires)>Date.now()) || !/^[a-f0-9]{64}$/.test(signature||'') ||
      !timingSafeEqual(Buffer.from(signature),Buffer.from(sign(expires))))
    return res.status(401).json({error:'Sign in to the sandbox.'});
  if (req.method==='GET') {
    const [stock] = await sql`select physical, reserved from saqina.test_stock where singleton`;
    return res.json({orders:await testOrders(sql),stock});
  }
  if (req.method==='POST' && body.kind==='Add test stock') {
    const {qty,physical} = body;
    if (!Number.isSafeInteger(qty) || qty<1 || qty>99 || !Number.isSafeInteger(physical))
      return res.status(400).json({error:'Enter a test stock quantity from 1 to 99.'});
    const [stock] = await sql`update saqina.test_stock set physical=physical+${qty}
      where singleton and physical=${physical} returning physical, reserved`;
    if (!stock) return res.status(409).json({error:'Stock changed. Refresh the sandbox and try again.'});
    return res.json({ok:true,stock});
  }
  if (req.method!=='POST' || body.kind!=='Order' || body.sandbox!==true)
    return res.status(403).json({error:'Test deliveries only.'});
  await manage(sql,body,account);
  return res.json({ok:true});
}
