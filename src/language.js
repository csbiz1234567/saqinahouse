import {enquiryIntro} from './customer-help.js';
import {copy} from './zh-copy.js';
import {productNames} from './zh-products.js';
import {menuCatalog} from './menu-catalog.js';

const names = new Map(menuCatalog.map(p=>[p.name,productNames[p.id]]));
export function searchTerms(p,category=''){
 return [p.name,p.brand,p.category,category,productNames[p.catalog_key||p.id],copy[category],copy[p.category]].join(' ').toLowerCase();
}
export function chinese(s){
 if(Object.hasOwn(copy,s))return copy[s];
 if(names.has(s))return names.get(s);
 if(s.startsWith('Results for “'))return '“'+s.slice(13,-1)+'”的搜索结果';
 if(s.startsWith('Hello, '))return '你好，'+s.slice(7);
 if(s.startsWith('Owner dashboard / '))return '店主后台 / '+chinese(s.slice(18));
 if(s.startsWith('Estimated delivery by '))return '预计最迟于'+chinese(s.slice(22))+'送达';
 if(s.startsWith('Estimated delivery '))return '预计送达 '+s.slice(19).split(' – ').map(chinese).join(' 至 ');
 if(s.startsWith('Hi Saqina House, I’d like to book '))return '你好，我想预约'+s.split('to book ')[1].split('. What times')[0].split(', ').map(chinese).join('、')+'。请问有哪些可选时间？';
 if(s.startsWith(enquiryIntro+'\n')){
  const lines=s.split('\n').slice(1).map(line=>line.replace(/^(\d+ × )(.+)$/,(_,qty,name)=>qty+chinese(name)));
  return ['你好，请问以下商品是否有货？请帮我确认价格和配送或自取方式。',...lines].join('\n');
 }
 const question='Hi Saqina House, I have a question about ';
 if(s.startsWith(question))return '你好，我想咨询「'+chinese(s.slice(question.length))+'」的详情。';
 const pairing=s.match(/^Hi Saqina House, could you check if the (.+) with (.+) would suit me and confirm the price[?]$/);
 if(pairing)return '你好，请问'+chinese(pairing[1])+'搭配'+chinese(pairing[2])+'适合我吗？价格是多少？';
 if(s.startsWith('· '))return '· '+chinese(s.slice(2));
 if(s.includes(' · '))return s.split(' · ').map(chinese).join(' · ');
 const counted=s.match(/^(.+) (\d+)$/);
 if(counted&&Object.hasOwn(copy,counted[1]))return copy[counted[1]]+' '+counted[2];
 return s.replace(/^(\d+) of (\d+) counted$/,'已盘点 $1 / $2 件').replace(/^(\d+) changes?$/,'更改 $1 件').replace(/^(\d+) incoming$/,'在途 $1 件')
 .replace(/^(\d+) of (\d+) products$/,'显示 $1 件，共 $2 件').replace(/^(\d+) selected$/,'已选 $1 件')
 .replace(/^(\d+) paid orders$/,'$1 笔已付款订单').replace(/^(\d+) matching$/,'$1 条结果')
 .replace(/^Edit filtered [(](\d+)[)]$/,'编辑筛选结果（$1）').replace(/^Bulk edit [(](\d+)[)]$/,'批量编辑（$1）')
 .replace(/^(\d+) needed$/,'需要 $1 件').replace(/^(\d+) on hand$/,'现有库存 $1').replace(/^(\d+) reserved$/,'已预留 $1').replace(/^(\d+) available$/,'可售 $1')
 .replace(/^([\d–-]+) days$/,'$1 天').replace(/^Shopping bag, (\d+) items?$/,'购物袋，共 $1 件')
 .replace(/^(\d+) products?$/,'$1 件商品').replace(/^(\d+) pieces$/,'$1 件').replace(/^(\d+) vials$/,'$1 支')
 .replace(/^([\d,]+) points?$/i,'$1 积分').replace(/^Only (\d+) available$/,'仅剩 $1 件')
 .replace(/^([\d.]+)% off$/,'立减 $1%').replace(/^(S\$[\d,.]+) each$/,'每件 $1')
 .replace(/^Save (.+) to Wish List$/,(_,n)=>'收藏'+chinese(n))
 .replace(/^(Save|Add) (.+) to bag$/,(_,v,n)=>'将'+chinese(n)+(v==='Save'?'存入':'加入')+'购物袋')
 .replace(/^([\d.]+)% off the collection$/,'全系列立减 $1%')
 .replace(/^(Decrease|Increase) quantity of (.+)$/,(_,v,n)=>(v==='Increase'?'增加':'减少')+chinese(n)+'的数量')
 .replace(/^(Remove|Decrease|Increase) (.+)$/,(_,v,n)=>({Remove:'移除',Decrease:'减少',Increase:'增加'})[v]+chinese(n))
 .replace(/^Total including (S\$[\d,.]+) delivery/,'合计（含运费 $1）').replace(/^Total including pickup/,'自取合计')
 .replace(/^Estimated skincare total after discounts is (S\$[\d,.]+)\. Spend (S\$[\d,.]+) more on eligible skincare in this order\.$/,'预计折后护肤品金额为 $1。再买 $2 指定护肤品即可获赠免费护理。')
 .replace(/^Estimated skincare total after discounts is (S\$[\d,.]+)\. Your bag meets the S\$500 minimum. Book your free facial after purchase\.$/,'预计折后护肤品金额为 $1，已满 S$500。购买后即可预约免费护理。')
 .replace(/^Order #/,'订单号 #').replace(/^Parcel (\d+)/,'包裹 $1').replace(/^Track parcel/,'追踪包裹').replace(/^Qty /,'数量 ').replace(/^Expires /,'有效期至 ')
 .replace(/^(\d+) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})$/,(_,d,m,y)=>y+'年'+('JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m)/3+1)+'月'+d+'日');
}

// Keep original text per node. Never replace markup, customer input or form values.
export function setupLanguage(){
 const key='saqina-language';
 let lang=new URLSearchParams(location.search).get('lang');
 try{lang=lang||localStorage.getItem(key)}catch{}
 // A cached storefront shell can receive the new bundle during a login redirect.
 let toggle=document.querySelector('#language');
 if(!toggle){
  toggle=document.createElement('button');
  toggle.type='button';
  toggle.id='language';
  toggle.translate=false;
  (document.querySelector('.announcement')||document.body).append(toggle);
 }
 const originals=new WeakMap();
 const links=new WeakMap();
 function localLink(node){
  // Product navigation and bag updates reuse anchors with new destinations.
  const current=node.getAttribute('href');
  const previous=links.get(node);
  const original=previous?.output===current?previous.source:current;
  if(!original?.startsWith('https://'))return;
  let output=original;
  if(original==='https://peekaa.asia/app#/b/saqina-house'||original==='https://www.peekaa.asia/#/b/saqina-house'){
   if(lang==='zh')output='https://peekaa.asia/app?lang=zh#/b/saqina-house';
  }else if(original.startsWith('https://wa.me/')){
   const url=new URL(original);
   if(lang==='zh'&&url.searchParams.has('text')){
    url.searchParams.set('text',chinese(url.searchParams.get('text')));
    output=url.href;
   }
  }else return;
  links.set(node,{source:original,output});
  if(current!==output)node.setAttribute('href',output);
 }
 const attrs=['aria-label','placeholder','title','alt'];
 function update(node,attr){
  const text=attr?node.getAttribute(attr):node.data;
  if(!text)return;
  let record=originals.get(node);
  if(!record){record=new Map();originals.set(node,record)}
  const old=record.get(attr);
  const source=old?.output===text?old.source:text;
  const trimmed=source.trim();
  const target=lang==='zh'?chinese(trimmed.replace(/\s+/g,' ')):trimmed;
  const output=target===trimmed.replace(/\s+/g,' ')?source:source.replace(trimmed,()=>target);
  record.set(attr,{source,output});
  if(output===text)return;
  if(attr)node.setAttribute(attr,output);
  else{
   const parent=node.parentElement;
   if(parent?.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.value=parent.value;
   node.data=output;
  }
 }
 function visit(node){
  if(!node)return;
  if(node.nodeType===3){if(!node.parentElement?.closest('script,style,textarea,[translate=no]'))update(node);return}
  if(node.nodeType!==1||node.matches('script,style,textarea,[translate=no]'))return;
  if(node.tagName==='A')localLink(node);
  for(const attr of attrs)if(node.hasAttribute(attr))update(node,attr);
  for(const child of node.childNodes)visit(child);
 }
 const observer=new MutationObserver(records=>{
  for(const r of records){
   if(r.type==='attributes'&&r.attributeName==='href')localLink(r.target);
   else if(r.type==='attributes')update(r.target,r.attributeName);
   else if(r.type==='characterData')visit(r.target);
   else for(const child of r.addedNodes)visit(child);
  }
 });
 function apply(value){
  lang=value==='zh'?'zh':'en';
  try{localStorage.setItem(key,lang)}catch{}
  document.documentElement.lang=lang==='zh'?'zh-Hans':'en';
  toggle.textContent=lang==='zh'?'English':'简体中文';
  toggle.lang=lang==='zh'?'en':'zh-Hans';
  observer.disconnect();
  if(lang==='zh'||document.body.dataset.translated){
   visit(document.body);visit(document.querySelector('title'));
   document.body.dataset.translated=lang;
  }
  if(lang==='zh')observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributeFilter:[...attrs,'href']});
 }
 toggle.addEventListener('click',()=>{
  const url=new URL(location.href);
  if(url.searchParams.has('lang')){
   url.searchParams.delete('lang');
   history.replaceState(history.state,'',url);
  }
  apply(lang==='zh'?'en':'zh');
  document.dispatchEvent(new Event('saqina-language'));
 });
 apply(lang);
}
