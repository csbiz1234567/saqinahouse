const provider='https://www.peekaa.asia';
const canonical=location.origin==='https://saqinahouse.com';
let popup, state, timer, pending;
const timeout=()=>AbortSignal.timeout(20000);
// The exchange only sets a session cookie. Repeat a transient failure once
// with the same proof. Never retry rejected credentials or change identities.
async function confirmSession(options,canRetry=()=>true){
  const send=()=>fetch('/api/member',{...options,signal:timeout()});
  let response;
  try{
    response=await send();
    if(![502,503,504].includes(response.status))return response;
  }catch(error){
    if(!(error instanceof TypeError || error.name==='TimeoutError'))throw error;
  }
  if(!canRetry())throw Error('Sign-in superseded');
  return send();
}
let revision=0;
export let member=null;
export let verified=false;
export function invalidateMember(){revision++;member=null;verified=false}
export async function readMember(identityOnly=false) {
  const request=++revision;
  try {
    const r=identityOnly
      ? await confirmSession({cache:'no-store',headers:{'X-Saqina-Identity':'1'}},()=>request===revision)
      : await fetch('/api/member',{cache:'no-store',signal:timeout()});
    if(!r.ok) throw Error();
    const data=await r.json();
    if(request===revision){member=data.member;verified=Boolean(member)}
  } catch {
    if(request===revision){verified=false;if(member)member={...member,wallet:{unavailable:true}}}
  }
}
// The cookie has already been verified. A slow rewards service must not hold up navigation.
export async function loadRewards(){
  if(!verified||!member||member.wallet)return;
  const current=member,request=revision;
  current.wallet={loading:true};
  let wallet={unavailable:true};
  try{
    const r=await fetch('/api/member',{cache:'no-store',signal:timeout()});
    if(r.ok){
      const data=await r.json();
      if(request!==revision||member!==current)return;
      if(data.member?.id!==current.id){
        invalidateMember();
        dispatchEvent(new Event('peekaa-session-changed'));
        return;
      }
      wallet=data.member.wallet||wallet;
    }
  }catch{}
  if(request!==revision||member!==current)return;
  current.wallet=wallet;
  dispatchEvent(new Event('peekaa-rewards-ready'));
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
    document.querySelector('.store-header').after(note);
  }
  note.textContent=text;
  if(retry){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=canonical?'Continue in this tab':'Reopen sign-in';
    button.onclick=()=>{
      if(pending)return;
      popup?.close();
      reset();
      openPeekaa(canonical);
    };
    const dismiss=document.createElement('button');
    dismiss.type='button';
    dismiss.textContent='Dismiss';
    dismiss.onclick=()=>note.remove();
    note.append(' ',button,dismiss);
  }
}
const attemptKey='saqina-login-attempt';
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
async function sameTab(url,renewed=false){
  pending=true;
  feedback('Opening Peekaa…');
  try{
    const verifier=hex(crypto.getRandomValues(new Uint8Array(32)));
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
    sessionStorage.setItem(attemptKey,JSON.stringify({state,verifier,renewed,route:location.hash,until:Date.now()+15*60000}));
    url.searchParams.set('saqina_challenge',hex(new Uint8Array(digest)));
    // Use Peekaa's public entry URL. Its HTTPS redirect establishes the canonical
    // host before WebKit loads the login document. Messages still require www.
    url.hostname='peekaa.asia';
    location.assign(url.href);
  }catch{
    reset();
    feedback('Allow site storage to sign in with Peekaa.',true);
  }
}
window.addEventListener('pageshow',event=>{
  if(event.persisted && !popup){
    reset();
    location.reload();
  }
});
export async function finishReturn(){
  if(!location.hash.startsWith('#saqina-return='))return null;
  const [returned,code]=location.hash.slice('#saqina-return='.length).split('.');
  history.replaceState(null,'',location.pathname);
  try{
    const attempt=JSON.parse(sessionStorage.getItem(attemptKey));
    if(!attempt || attempt.state!==returned)return false;
    sessionStorage.removeItem(attemptKey);
    if(attempt.route?.startsWith('#'))history.replaceState(null,'',attempt.route);
    if(!code || code==='error' || !Number.isFinite(attempt.until))return false;
    if(attempt.until<=Date.now()){
      // A long pause on the login screen can outlive the initiating tab's proof.
      // Discard it completely and start at most one fresh challenge.
      if(!canonical || attempt.renewed)return false;
      await openPeekaa(true,true);
      return null;
    }
    document.querySelector('#main').textContent='Confirming your Peekaa sign-in…';
    const r=await confirmSession({method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({code,verifier:attempt.verifier})});
    return r.ok && ((await r.json()).member?.id || false);
  }catch{return false;}
}
export function returnProblem(){
  feedback('We couldn’t confirm your sign-in. Your bag is saved.',true);
}
export function openPeekaa(inThisTab=false,renewed=false){
  if(pending)return;
  if(popup && !popup.closed){
    popup.focus();
    feedback('Finish signing in with Peekaa.',true);
    return;
  }
  reset();
  state=crypto.randomUUID();
  const url=new URL('/login/saqinahouse',provider);
  url.searchParams.set('saqina_handoff',state);
  if(document.documentElement?.lang==='zh-Hans')url.searchParams.set('lang','zh');
  url.hash='/customer/login';
  // Tablets with a mouse can report a fine primary pointer even in mobile Safari.
  if(canonical && (inThisTab || navigator.maxTouchPoints>0 || matchMedia('(pointer: coarse)').matches))return sameTab(url,renewed);
  const left=Math.round(screenX+(outerWidth-520)/2);
  const top=Math.max(0,Math.round(screenY+(outerHeight-760)/2));
  popup=window.open(url.href,'_blank',`popup,width=520,height=760,left=${left},top=${top}`);
  if(!popup){
    if(canonical)return sameTab(url,renewed);
    reset();
    feedback('Allow pop-ups for Saqina House, then try again.',true);
    return;
  }
  popup.focus();
  feedback('Opening Peekaa…',true);
  const expires=Date.now()+15*60000;
  timer=setInterval(()=>{
    if(!pending && (popup?.closed || Date.now()>expires)){
      reset();
      returnProblem();
    }
  },500);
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
    const r=await fetch('/api/member',{method:'POST',signal:timeout(),headers:{'Content-Type':'application/json'},body:JSON.stringify({token:e.data.token})});
    const data=await r.json();
    if(!r.ok || !data.member)throw Error(data.error||'Your sign-in expired. Try again.');
    if(state!==attempt)return;
    // Confirm the shop session survived the cookie round trip before closing Peekaa.
    await readMember(true);
    if(state!==attempt)return;
    if(!verified || member?.id!==data.member.id){invalidateMember();throw Error('Session unavailable');}
    if(!win.closed)win.postMessage({type:'saqina-shop-accepted',state},provider);
    reset();win.close();window.focus();
    dispatchEvent(new Event('peekaa-member-returned'));
  }catch{
    if(state!==attempt)return;
    // An automatic retry loop can strand customers in the provider window.
    reset();
    win.close();
    window.focus();
    returnProblem();
  }
});
