// Keep the verified Peekaa login separate from the shop's order and owner identities.
const cookie = '__Host-saqina-member';
const cookieFor = (value, age) => cookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;

export default async function member(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (!['GET','POST','DELETE'].includes(req.method)) return res.status(405).end();
  if (req.method !== 'GET' && req.headers.origin !== 'https://'+req.headers.host &&
      !(process.env.VERCEL !== '1' && req.headers.origin === 'http://'+req.headers.host && /^127\.0\.0\.1:\d+$/.test(req.headers.host))) return res.status(403).end();
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie',cookieFor('',0));return res.json({member:null});
  }
  let token = req.method === 'POST' ? req.body?.token :
    (req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
  let exchanged;
  if(req.method==='POST' && req.body?.code){
    const {code,verifier}=req.body;
    if(typeof code!=='string'||code.length>5500||!/^[\w-]+$/.test(code)||typeof verifier!=='string'||!/^[a-f0-9]{64}$/.test(verifier))return res.status(400).end();
    try{
      const exchange=await fetch('https://www.peekaa.asia/api/saqina-membership',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'exchange',code,verifier,identityOnly:true}),signal:AbortSignal.timeout(8000)
      });
      if(!exchange.ok)return res.status(exchange.status===401?401:503).end();
      exchanged=await exchange.json();
      token=exchanged.ticket;
    }catch{return res.status(503).end();}
  }
  if (!token && req.method==='GET') return res.json({member:null});
  if (typeof token!=='string' || token.length>3900 || !/^[\w-]+\.[\w-]+$/.test(token)) return res.status(400).json({error:'Invalid sign-in response.'});
  try {
    let identity=exchanged;
    // Older providers return just the ticket. Verify it before accepting it.
    if(!identity?.member){
      const identityOnly=req.method==='POST'||req.headers['x-saqina-identity']==='1';
      const response=await fetch('https://www.peekaa.asia/api/saqina-membership',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'verify',ticket:token,...(identityOnly?{identityOnly:true}:{})}),signal:AbortSignal.timeout(8000)
      });
      if (response.status===401 || response.status===403) {
        res.setHeader('Set-Cookie',cookieFor('',0));
        return res.status(req.method==='GET'?200:401).json({member:null});
      }
      if (!response.ok) throw Error();
      identity=await response.json();
    }
    const {member,exp}=identity;
    const age=Math.floor(exp-Date.now()/1000);
    if (!member?.id || !Number.isFinite(exp) || !(age>0)) return res.status(401).json({member:null});
    if (req.method==='POST') res.setHeader('Set-Cookie',cookieFor(token,Math.min(age,900)));
    return res.json({member});
  } catch {return res.status(503).json({error:'Peekaa is unavailable. Please try again.'});}
}
