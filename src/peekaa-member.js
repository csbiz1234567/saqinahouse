const provider='https://www.peekaa.asia';
let popup, state, timer, pending;
let revision=0;
export let member=null;
export let verified=false;
export function invalidateMember(){revision++;member=null;verified=false}
export async function readMember() {
  const request=++revision;
  try {
    const r=await fetch('/api/member',{cache:'no-store'});
    if(!r.ok) throw Error();
    const data=await r.json();
    if(request===revision){member=data.member;verified=Boolean(member)}
  } catch {
    if(request===revision){verified=false;if(member)member={...member,wallet:{unavailable:true}}}
  }
}
export async function signOutMember() {
  const r=await fetch('/api/member',{method:'DELETE'});
  if(!r.ok) throw Error('Please try signing out again.');
  revision++;
  member=null;verified=false;
}
function reset(){
  clearInterval(timer);
  popup=state=pending=null;
  document.querySelector('#peekaa-feedback')?.remove();
}
function feedback(text,retry=false){
  let note=document.querySelector('#peekaa-feedback');
  if(!note){
    note=document.createElement('div');
    note.id='peekaa-feedback';
    note.setAttribute('role','status');
    const trigger=document.querySelector('[data-act="peekaa-shop-login"]') || document.querySelector('.utility');
    trigger.after(note);
  }
  note.textContent=text;
  if(retry){
    const button=document.createElement('button');
    button.type='button';
    button.textContent='Reopen sign-in';
    button.onclick=()=>{
      if(pending)return;
      popup?.close();
      reset();
      openPeekaa();
    };
    note.append(' ',button);
  }
}
export function openPeekaa(){
  if(pending)return;
  if(popup && !popup.closed){
    popup.focus();
    feedback('Finish signing in with Peekaa.',true);
    return;
  }
  reset();
  state=crypto.randomUUID();
  const url=new URL('/index.html',provider);
  url.searchParams.set('saqina_handoff',state);
  url.hash='/customer/login';
  const left=Math.round(screenX+(outerWidth-520)/2);
  const top=Math.max(0,Math.round(screenY+(outerHeight-760)/2));
  popup=window.open(url.href,'_blank',`popup,width=520,height=760,left=${left},top=${top}`);
  if(!popup){
    reset();
    feedback('Allow pop-ups for Saqina House, then try again.',true);
    return;
  }
  popup.focus();
  feedback('Opening Peekaa…',true);
  timer=setInterval(()=>{if(popup?.closed && !pending)reset()},500);
}
window.addEventListener('message',async e=>{
  if(!popup || e.source!==popup || e.origin!==provider || !state || e.data?.state!==state)return;
  if(e.data.type==='peekaa-shop-ready'){
    feedback('Finish signing in with Peekaa.',true);
    popup.postMessage({type:'saqina-shop-connect',state},provider);return;
  }
  if(e.data.type!=='peekaa-shop-return'||typeof e.data.token!=='string')return;
  if(pending)return;
  const attempt=state,win=popup;
  pending=true;
  feedback('Confirming sign-in…');
  try{
    const r=await fetch('/api/member',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:e.data.token})});
    const data=await r.json();
    if(!r.ok || !data.member)throw Error(data.error||'Your sign-in expired. Try again.');
    if(state!==attempt)return;
    revision++;
    member=data.member;verified=true;
    if(!win.closed)win.postMessage({type:'saqina-shop-accepted',state},provider);
    reset();win.close();window.focus();
    dispatchEvent(new Event('peekaa-member-returned'));
  }catch(err){
    if(state!==attempt)return;
    pending=false;
    if(win.closed)reset();
    else win.postMessage({type:'saqina-shop-retry',state:attempt},provider);
    feedback(err.message,true);
  }
});
