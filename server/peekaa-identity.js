const fail=(message,status=401)=>{throw Object.assign(new Error(message),{status})};
export function memberId(member){
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(member?.id))fail('Please sign in with Peekaa again.');
 return member.id;
}
export async function memberFor(req,{identityOnly=false}={}){
 const ticket=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-saqina-member='))?.slice('__Host-saqina-member='.length);
 if(typeof ticket!=='string'||ticket.length>3900||! /^[\w-]+\.[\w-]+$/.test(ticket))fail('Sign in with Peekaa to continue.');
 let response;
 try{response=await fetch('https://www.peekaa.asia/api/saqina-membership',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'verify',ticket,...(identityOnly?{identityOnly:true}:{})}),signal:AbortSignal.timeout(10000)})}catch{fail('Peekaa is temporarily unavailable. Please try again.',503)}
 if(!response.ok)fail(response.status===401||response.status===403?'Please sign in with Peekaa again.':'Peekaa is temporarily unavailable. Please try again.',[401,403].includes(response.status)?401:503);
 let data;try{data=await response.json()}catch{fail('Membership is temporarily unavailable.',503)}
 if(!Number.isFinite(data.exp)||data.exp<=Date.now()/1000)fail('Please sign in with Peekaa again.');
 memberId(data.member);
 return data.member;
}
export function sameOrigin(req){
 const expected='https://'+req.headers.host;
 const local=process.env.VERCEL!=='1'&&/^127\.0\.0\.1:\d+$/.test(req.headers.host)&&req.headers.origin==='http://'+req.headers.host;
 if(req.headers.origin!==expected&&!local)fail('Request origin is not allowed.',403);
}
