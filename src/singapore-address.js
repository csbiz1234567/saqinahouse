// Keep a formatted shipping address in the existing server-saved destination field.
// Fixed lines preserve optional building/unit fields without guessing at old addresses.
export function parseSingaporeAddress(destination=''){
 const lines=String(destination).split('\n');
 if(lines.length===4&&/^Singapore(?: \d{0,6})?$/.test(lines[3]))return {street:lines[0],building:lines[1],unit:lines[2],postal:lines[3].slice(10)};
 return {street:String(destination),building:'',unit:'',postal:''};
}
export function formatSingaporeAddress({street='',building='',unit='',postal=''}){
 return [street,building,unit,'Singapore'+(postal?' '+postal:'')].join('\n');
}
