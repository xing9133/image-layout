const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.SVGUEST_BROWSER || undefined});
  try {
    const page = await browser.newPage({viewport: {width: 1400, height: 1000}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(__dirname, '../app.html')).href);
    await page.evaluate(() => load('<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="150mm" viewBox="0 0 200 150"><rect id="panel" x="20" y="20" width="40" height="30" fill="#ccc"/><g id="group"><rect id="inner" x="90" y="20" width="20" height="20" fill="#abc"/></g><text id="a" x="25" y="18">A</text><text id="b" x="65" y="18">B</text><text id="caption" x="20" y="65">Control</text></svg>', 'selection.svg'));
    const center = async id => {
      const box = await page.locator(`#mStage #${id}`).boundingBox();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };

    await page.mouse.click(...await center('panel'));
    await page.keyboard.down('Control');
    await page.mouse.click(...await center('a'));
    await page.keyboard.up('Control');
    assert.deepEqual(await page.evaluate(() => sel.map(e => e.id)), ['panel', 'a']);
    await page.keyboard.down('Control');
    await page.mouse.click(...await center('panel'));
    await page.keyboard.up('Control');
    assert.deepEqual(await page.evaluate(() => sel.map(e => e.id)), ['a']);
    await page.keyboard.down('Control');
    await page.keyboard.down('Alt');
    await page.mouse.click(...await center('inner'));
    await page.keyboard.up('Alt');
    await page.keyboard.up('Control');
    assert.deepEqual(await page.evaluate(() => sel.map(e => e.id)), ['group']);
    const [gx, gy] = await center('inner');
    await page.keyboard.down('Control');
    await page.keyboard.down('Alt');
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    await page.mouse.move(gx + 30, gy + 10, {steps: 5});
    await page.mouse.up();
    await page.keyboard.up('Alt');
    await page.keyboard.up('Control');
    assert.equal(await page.evaluate(() => root.querySelectorAll('#group').length), 1);
    assert(await page.evaluate(() => root.querySelector('#group').hasAttribute('transform')));

    await page.locator('.dd').filter({has: page.locator('[data-a=allText]')}).locator('.ddb').first().click();
    await page.locator('.dd .menu [data-a=selectPanelLetters]').first().click();
    assert.deepEqual(await page.evaluate(() => sel.map(e => e.id)), ['a', 'b']);
    await page.locator('#mSide [data-f=ff]').fill('Arial');
    await page.locator('#mSide [data-f=ff]').press('Enter');
    await page.locator('#mSide [data-f=fs]').fill('12');
    await page.locator('#mSide [data-f=fs]').press('Enter');
    await page.locator('#mSide [data-f=tc]').evaluate(input => {
      input.value = '#cc2233';
      input.dispatchEvent(new Event('change', {bubbles: true}));
    });
    const styles = await page.evaluate(() => ['a', 'b', 'caption'].map(id => {
      const t = root.querySelector(`#${id}`);
      return {font: getComputedStyle(t).fontFamily, size: tsize(t), colour: getComputedStyle(t).fill};
    }));
    assert(styles[0].font.includes('Arial') && styles[1].font.includes('Arial'));
    assert(Math.abs(styles[0].size - 12) < 0.05 && Math.abs(styles[1].size - 12) < 0.05);
    assert(Math.abs(styles[2].size - 12) > 1);
    assert.equal(styles[0].colour, 'rgb(204, 34, 51)');
    assert.equal(styles[1].colour, 'rgb(204, 34, 51)');
    assert.notEqual(styles[2].colour, 'rgb(204, 34, 51)');

    await page.locator('#mPageMargin').fill('2');
    await page.locator('[data-a=fitPage]').click();
    const cropped = await page.evaluate(() => ({x: vb.x, y: vb.y, w: vb.w, h: vb.h, U}));
    assert(cropped.w * cropped.U < 120 && cropped.h * cropped.U < 80);
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(() => Math.round(vb.w * U)), 200);
    await page.locator('#mSide [data-f=pw]').fill('240');
    await page.locator('#mSide [data-f=pw]').press('Enter');
    assert.equal(await page.evaluate(() => Math.round(vb.w * U)), 240);
    assert.deepEqual(errors, []);
    console.log('page crop, resize, multi-select and label styles passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
