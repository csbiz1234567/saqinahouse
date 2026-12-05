// Reconcile existing controls instead of unmounting the screen after every action.
const key = node => node.nodeType === 1 ? node.id || ['data-key','data-order-id','data-product-id','data-product-stepper','data-pick'].map(name => node.hasAttribute(name) ? name+':'+node.getAttribute(name) : '').find(Boolean) || (node.hasAttribute('data-act') ? 'action:'+node.dataset.act+':'+(node.dataset.id||'') : node.hasAttribute('data-do') ? 'command:'+node.dataset.do : node.name ? node.tagName+':'+node.name : '') : '';
const compatible = (a,b) => a.nodeType===b.nodeType && a.nodeName===b.nodeName && key(a)===key(b);
export function patchHTML(root,html,{preserve=[]}={}) {
 const template=document.createElement('template');
 template.innerHTML=html;
 const positions=[root,...root.querySelectorAll('*')].filter(el=>el.scrollTop||el.scrollLeft).map(el=>[el,el.scrollLeft,el.scrollTop]);
 const x=window.scrollX,y=window.scrollY;
 function patch(current,next) {
  if(current.nodeType!==1){if(current.nodeValue!==next.nodeValue)current.nodeValue=next.nodeValue;return}
  // The hero owns its media, animation state and event listeners.
  if(current.localName==='oil-feature'||preserve.some(selector=>current.matches(selector)))return;
  const field=current.matches('input,textarea,select');
  const dirty=field && current.closest('form') && (current.tagName==='SELECT' ? current.value!==[...current.options].find(o=>o.defaultSelected)?.value : ['checkbox','radio'].includes(current.type) ? current.checked!==current.defaultChecked : current.value!==current.defaultValue);
  const value=current.value,checked=current.checked,open=current.open;
  for(const attr of [...current.attributes])if(!next.hasAttribute(attr.name))current.removeAttribute(attr.name);
  for(const attr of next.attributes)if(current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
  children(current,next);
  if(field){
   if(current.type!=='file')current.value=dirty?value:next.value;
   if(current.tagName==='INPUT')current.checked=dirty?checked:next.checked;
  }
  if(current.tagName==='DETAILS')current.open=open;
 }
 function children(parent,next) {
  const original=[...parent.childNodes],used=new Set();
  const keyed=new Map();
  for(const node of original)if(key(node)){const matches=keyed.get(key(node))||[];matches.push(node);keyed.set(key(node),matches)}
  let cursor=parent.firstChild;
  for(const desired of [...next.childNodes]){
   let node=key(desired)?keyed.get(key(desired))?.shift():original.find(node=>!used.has(node)&&!key(node)&&compatible(node,desired));
   if(node&&!compatible(node,desired))node=null;
   if(!node){node=desired.cloneNode(true);parent.insertBefore(node,cursor)}
   else {if(node!==cursor)parent.insertBefore(node,cursor);patch(node,desired)}
   used.add(node);cursor=node.nextSibling;
  }
  for(const node of original)if(!used.has(node))node.remove();
 }
 children(root,template.content);
 for(const [el,left,top] of positions)if(el.isConnected){el.scrollLeft=left;el.scrollTop=top}
 if(window.scrollX!==x||window.scrollY!==y)window.scrollTo({left:x,top:y,behavior:'instant'});
}
