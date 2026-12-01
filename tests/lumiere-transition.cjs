// Run with Playwright against a running catalogue preview.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.SAQINA_TEST_ORIGIN || 'http://127.0.0.1:4343';

async function checkTransition(browser, width, height) {
  const page = await browser.newPage({viewport: {width, height}});
  try {
    await page.goto(origin + '/#beauty', {waitUntil:'domcontentloaded'});
    const skipIntro = page.getByRole('button', {name:'Skip intro'});
    if (await skipIntro.isVisible()) await skipIntro.click();
    const hero = page.locator('.lumiere-stage');
    const ribbon = hero.locator('.ribbon-frame');
    await page.waitForFunction(() => document.querySelector('.ribbon-frame')?.style.opacity === '1');
    const pixels = () => ribbon.evaluate(canvas => canvas.toDataURL('image/jpeg', .25));
    const firstFrame = await pixels();
    await page.mouse.wheel(0, 240);
    await page.waitForFunction(y => scrollY >= y, 235);
    await page.waitForTimeout(1400);
    assert.notEqual(await pixels(), firstFrame, 'Scroll must advance the supplied ribbon footage');
    await page.mouse.wheel(0, -240);
    await page.waitForFunction(() => scrollY === 0);
    await page.waitForFunction(first => document.querySelector('.ribbon-frame').toDataURL('image/jpeg', .25) === first, firstFrame);
    await page.getByRole('button', {name:'View 3D bottle'}).click();
    await page.evaluate(() => scrollTo(0,0));
    const canvas = hero.locator('lumiere-model canvas');
    await canvas.waitFor();
    assert.equal(await hero.locator('video').count(), 0);
    assert.ok(await canvas.evaluate(el => !!el.getContext('webgl2')));
    await page.waitForFunction(() => performance.getEntriesByName(location.origin + '/lumiere-lettering.png').length > 0);
    const clip = await canvas.boundingBox();
    const shot = async () => {
      await page.waitForTimeout(850);
      return page.screenshot({clip, fullPage:true});
    };
    const assembled = await shot();
    await page.mouse.wheel(0, 200);
    await page.waitForFunction(() => scrollY >= 195);
    const lifted = await shot();
    assert.ok(!assembled.equals(lifted), 'Scrolling must change the rendered model');
    await page.mouse.wheel(0, -200);
    await page.waitForFunction(() => scrollY === 0);
    assert.ok(assembled.equals(await shot()), 'Reverse scrolling must restore the initial pose');
    await hero.evaluate(el => scrollTo(0, scrollY + el.getBoundingClientRect().top));
    await page.mouse.move(width / 2, height / 2);

    const measure = () => page.evaluate(() => ({
      scroll: scrollY,
      hero: document.querySelector('.lumiere-stage').getBoundingClientRect().top,
      catalogue: document.querySelector('#collection').getBoundingClientRect().top,

    }));
    const first = await measure();
    let previous = first;
    for (let step = 0; step < 12; step++) {
      await page.mouse.wheel(0, 80);
      await page.waitForFunction(y => scrollY >= y + 79, previous.scroll);
      const current = await measure();
      const delta = current.scroll - previous.scroll;
      for (const section of ['hero', 'catalogue']) {
        assert.ok(Math.abs(current[section] - previous[section] + delta) < 2,
          section + ' stalled during wheel step ' + step);
      }
      previous = current;
    }
    assert.ok(previous.catalogue < height, 'Catalogue must enter view');
    console.log(width + 'px: 12 continuous scroll steps after the dropper lift');
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({channel: 'chrome', args:['--enable-unsafe-swiftshader']});
  try {
    for (const [width, height] of [[593,640],[390,844],[1440,900]]) await checkTransition(browser,width,height);
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1});
