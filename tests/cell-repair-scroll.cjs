// Run against a local storefront. The checks only read catalogue data.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.SAQINA_TEST_ORIGIN || 'http://127.0.0.1:4358';

async function check(browser, width, reduce) {
  const page = await browser.newPage({
    viewport: {width, height: 900},
    reducedMotion: reduce ? 'reduce' : 'no-preference'
  });
  try {
    await page.goto(origin + '/#beauty', {waitUntil:'domcontentloaded'});
    const film = page.locator('oil-feature video');
    await film.waitFor({state:'attached'});
    assert.equal(await page.locator('#arrival-film').count(), 0);
    assert.ok(await page.locator('#bag-toggle').isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (reduce) {
      assert.equal(await film.getAttribute('src'), null);
    } else {
      await page.waitForFunction(() => document.querySelector('oil-feature video')?.readyState >= 2);
      const initial = await film.evaluate(v => v.currentTime);
      await page.mouse.wheel(0, 360);
      await page.waitForFunction(t => {
        const v = document.querySelector('oil-feature video');
        return !v.seeking && v.currentTime > t + .4;
      }, initial);
      const paused = await film.evaluate(v => v.currentTime);
      await page.waitForTimeout(250);
      assert.equal(await film.evaluate(v => v.currentTime), paused);
      await page.mouse.wheel(0, -360);
      await page.waitForFunction(t => {
        const v = document.querySelector('oil-feature video');
        return !v.seeking && Math.abs(v.currentTime - t) < .04;
      }, initial);
    }
    await page.locator('.oil-discover').click();
    await page.locator('.product-detail h1').waitFor();
    assert.equal(await page.locator('.product-detail h1').innerText(), 'Cell Repair Oil');
    console.log(width, reduce ? 'still fallback' : 'forward, pause, reverse', 'and product discovery passed');
  } finally { await page.close(); }
}
(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const width of [390, 1440]) await check(browser, width, false);
    await check(browser, 390, true);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
