// Public research-image regression: actual browser UI, not synthetic bands.
const {chromium}=require('playwright');
const fs=require('node:fs/promises'),assert=require('node:assert/strict'),path=require('node:path'),{createHash}=require('node:crypto');
const dir=process.env.REAL_FIXTURES||'/tmp/figure-real-fixtures';
const out=process.env.REAL_REPORT||'/tmp/figure-real-report';
const sha=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const wbBytes=await fs.readFile(path.join(dir,'Western_Blot.png')),ifBytes=await fs.readFile(path.join(dir,'hela-cells-zoom.jpg'));
 const wbFile={name:'Western_Blot.png',mimeType:'image/png',buffer:wbBytes},ifFile={name:'hela-cells-zoom.jpg',mimeType:'image/jpeg',buffer:ifBytes};
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1600,height:1000}});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const report={sources:[{name:wbFile.name,url:'https://commons.wikimedia.org/wiki/File:Western_Blot.png',author:'Magnus Manske',license:'CC BY-SA 3.0',sha256:sha(wbBytes)},{name:ifFile.name,url:'https://wsr.imagej.net/ij/images/hela-cells-zoom.jpg',note:'ImageJ public sample with existing inset annotation, not raw channel data',sha256:sha(ifBytes)}],checks:[]};
 const pass=name=>{report.checks.push(name);console.log('PASS '+name)};
 const download=async(locator)=>{const [d]=await Promise.all([page.waitForEvent('download'),locator.click()]);return fs.readFile(await d.path())};
 try{
  await page.goto('http://127.0.0.1:8765/app.html');
  await page.locator('[data-a="wbStudio"]').first().evaluate(e=>e.click());
  const wb=page.frameLocator('#wbFrame');
  await wb.locator('#files').setInputFiles(wbFile);
  await wb.locator('#preview image').waitFor({state:'attached'});
  await wb.locator('#fixedW').fill('540');await wb.locator('#fixedH').fill('100');
  await wb.locator('#cropMode').selectOption('fixed');
  await wb.locator('#cx').fill('345');await wb.locator('#cx').dispatchEvent('change');
  await wb.locator('#cy').fill('330');await wb.locator('#cy').dispatchEvent('change');
  const before=await wb.locator('#crop').boundingBox();
  await wb.locator('#fixedH').fill('80');
  const live=await wb.locator('#crop').boundingBox();
  assert(Math.abs(live.height/before.height-.8)<.06,JSON.stringify({before,live}));
  await wb.locator('#fixedH').press('Enter');assert.equal(await wb.locator('#ch').inputValue(),'80');
  await wb.locator('#fixedW').fill('99999');await wb.locator('#fixedW').press('Enter');
  assert.equal(await wb.locator('#fixedW').inputValue(),'540');assert.equal(await wb.locator('#cw').inputValue(),'540');
  await wb.locator('#lanes').fill('6');await wb.locator('#protein').fill('Public WB ROI - test only');
  await wb.locator('#duplicateCrop').click();
  await wb.locator('#protein').fill('Second crop - geometry test only');
  await wb.locator('#cy').fill('580');await wb.locator('#cy').dispatchEvent('change');
  await wb.locator('#preview image').nth(1).waitFor({state:'attached'});
  const wbSaved=await download(wb.locator('#saveProject'));const wd=JSON.parse(wbSaved);
  assert.equal(wd.panels.length,2);assert(wd.panels.every(p=>p.crop.w===540&&p.crop.h===80));
  for(const p of wd.panels){assert.equal(p.sha256,sha(wbBytes));assert.deepEqual(Buffer.from(p.data.split(',')[1],'base64'),wbBytes)}
  pass('Real WB fixed ROI preview, invalid input refusal, duplicate ROI and original bytes');
  await page.screenshot({path:path.join(out,'wb-workspace.png')});
  await wb.locator('#export').click();await page.waitForFunction(()=>document.querySelector('#wbWorkspace').hidden&&root.querySelectorAll('image[data-sci-source^="wb-"]').length===2);
  const wbGeom=await page.evaluate(()=>[...root.querySelectorAll('image[data-sci-source^="wb-"]')].map(e=>{const b=bbox(e),r=e.getBBox();return {ratio:b.w/b.h,clipped:b.h<r.height,clip:!!e.getAttribute('clip-path')}}));
  for(const g of wbGeom){assert(Math.abs(g.ratio-540/80)<.01,JSON.stringify(g));assert(g.clipped&&g.clip)}
  assert.equal(await page.evaluate(()=>sel.length),0);
  const pt=await page.evaluate(()=>{const e=root.querySelector('image[data-sci-source^="wb-"]'),c=clipOf(e).firstElementChild.getBBox(),p=new DOMPoint(c.x+c.width/2,c.y+c.height/2).matrixTransform(e.getScreenCTM());return{x:p.x,y:p.y}});
  await page.mouse.click(pt.x,pt.y);assert.equal(await page.evaluate(()=>sel.length),1);
  assert(Math.abs(await page.evaluate(()=>sb.w/sb.h)-540/80)<.03);
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>sel.length),0);
  pass('WB main canvas clip bounds and actual click/Escape');
  await page.locator('[data-a="assayMatrix"]').first().evaluate(e=>e.click());
  const matrix=page.frameLocator('#assayMatrixFrame');
  await matrix.locator('#rows').fill('Public sample');await matrix.locator('#cols').fill('RGB image');await matrix.locator('#build').click();
  await matrix.locator('#files').setInputFiles(ifFile);
  await matrix.locator('#assets>div').first().waitFor({state:'attached'});
  await matrix.locator('#fill').click();
  await matrix.locator('#editCell').selectOption(JSON.stringify(['Public sample','RGB image']));
  for(const [k,v] of Object.entries({roiX:'20',roiY:'20',roiW:'120',roiH:'120'}))await matrix.locator('#'+k).fill(v);
  await matrix.locator('#applyRoi').click();
  await matrix.locator('#preview [data-matrix-roi="20,20,120,120"]').waitFor({state:'attached'});
  const md=JSON.parse(await download(matrix.locator('#save')));assert.equal(md.sources[0].sha256,sha(ifBytes));assert.deepEqual(Buffer.from(md.sources[0].data.split(',')[1],'base64'),ifBytes);
  await page.screenshot({path:path.join(out,'fluorescence-workspace.png')});
  await matrix.locator('#export').click();await page.waitForFunction(()=>!document.querySelector('#assayMatrixDialog').open&&root.querySelector('image[data-sci-source^="matrix-"]'));
  const mg=await page.evaluate(()=>{const e=root.querySelector('image[data-sci-source^="matrix-"]'),b=bbox(e);return{w:b.w,h:b.h,selection:sel.length,wb:root.querySelectorAll('image[data-sci-source^="wb-"]').length}});
  assert(Math.abs(mg.w/mg.h-1)<.01,JSON.stringify(mg));assert.equal(mg.selection,0);assert.equal(mg.wb,2);
  pass('Public fluorescence ROI, original-byte project and non-destructive append');
  const fig=JSON.parse(await (async()=>{const [d]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').first().evaluate(e=>e.click())]);return fs.readFile(await d.path())})());
  assert.equal(fig.untrackedImageCount,0);assert(fig.sources.some(s=>s.sha256===sha(wbBytes)));assert(fig.sources.some(s=>s.sha256===sha(ifBytes)));
  await page.screenshot({path:path.join(out,'main-figure.png')});
  pass('Mixed Figure original-source provenance');
  assert.deepEqual(errors,[]);pass('No uncaught browser errors');
 }catch(e){report.failure=String(e.stack||e);await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw e}
 finally{report.browserErrors=errors;await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));await fs.writeFile(path.join(out,'ATTRIBUTION.txt'),'WB source: Magnus Manske, Western Blot.png, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Western_Blot.png\\nhttps://creativecommons.org/licenses/by-sa/3.0/\\nCropped and annotated solely for software testing. WB-derived images under CC BY-SA 3.0.\\nFluorescence: ImageJ sample hela-cells-zoom.jpg (pre-existing inset); no scientific group comparisons or channel claims.\\n');await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
