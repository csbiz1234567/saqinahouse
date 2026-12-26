// Some embedded browsers deny Web Storage. Keep browsing and enquiries usable
// in this page, but never start a payment without durable redirect state.
export function shopStorage(name){
 const fallback=new Map();
 let blocked=false;
 function access(method,...args){
  if(!blocked){
   try{return globalThis[name][method](...args)}catch{blocked=true}
  }
  if(method==='setItem')fallback.set(args[0],String(args[1]));
  if(method==='removeItem')fallback.delete(args[0]);
  if(method==='getItem')return fallback.get(args[0])??null;
 }
 return {
  getItem:key=>access('getItem',key),
  setItem:(key,value)=>access('setItem',key,value),
  removeItem:key=>access('removeItem',key),
  writable(){
   const key='saqina-storage-probe';
   access('setItem',key,'1');
   const ok=access('getItem',key)==='1';
   access('removeItem',key);
   return ok&&!blocked;
  }
 };
}
export const shopTab=shopStorage('sessionStorage');
export const shopLocal=shopStorage('localStorage');
