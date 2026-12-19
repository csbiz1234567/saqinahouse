import test from 'node:test';
import assert from 'node:assert/strict';
import {chinese,searchTerms} from '../src/language.js';
import {menuCatalog} from '../src/menu-catalog.js';
import {productNames} from '../src/zh-products.js';

test('every Saqina product has a Chinese display name and bilingual search',()=>{
 assert.equal(menuCatalog.length,65);
 for(const product of menuCatalog){
  const label=chinese(product.name);
  assert.equal(label,productNames[product.id]);
  assert.match(label,/\p{Script=Han}/u);
  assert.ok(searchTerms(product).includes(label.toLowerCase()));
  assert.ok(searchTerms(product).includes(product.name.toLowerCase()));
 }
});
test('member and offer copy preserve values and purchase conditions',()=>{
 assert.equal(chinese('3,838 points'),'3,838 积分');
 assert.equal(chinese('S$64.00 · VIP 20% off'),'S$64.00 · VIP 八折');
 assert.equal(chinese('19.69% off'),'立减 19.69%');
 assert.match(chinese('Worth S$498. Eligible skincare only, after discounts.'),/S\$498.*指定.*折后/);
 assert.equal(chinese('Order #ABC123 · 12 Dec 2026'),'订单号 #ABC123 · 2026年12月12日');
 assert.equal(chinese('Estimated delivery by 12 Dec 2026'),'预计最迟于2026年12月12日送达');
});

test('studio pairings retain Chinese names printed on the supplied YOUXI chart',()=>{
 assert.deepEqual(['7-12','7-10','7-42','7-11','4-19','4-3'].map(id=>productNames['youxi-'+id]),[
  '虾青素焕颜套盒','玻尿酸保湿套盒','重组胶原抗皱紧致套盒','乳糖酸控油收敛套盒','小分子玻尿酸肌底液','富勒烯肌底液'
 ]);
});
