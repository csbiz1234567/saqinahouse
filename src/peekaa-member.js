const provider='https://www.peekaa.asia';
let popup, state, timer;
export let member=null;
export async function readMember() {
  try {
    const r=await fetch('/api/member',{cache:'no-store'});
    if(r.ok) member=(await r.json()).member;
  } catch { /* Shopping remains available when the identity service is offline. */ }
}
export async function signOutMember() {
  const r=await fetch('/api/member',{method:'DELETE'});
  if(!r.ok) throw Error('Please try signing out again.');
  member=null;
}
export function openPeekaa() {
  if(popup && !popup.closed){popup.focus();return;}
  state=crypto.randomUUID();
  const url=new URL('/index.html',provider);
  url.searchParams.set('saqina_handoff',state);
  url.hash='/customer/login';
  popup=window.open(url.href,'_blank','popup,width=520,height=760');
  if(!popup){document.querySelector('#status').textContent='Allow the Peekaa sign-in window and try again.';return;}
  timer=setInterval(()=>{if(popup?.closed){clearInterval(timer);popup=null;state=null;}},500);
}
window.addEventListener('message',async e=>{
  if(!popup || e.source!==popup || e.origin!==provider || !state || e.data?.state!==state)return;
  if(e.data.type==='peekaa-shop-ready'){
    popup.postMessage({type:'saqina-shop-connect',state},provider);return;
  }
  if(e.data.type!=='peekaa-shop-return'||typeof e.data.token!=='string')return;
  const attempt=state,win=popup;
  try{
    const r=await fetch('/api/member',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:e.data.token})});
    const data=await r.json();
    if(!r.ok || !data.member)throw Error(data.error||'Your sign-in expired. Try again.');
    if(state!==attempt)return;
    member=data.member;
    win.postMessage({type:'saqina-shop-accepted',state},provider);
    clearInterval(timer);popup=null;state=null;win.close();window.focus();
    dispatchEvent(new Event('peekaa-member-returned'));
  }catch(err){document.querySelector('#status').textContent=err.message;win.postMessage({type:'saqina-shop-retry',state:attempt},provider);}
});
