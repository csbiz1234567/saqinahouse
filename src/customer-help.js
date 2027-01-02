export function customerHelp(name='', treatment=false){
 const topic=treatment?'Other questions?':'Delivery &amp; pickup';
 const message=name?'Hi Saqina House, I have a question about '+name:'Hi Saqina House, could you share delivery and pickup details?';
 return `<aside class="customer-help"><strong>${topic}</strong>
 <a target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=${encodeURIComponent(message)}"><span>WhatsApp for more details</span> <span>+65 8218 7571</span></a></aside>`;
}

export const enquiryIntro='Hi Saqina House, could you confirm availability, prices and delivery or pickup for these items?';
export function bagHelp(lines,bag,saved=false,linksOnly=false){
 // Keep long lists in separate drafts. Never include member or payment details.
 const chunks=[];
 for(const p of lines){
  const line=bag[p.id]+' × '+p.name.replace(/[\r\n]+/g,' ');
  if(!chunks.length||encodeURIComponent(chunks.at(-1)+'\n'+line).length>1150)chunks.push(enquiryIntro);
  chunks[chunks.length-1]+='\n'+line;
 }
 const intro=linksOnly?'':`<strong>Delivery &amp; pickup</strong>
 <span>${saved?'Ask us about the items saved for later.':'Online checkout is unavailable for this bag. Ask us to confirm availability and prices.'}</span>`;
 return `<aside class="customer-help">${intro}
 ${chunks.map((text,i)=>`<a href="https://wa.me/6582187571?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer"><span>Send my list on WhatsApp</span> ${chunks.length>1?'('+ (i+1)+'/'+chunks.length+')':''}</a>`).join('')}</aside>`;
}
