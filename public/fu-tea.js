// A standalone campaign page can open without loading the beauty catalogue or sign-in.
const url = new URL(location.href);
const key = 'saqina-language';
let lang = url.searchParams.get('lang');
try { lang ||= localStorage.getItem(key); } catch {}
const labels = [...document.querySelectorAll('[data-zh]')].map(node => [node, node.textContent]);
const controls = document.querySelectorAll('[data-lang]');
const enquiry = document.querySelector('.ask');
const pack = document.querySelector('fieldset');

function refreshFormat() {
  const type = pack.querySelector(':checked').value;
  const zh = lang === 'zh';
  for (const node of document.querySelectorAll('[data-bags]')) {
    node.textContent = node.getAttribute('data-' + (zh ? 'zh-' : '') + type);
  }
  const option = type === 'brick' ? ['300 g tea brick','300 克茯砖茶'] : ['35 × 5 g tea bags','35 包 × 5 克袋泡茶'];
  const message = zh
    ? `你好，请问茯茶（${option[1]}）的售价、库存和配送或自取安排是怎样的？`
    : `Hi Saqina House, could you confirm the price, availability and delivery or pickup options for Fu Tea (${option[0]})?`;
  const link = new URL(enquiry.href);
  link.searchParams.set('text', message);
  enquiry.href = link.href;
}

function setLanguage(value) {
  const zh = value === 'zh';
  lang = zh ? 'zh' : 'en';
  try { localStorage.setItem(key, lang); } catch {}
  document.documentElement.lang = zh ? 'zh-Hans' : 'en';
  document.title = zh ? '茯茶 · Saqina House' : 'Fu Tea 茯茶 · Saqina House';
  document.querySelector('h1 small').lang = zh ? 'en' : 'zh-Hans';
  document.querySelector('.bag').setAttribute('aria-label', zh ? '购物袋' : 'Shopping bag');
  document.querySelector('.hero').alt = zh ? '茯茶铁罐、茯砖茶、茶包和一杯茯茶' : 'Fu Tea tin, wrapped tea brick and tea bags beside a cup of tea';
  for (const [node, english] of labels) node.textContent = zh ? node.dataset.zh : english;
  for (const button of controls) button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
  refreshFormat();
}

for (const button of controls) button.addEventListener('click', () => {
  setLanguage(button.dataset.lang);
  const current = new URL(location.href);
  current.searchParams.set('lang', lang);
  history.replaceState(null, '', current);
});
pack.addEventListener('change', refreshFormat);
window.addEventListener('pageshow', refreshFormat);
setLanguage(lang);
