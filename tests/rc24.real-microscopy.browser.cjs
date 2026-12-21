// Real 16-bit registered fluorescence: independent reference pixel checks and source preservation.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),assert=require('node:assert/strict'),path=require('node:path'),{createHash}=require('node:crypto');
const dir=process.env.MICROSCOPY_DIR||'/tmp/rc24-microscopy',url='http://127.0.0.1:8765',hash=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 const m=JSON.parse(await fs.readFile(path.join(dir,'microscopy.json'),'utf8'));
 const originals=await Promise.all(m.names.map(async name=>({name,mimeType:'image/tiff',buffer:await fs.readFile(path.join(dir,name))})));
 const browser=await chromium.launch({headless:true}),context=await browser.newContext({acceptDownloads:true}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const report={source:m.source,credit:m.credit,source_sha256:m.source_sha256,checks:[]};
 const pass=x=>{report.checks.push(x);console.log('PASS '+x)};
 try{
  await page.goto(url+'/matrix.html');
  await page.locator('#template').selectOption('if');await page.locator('#rows').fill('Public');await page.locator('#cols').fill('DNA\nMTS\nActin\nMerge');await page.locator('#build').click();
  await page.locator('#files').setInputFiles(originals);await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===3&&!document.querySelector('#match').disabled);await page.locator('#match').click();assert.match(await page.locator('#matchPreview').textContent(),/待填入 3 格/);page.once('dialog',d=>d.accept());await page.locator('#applyMatch').click();
  await page.waitForFunction(()=>document.querySelectorAll('#preview image').length===3);
  await page.locator('#editCell').selectOption(JSON.stringify(['Public','DNA']));
  await page.locator('#fixedRoi').check();await page.locator('#fixedW').fill(String(m.roi.w));await page.locator('#fixedH').fill(String(m.roi.h));
  assert.equal(await page.locator('#roiW').inputValue(),String(m.roi.w));assert.equal(await page.locator('#roiH').inputValue(),String(m.roi.h));
  await page.locator('#fixedW').fill('999999');assert.equal(await page.locator('#roiW').inputValue(),String(m.roi.w));
  await page.locator('#fixedW').fill(String(m.roi.w));
  for(const [k,v] of Object.entries(m.roi))await page.locator('#roi'+k.toUpperCase()).fill(String(v));
  await page.locator('#applyRoi').click();await page.locator('#sameField').check();await page.locator('#copyRoiRow').click();
  const roi=Object.values(m.roi).join(',');
  assert.equal(await page.locator('#preview [data-matrix-roi="'+roi+'"]').count(),3);
  pass('Real TIFF import, live fixed ROI, invalid dimensions and synchronized crop');
  await page.locator('#blueCol').selectOption('DNA');await page.locator('#greenCol').selectOption('MTS');await page.locator('#redCol').selectOption('Actin');await page.locator('#mergeCol').selectOption('Merge');
  for(const [i,n]of ['blue','green','red'].entries())await page.locator('#'+n+'Range').fill(m.ranges[i].join(','));
  // Test-only calibration; not a measurement of this dataset.
  await page.locator('#pixel').fill('0.5');await page.locator('#bar').fill('5');await page.locator('#scaleOn').check();
  // A per-cell scale bar override should survive merge generation.
  await page.locator('#editCell').selectOption(JSON.stringify(['Public','Actin']));await page.locator('#cellBar').fill('6');await page.locator('#applyRoi').click();
  await page.locator('#registered').check();await page.locator('#mergeBatch').click();
  await page.waitForFunction(()=>!document.querySelector('#mergeBatch').disabled);
  assert.equal(await page.locator('#preview image[data-sci-recipe]').count(),4,await page.locator('#status').textContent());
  assert.equal(await page.locator('#preview [data-matrix-roi="'+roi+'"]').count(),4);
  assert.equal(await page.locator('#preview [data-scale-um="6"]').count(),2);
  const actual=await page.evaluate(async probes=>{const im=document.querySelector('[data-matrix-col="Merge"] image'),b=await createImageBitmap(await(await fetch(im.getAttribute('href'))).blob()),c=document.createElement('canvas');c.width=b.width;c.height=b.height;const g=c.getContext('2d');g.drawImage(b,0,0);b.close();return probes.map(p=>Array.from(g.getImageData(p.x,p.y,1,1).data))},m.probes);
  assert.deepEqual(actual,m.probes.map(p=>p.rgba));pass('16-bit LUT and RGB merge agree with independent reference pixels');
  const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);
  const buf=await fs.readFile(await d.path()),doc=JSON.parse(buf);
  for(const f of originals){const s=doc.sources.find(s=>s.name===f.name);assert(s);assert.equal(s.sha256,hash(f.buffer));assert.deepEqual(Buffer.from(s.data.split(',')[1],'base64'),f.buffer)}
  assert.equal(doc.sources.filter(s=>s.recipe?.kind==='merge').length,1);
  await page.reload();await page.locator('#load').setInputFiles({name:'real-16bit.json',mimeType:'application/json',buffer:buf});
  await page.waitForFunction(()=>document.querySelectorAll('#preview image[data-sci-recipe]').length===4&&!document.querySelector('#open').disabled);
  pass('Real 16-bit matrix project roundtrip and source SHA-256');
  await page.goto(url+'/app.html');await page.locator('[data-a="assayMatrix"]').first().evaluate(e=>e.click());
  const f=page.frameLocator('#assayMatrixFrame');await f.locator('#load').setInputFiles({name:'real-16bit.json',mimeType:'application/json',buffer:buf});await f.locator('#preview image[data-sci-recipe]').first().waitFor({state:'attached'});await f.locator('#export').click();await page.waitForFunction(()=>!document.querySelector('#assayMatrixDialog').open&&root.querySelectorAll('image[data-sci-recipe]').length===4);
  const [fig]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').first().evaluate(e=>e.click())]);const fd=JSON.parse(await fs.readFile(await fig.path(),'utf8'));
  assert.equal(fd.untrackedImageCount,0);for(const original of originals)assert(fd.sources.some(s=>s.sha256===hash(original.buffer)));
  pass('Main Figure preserves real source TIFFs and merge provenance');assert.deepEqual(errors,[]);
 }catch(e){report.failure=String(e.stack||e);throw e}
 finally{report.errors=errors;await fs.writeFile(path.join(dir,'report.json'),JSON.stringify(report,null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
