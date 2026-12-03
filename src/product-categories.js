export const productCategories = [
 ['all','All products'],['oils','Face oils'],['cleansers','Cleansers'],['toners','Toners & mists'],
 ['serums','Serums & essences'],['moisturisers','Moisturisers'],['masks','Face masks'],
 ['body','Body care'],['sets','Sets & kits'],['dressings','Skin dressings']
];
export function categoryOf(p){
 if(productCategories.some(([key])=>key!=='all'&&key===p.category_key))return p.category_key;
 if(p.category==='Face oils')return 'oils';
 const n=p.name.toLowerCase();
 if(/dressing/.test(n))return 'dressings';
 if(/\b(set|kit)\b/.test(n))return 'sets';
 if(/body/.test(n))return 'body';
 if(/cleanser|cleansing mousse|blackhead extract/.test(n))return 'cleansers';
 if(/mask|spray powder/.test(n))return 'masks';
 if(/toner|water$|hydrosol/.test(n))return 'toners';
 if(/serum|essence/.test(n))return 'serums';
 return 'moisturisers';
}
export function matchesCategory(p,key){return key==='all'||(key==='professional'?p.category==='Professional care':categoryOf(p)===key);}
