const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport: {width: 1180, height: 780}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(__dirname, '../app.html')).href);
    await page.evaluate(() => {
      const tile = document.createElement('canvas');
      const context = tile.getContext('2d');
      const images = ['#6689b1', '#487e82', '#b48a78', '#8a85b1'].map((color, i) => {
        context.fillStyle = color;
        context.fillRect(0, 0, tile.width, tile.height);
        return `<image href="${tile.toDataURL()}" x="${30 + i * 40}" y="${30 + i * 20}" width="${50 + i * 10}" height="${60 + i * 6}"/>`;
      });
      load(`<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="150mm" viewBox="0 0 210 150">${images.join('')}</svg>`, 'grid.svg');
    });
    await page.keyboard.press('Control+a');
    await page.locator('#mQb [data-q=grid]').click();
    const grid = page.locator('#mFg [data-p=grid]');
    const preview = page.locator('#mFgGridPreview i');
    const matrices = () => page.evaluate(() => [...root.querySelectorAll('image')].map(e => e.getAttribute('transform')));
    const original = await matrices();

    await grid.locator('[data-grid-preset=column]').click();
    await page.waitForFunction(() => document.querySelector('[data-grid-preset=column]').getAttribute('aria-pressed') === 'true');
    assert.equal(await preview.count(), 4);
    assert.equal(new Set(await preview.evaluateAll(boxes => boxes.map(box => box.style.left))).size, 1);
    await grid.locator('[data-grid-preset=balanced]').click();
    await grid.locator('[data-g=gx]').fill('3');
    await grid.locator('[data-g=gy]').fill('5');
    await grid.locator('[data-g=gs]').selectOption('h');
    await page.waitForFunction(() => document.querySelector('[data-grid-preset=balanced]').getAttribute('aria-pressed') === 'true');
    assert.deepEqual(await matrices(), original);

    const apply = grid.locator('[data-a=fgGridGo]');
    await grid.locator('[data-g=gx]').fill('-1');
    await page.waitForFunction(() => document.querySelector('[data-a=fgGridGo]').disabled);
    await grid.locator('[data-g=gx]').fill('3');
    await apply.click();
    const boxes = await page.evaluate(() => [...root.querySelectorAll('image')].map(bbox));
    const close = (a, b) => assert(Math.abs(a - b) < 0.001, `Expected ${a} to be close to ${b}`);
    boxes.forEach(box => close(box.h, boxes[0].h));
    close(boxes[0].y, boxes[1].y);
    close(boxes[2].y, boxes[3].y);
    close(boxes[2].y - boxes[0].y - boxes[0].h, 5);
    close(boxes[1].x - Math.max(boxes[0].x + boxes[0].w, boxes[2].x + boxes[2].w), 3);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await matrices(), original);
    assert.deepEqual(errors, []);
    console.log('PASS selection shortcut, layout presets, live preview, proportional sizing, gaps and single-step undo');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
