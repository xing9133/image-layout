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
      const tile = document.createElement('canvas');
      tile.width = 80;
      tile.height = 60;
      const g = tile.getContext('2d');
      g.fillStyle = '#77aabb';
      g.fillRect(0, 0, 80, 60);
      const src = tile.toDataURL();
      tile.width = 100;
      tile.height = 70;
      g.fillStyle = '#88bb77';
      g.fillRect(0, 0, 100, 70);
      const src3 = tile.toDataURL();
      load(`<svg xmlns="http://www.w3.org/2000/svg" width="240mm" height="100mm" viewBox="0 0 240 100"><image id="im1" href="${src}" x="10" y="10" width="80" height="60"/><image id="im2" href="${src}" x="100" y="10" width="60" height="45"/><image id="im3" href="${src3}" x="175" y="10" width="50" height="35"/></svg>`, 'fixed-roi.svg');
    });
    const center = async id => {
      const b = await page.locator(`#mStage #${id}`).boundingBox();
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const crops = () => page.evaluate(() => ['im1', 'im2', 'im3'].map(id => {
      const i = root.querySelector(`#${id}`);
      return bcPx(i, id === 'im3' ? [100, 70] : [80, 60]);
    }));
    await page.locator('[data-sr-tab=if]').click();
    await page.locator('#ifRoiW').fill('20');
    await page.locator('#ifRoiH').fill('10');
    await page.mouse.click(...await center('im1'));
    await page.keyboard.down('Control');
    await page.mouse.click(...await center('im2'));
    await page.mouse.click(...await center('im3'));
    await page.keyboard.up('Control');
    await page.locator('[data-sr-action=ifRoiBatch]').click();
    let r = await crops();
    assert(r[0] && r[1] && r[2]);
    for (const q of r.slice(0, 2)) {
      assert(Math.abs(q[2] - 20) < .01 && Math.abs(q[3] - 10) < .01);
      assert(Math.abs(q[0] - 30) < .01 && Math.abs(q[1] - 25) < .01);
    }
    assert(Math.abs(r[2][2] - 20) < .01 && Math.abs(r[2][3] - 10) < .01);
    assert(Math.abs(r[2][0] - 40) < .01 && Math.abs(r[2][1] - 30) < .01);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await crops(), [null, null, null]);
    await page.locator('#ifRoiW').fill('101');
    await page.locator('[data-sr-action=ifRoiBatch]').click();
    assert.deepEqual(await crops(), [null, null, null]);
    await page.locator('#ifRoiW').fill('20');

    await page.locator('[data-sr-action=ifRoiPick]').click();
    assert.equal(await page.evaluate(() => tool), 'fixedroi');
    const b1 = await page.locator('#mStage #im1').boundingBox();
    await page.mouse.move(b1.x + b1.width * .25, b1.y + b1.height * .3);
    await page.waitForFunction(() => !!document.querySelector('#ifRoiOverlay polygon'));
    await page.mouse.click(b1.x + b1.width * .25, b1.y + b1.height * .3);
    const b3 = await page.locator('#mStage #im3').boundingBox();
    await page.mouse.click(b3.x + b3.width * .7, b3.y + b3.height * .6);
    await page.waitForFunction(() => !!root.querySelector('#im3').getAttribute('clip-path'));
    r = await crops();
    assert(r[0] && !r[1] && r[2]);
    for (const q of [r[0], r[2]]) assert(Math.abs(q[2] - 20) < .01 && Math.abs(q[3] - 10) < .01);
    assert(Math.abs(r[0][0] - r[2][0]) > 10);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => tool), 'sel');
    assert.deepEqual(errors, []);
    console.log('fixed pixel ROI batch and per-image placement passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
