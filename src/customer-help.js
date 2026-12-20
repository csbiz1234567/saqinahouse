export function customerHelp(name='', treatment=false){
 const topic=treatment?'Other questions?':'Delivery &amp; pickup';
 const message=name?'Hi Saqina House, I have a question about '+name:'Hi Saqina House, could you share delivery and pickup details?';
 return `<aside class="customer-help"><strong>${topic}</strong>
 <a target="_blank" rel="noopener noreferrer" href="https://wa.me/6582187571?text=${encodeURIComponent(message)}"><span>WhatsApp for more details</span> <span>+65 8218 7571</span></a></aside>`;
}
