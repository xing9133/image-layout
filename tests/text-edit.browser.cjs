const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport: {width: 1400, height: 1000}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(__dirname, '../app.html')).href);
    await page.evaluate(() => load(
      '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><text id="label" x="150" y="180" font-size="42">Sample label</text></svg>',
      'text.svg'
    ));
    const text = page.locator('#mStage #label');
    const editor = page.locator('#mView .ed');
    const center = async locator => {
      const box = await locator.boundingBox();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    const drag = async ([x, y], dx, dy) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, {steps: 8});
      await page.mouse.up();
    };
    const transform = () => text.getAttribute('transform');

    await page.keyboard.press('t');
    const initial = await transform();
    await drag(await center(text), 95, 55);
    const moved = await transform();
    assert.notEqual(moved, initial);
    assert.equal(await editor.count(), 0);

    await drag(await center(page.locator('#mHud [data-h=rot]')), 65, 18);
    const rotated = await transform();
    assert.notEqual(rotated, moved);
    assert(await text.evaluate(node => Math.abs(node.transform.baseVal.getItem(0).matrix.b) > 0.1));
    await page.keyboard.press('Control+z');
    assert.equal(await transform(), moved);
    await page.keyboard.press('Control+z');
    assert.equal(await transform(), initial);

    await page.keyboard.press('t');
    await page.mouse.click(...await center(text));
    await editor.fill('Canvas edit');
    await editor.press('Control+z');
    assert.equal(await text.textContent(), 'Sample label');
    assert.equal(await editor.count(), 0);
    await page.keyboard.press('Control+Shift+z');
    assert.equal(await text.textContent(), 'Canvas edit');

    const sideEditor = page.locator('#mTx');
    await sideEditor.fill('Sidebar edit');
    await sideEditor.press('Control+z');
    assert.equal(await text.textContent(), 'Canvas edit');
    assert.equal(await sideEditor.textContent(), 'Canvas edit');
    await page.keyboard.press('Control+y');
    assert.equal(await text.textContent(), 'Sidebar edit');

    await page.keyboard.press('t');
    const view = await page.locator('#mView').boundingBox();
    await page.mouse.click(view.x + view.width * 0.65, view.y + view.height * 0.65);
    await editor.fill('New label');
    await editor.press('Escape');
    const newLabel = page.locator('#mStage text').filter({hasText: /^New label$/});
    const beforeNudge = await newLabel.getAttribute('transform');
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await newLabel.getAttribute('transform'), beforeNudge);
    await page.keyboard.press('Control+z');
    assert.equal(await newLabel.getAttribute('transform'), beforeNudge);
    assert.deepEqual(errors, []);
    console.log('PASS text drag, rotation, and undo/redo from both editors');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
