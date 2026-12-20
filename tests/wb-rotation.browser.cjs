const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto(pathToFileURL(path.resolve('wb.html')).href);
  const data=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=120;c.height=60;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,120,60);g.fillStyle='red';g.fillRect(10,10,20,10);g.fillStyle='black';g.fillRect(45,25,50,5);return c.toDataURL().split(',')[1]});
  const original=Buffer.from(data,'base64');
  await page.locator('#files').setInputFiles({name:'membrane.png',mimeType:'image/png',buffer:original});
  await page.waitForFunction(()=>panels.length===1);
  async function angle(value){await page.locator('#rotationAngle').fill(String(value));await page.locator('#rotationAngle').press('Tab');await page.waitForFunction(a=>!projectBusy&&current().rotation===a,value)}
  await angle(90);
  const pixels=await page.evaluate(async()=>{const p=current(),im=await createImageBitmap(p.blob),c=document.createElement('canvas');c.width=p.w;c.height=p.h;const g=c.getContext('2d');g.drawImage(im,0,0);im.close();return {w:p.w,h:p.h,red:[...g.getImageData(44,20,1,1).data],white:[...g.getImageData(10,10,1,1).data]}});
  assert.deepEqual(pixels,{w:60,h:120,red:[255,0,0,255],white:[255,255,255,255]});
  await angle(7.3); const first=await page.evaluate(()=>readData(current().blob));
  await angle(-11.2);await angle(7.3);assert.equal(await page.evaluate(()=>readData(current().blob)),first,'always rotate from source');
  await page.evaluate(()=>{current().crop={x:10,y:12,w:70,h:25};syncCrop();render()});
  const svg=await page.evaluate(()=>svgText(true));assert(svg.includes('data-wb-rotation="7.3"'));assert(svg.includes('whole-membrane-rotation'));assert(!svg.includes('rotationGrid'));
  const downloadPromise=page.waitForEvent('download');await page.locator('#saveProject').click();const download=await downloadPromise;
  const project=JSON.parse(await fs.readFile(await download.path(),'utf8'));assert.equal(project.version,2);assert.equal(project.panels[0].rotation,7.3);assert.deepEqual(Buffer.from(project.panels[0].data.split(',')[1],'base64'),original);
  async function load(doc){await page.locator('#loadProject').setInputFiles({name:'test.wb.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});await page.waitForFunction(()=>!projectBusy)}
  await angle(0);assert.equal(await page.evaluate(()=>readData(current().blob)),'data:image/png;base64,'+data);
  await load(project);assert.equal(await page.evaluate(()=>current().rotation),7.3);assert.deepEqual(await page.evaluate(()=>current().crop),{x:10,y:12,w:70,h:25});assert.equal(await page.evaluate(()=>readData(current().blob)),first);
  const invalid=structuredClone(project);invalid.panels[0].rotation=200;await load(invalid);assert.equal(await page.evaluate(()=>current().rotation),7.3,'invalid load leaves current project intact');
  await page.locator('#duplicateCrop').click();assert.equal(await page.evaluate(()=>panels[1].rotation),7.3);await angle(-5);assert.equal(await page.evaluate(()=>panels[0].rotation),7.3);
  await page.evaluate(()=>applyFixed(30,15));await angle(12);assert.deepEqual(await page.evaluate(()=>[current().crop.w,current().crop.h]),[30,15]);
  await page.locator('#rotationGuides').uncheck();assert(await page.locator('#rotationGrid').isHidden());
  const legacy=structuredClone(project);legacy.version=1;legacy.fixed={enabled:false};legacy.panels[0].w=120;legacy.panels[0].h=60;delete legacy.panels[0].rotation;await load(legacy);assert.equal(await page.evaluate(()=>current().rotation),0);
  await page.goto(pathToFileURL(path.resolve('app.html')).href);
  await page.locator('#sciQuick [data-quick="wbStudio"]').click();
  const frame=page.frameLocator('#wbFrame');await frame.locator('#loadProject').setInputFiles({name:'rotation.wb.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await frame.locator('#export').click();await page.waitForFunction(()=>document.querySelector('#wbWorkspace').hidden);
  assert.equal(await page.locator('image[data-wb-rotation="7.3"]').count(),1);
  const savedPromise=page.waitForEvent('download');await page.locator('#sciQuick [data-quick="sciSaveProject"]').click();
  const saved=JSON.parse(await fs.readFile(await (await savedPromise).path(),'utf8'));
  assert(saved.svg.includes('data-wb-rotation="7.3"'));assert(saved.sources.some(s=>Buffer.from(s.data.split(',')[1],'base64').equals(original)));
  assert.deepEqual(errors,[]);
  console.log('PASS WB rotation: pixel direction, no cumulative resampling, crop, fixed mode, duplicate isolation, v1/v2 roundtrip, invalid data rollback, original bytes, main-canvas transfer and Figure save');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
