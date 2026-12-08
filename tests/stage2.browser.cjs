const {chromium}=require('playwright'),fs=require('node:fs/promises'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
(async()=>{const browser=await chromium.launch({headless:true});try{
const context=await browser.newContext({acceptDownloads:true}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const url='http://127.0.0.1:8765';await page.goto(url+'/matrix.html');
const files=[];for(let i=0;i<4;i++){const b=await page.evaluate(i=>{const c=document.createElement('canvas');c.width=80;c.height=40;const g=c.getContext('2d');g.fillStyle='rgb('+(i*40)+',40,80)';g.fillRect(0,0,80,40);return c.toDataURL('image/png').split(',')[1]},i);files.push({name:'fixture'+i+'.png',mimeType:'image/png',buffer:Buffer.from(b,'base64')})}
await page.locator('#rows').fill('Control\nModel');await page.locator('#cols').fill('DAPI\nIBA1');await page.locator('#build').click();
await page.locator('#files').setInputFiles(files);await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===4&&!document.querySelector('#fill').disabled);await page.locator('#fill').click();await page.waitForFunction(()=>document.querySelectorAll('#preview image').length===4);
await page.locator('#scaleOn').check();await page.locator('#pixel').fill('1');await page.locator('#bar').fill('10');
assert.equal(await page.locator('#preview [data-scale-um="10"]').count(),4);
const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);const svg=await fs.readFile(await dl.path(),'utf8');assert(svg.includes('data-matrix-row="Control"'));assert(svg.includes('data-matrix-col="IBA1"'));assert(svg.includes('data-sci-source="matrix-'));assert(!svg.includes('Missing'));
const [saved]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const buf=await fs.readFile(await saved.path()),doc=JSON.parse(buf);
assert.equal(doc.sources[0].sha256,createHash('sha256').update(files[0].buffer).digest('hex'));assert.deepEqual(Buffer.from(doc.sources[0].data.split(',')[1],'base64'),files[0].buffer);
await page.reload();await page.locator('#load').setInputFiles({name:'test.json',mimeType:'application/json',buffer:buf});await page.waitForFunction(()=>document.querySelectorAll('#preview image').length===4&&!document.querySelector('#open').disabled);assert.equal(await page.locator('#preview [data-scale-um="10"]').count(),4);
const sels=page.locator('#matrix select');const first=await sels.nth(0).inputValue(),second=await sels.nth(1).inputValue();await sels.nth(1).selectOption(first);await page.locator('#export').click();assert((await page.locator('#status').textContent()).includes('重复分配'));await sels.nth(1).selectOption(second);
await page.locator('#clear').click();await page.locator('#export').click();assert((await page.locator('#status').textContent()).includes('缺图'));
console.log('PASS Stage 2 matrix allocation, scale bars, SVG and project original-byte roundtrip');
await page.goto(url+'/app.html');await page.locator('#mWn[open]').waitFor({state:'visible',timeout:5000});await page.locator('#mWnOk').click();await page.locator('[data-a="assayMatrix"]').evaluate(e=>e.click());
const frame=page.frameLocator('#assayMatrixFrame');await frame.locator('#load').setInputFiles({name:'test.json',mimeType:'application/json',buffer:buf});await frame.locator('#preview image').first().waitFor({state:'attached'});await frame.locator('#export').click();await page.waitForFunction(()=>document.querySelectorAll('image[data-sci-source^="matrix-"]').length>=4&&!document.querySelector('#assayMatrixDialog').open);
const [fig]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);const figure=JSON.parse(await fs.readFile(await fig.path(),'utf8'));assert.equal(figure.sources.filter(s=>s.id.startsWith('matrix-')).length,4);assert.equal(figure.untrackedImageCount,0);assert.deepEqual(errors,[]);
console.log('PASS Stage 2 embedded matrix editable import and source linkage');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
