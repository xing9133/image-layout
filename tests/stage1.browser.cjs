const {chromium}=require('playwright');
const fs=require('node:fs/promises'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const context=await browser.newContext({acceptDownloads:true});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/wb.html');
 const raw=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=80;c.height=20;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,80,20);g.fillStyle='black';g.fillRect(10,8,10,4);return c.toDataURL('image/png').split(',')[1]}),'base64');
 await page.locator('#files').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:raw});
 await page.waitForSelector('#preview svg');
 await page.locator('#cw').fill('40');await page.locator('#cw').dispatchEvent('change');await page.locator('#ch').fill('10');await page.locator('#ch').dispatchEvent('change');await page.locator('#lockCurrent').click();
 await page.locator('#files').setInputFiles({name:'fixture2.png',mimeType:'image/png',buffer:raw});await page.waitForFunction(()=>document.querySelectorAll('#fileList .file').length===2);
 await page.locator('#cx').fill('999');await page.locator('#cx').dispatchEvent('change');assert.equal(await page.locator('#cx').inputValue(),'40');assert.equal(await page.locator('#cw').inputValue(),'40');assert.equal(await page.locator('#ch').inputValue(),'10');
 await page.locator('#canvas').focus();await page.keyboard.press('ArrowLeft');assert.equal(await page.locator('#cx').inputValue(),'39');
 await page.locator('#fileList .file').first().click();await page.locator('#protein').fill('Test protein');
 await page.locator('#conditions').fill('Treatment | + - + -');await page.locator('#spliceMarks').fill('50');await page.locator('#spliceNote').fill('Fixture boundary; annotation only');
 await page.waitForFunction(()=>document.querySelector('#preview svg')?.textContent.includes('Test protein'));
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#saveProject').click()]);
 const saved=await fs.readFile(await download.path());const project=JSON.parse(saved);
 assert.equal(project.format,'svguest-wb-project');
 assert.deepEqual(Buffer.from(project.panels[0].data.split(',')[1],'base64'),raw);assert.equal(project.panels[0].sha256,createHash('sha256').update(raw).digest('hex'));assert.equal(project.fixed.enabled,true);assert.equal(project.fixed.w,40);assert.equal(project.fixed.h,10);assert(project.panels.every(p=>p.crop.w===40&&p.crop.h===10));assert.equal(project.panels[1].crop.x,39);
 await page.reload();
 await page.locator('#loadProject').setInputFiles({name:'fixture.wb.json',mimeType:'application/json',buffer:saved});
 await page.waitForFunction(()=>document.querySelector('#protein').value==='Test protein'&&document.querySelector('#preview svg'));
 assert.equal(await page.locator('#conditions').inputValue(),'Treatment | + - + -');assert.equal(await page.locator('#cropMode').inputValue(),'fixed');assert(await page.locator('#cw').isDisabled());
 const [svgDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);
 const svg=await fs.readFile(await svgDownload.path(),'utf8');
 assert(svg.includes('data-wb-splice="0.5"'));assert(svg.includes('Fixture boundary'));assert(svg.includes('clipPath'));assert(svg.includes('Test protein'));assert(!svg.includes('preserveAspectRatio="none"'));
 assert.deepEqual(errors,[]);
 await page.locator('#duplicateCrop').click();assert.equal(await page.locator('#fileList .file').count(),3);await page.locator('#axisLock').selectOption('x');const x0=await page.locator('#cx').inputValue();await page.locator('#canvas').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#cx').inputValue(),x0);await page.locator('#syncAxis').selectOption('y');await page.locator('#syncPosition').click();console.log('PASS WB browser import, original-byte roundtrip, editable SVG export, duplicate crop and axis lock');
 await page.goto('http://127.0.0.1:8765/app.html');
 // First-run What's New modal opens after a short delay; dismiss it through its real UI.
 await page.locator('#mWn[open]').waitFor({state:'visible',timeout:5000});await page.locator('#mWnOk').click();await page.locator('#mWn[open]').waitFor({state:'hidden'});
 await page.waitForSelector('[data-a="sciSaveProject"]',{state:'attached'});
 await page.locator('#mFile').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:raw});
 await page.waitForSelector('image[data-sci-source]',{state:'attached'});
 const [figureDownload]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);
 const figure=JSON.parse(await fs.readFile(await figureDownload.path(),'utf8'));
 assert.equal(figure.format,'svguest-figure-project');
 assert.deepEqual(Buffer.from(figure.sources[0].data.split(',')[1],'base64'),raw);assert.equal(figure.sources[0].sha256,createHash('sha256').update(raw).digest('hex'));
 const [tiff]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="t300"]').evaluate(e=>e.click())]);
 const tif=await fs.readFile(await tiff.path());assert.equal(tif.readUInt16LE(0),0x4949);assert.equal(tif.readUInt16LE(2),42);const [compressed]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="tz300"]').evaluate(e=>e.click())]);const packed=await fs.readFile(await compressed.path());function compression(buf){const off=buf.readUInt32LE(4);for(let i=0;i<buf.readUInt16LE(off);i++){const p=off+2+i*12;if(buf.readUInt16LE(p)===259)return buf.readUInt16LE(p+8)}}assert.equal(compression(packed),32773);assert.equal(compression(tif),1);
 assert.deepEqual(errors,[]);
 console.log('PASS main editor import, source project export and TIFF browser download');
 await page.locator('[data-a="wbStudio"]').evaluate(e=>e.click());const frame=page.frameLocator('#wbFrame');await frame.locator('#files').setInputFiles({name:'embedded-wb.png',mimeType:'image/png',buffer:raw});await frame.locator('#preview svg').waitFor();await frame.locator('#export').click();await page.waitForSelector('image[data-sci-source^="wb-"]',{state:'attached'});const [linked]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);const linkedProject=JSON.parse(await fs.readFile(await linked.path(),'utf8'));assert(linkedProject.sources.some(s=>s.id.startsWith('wb-')&&s.sha256===createHash('sha256').update(raw).digest('hex')));console.log('PASS embedded WB original linkage');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
