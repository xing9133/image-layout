const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.SVGUEST_BROWSER || undefined});
  try {
    const page = await browser.newPage({viewport: {width: 1400, height: 950}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(__dirname, '../app.html')).href);
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 80;
      canvas.height = 60;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#5588aa';
      ctx.fillRect(0, 0, 80, 60);
      load(`<svg xmlns="http://www.w3.org/2000/svg" width="120mm" height="90mm" viewBox="0 0 120 90"><image id="source" href="${canvas.toDataURL()}" x="10" y="10" width="80" height="60"/></svg>`, 'zoom.svg');
    });
    const image = page.locator('#mStage #source');
    const box = await image.boundingBox();
    await page.locator('[data-sr-tab=if]').click();
    const button = page.locator('[data-sr-panel=if] [data-sr-action=fgZoomDraw]');
    assert.equal(await button.isDisabled(), false);
    await button.click();
    assert.equal(await page.evaluate(() => tool), 'zoomdraw');
    await page.mouse.move(box.x + box.width * .2, box.y + box.height * .2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .45, box.y + box.height * .55, {steps: 7});
    assert(await page.locator('#mHud polygon[style*="f58a22"]').count());
    await page.mouse.up();
    assert.equal(await page.evaluate(() => tool), 'sel');
    const result = await page.evaluate(() => {
      const roi = root.querySelector('[data-figkit="roi"]');
      const inset = root.querySelector('[data-figkit="inset"]');
      return {roi: !!roi, inset: !!inset, square: roi && Math.abs(roi.width.baseVal.value - roi.height.baseVal.value) < .001, zoom: inset && sc(ctm(inset)) / sc(ctm(root.querySelector('#source'))), count: root.querySelectorAll('[data-figkit="inset"]').length};
    });
    assert(result.roi && result.inset && result.square && result.count === 1);
    assert(Math.abs(result.zoom - 2) < .01);
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(() => root.querySelectorAll('[data-figkit="inset"]').length), 0);
    await button.click();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => tool), 'sel');
    assert.deepEqual(errors, []);
    console.log('drag-to-zoom inset passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
