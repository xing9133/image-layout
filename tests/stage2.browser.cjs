const {chromium}=require('playwright'),fs=require('node:fs/promises'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
(async()=>{const browser=await chromium.launch({headless:true});try{
const context=await browser.newContext({acceptDownloads:true}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const url='http://127.0.0.1:8765';await page.goto(url+'/matrix.html');
const files=[];for(let i=0;i<4;i++){const b=await page.evaluate(i=>{const c=document.createElement('canvas');c.width=80;c.height=40;const g=c.getContext('2d');g.fillStyle='rgb('+(i*40)+',40,80)';g.fillRect(0,0,80,40);return c.toDataURL('image/png').split(',')[1]},i);files.push({name:['Control_DAPI','Control_IBA1','Model_DAPI','Model_IBA1'][i]+'.png',mimeType:'image/png',buffer:Buffer.from(b,'base64')})}
await page.locator('#rows').fill('Control\nModel');await page.locator('#cols').fill('DAPI\nIBA1');await page.locator('#build').click();
await page.locator('#files').setInputFiles(files);await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===4&&!document.querySelector('#fill').disabled);await page.locator('#match').click();assert.equal(await page.locator('#preview image').count(),0,'preview may not change existing assignments');page.once('dialog',dialog=>dialog.accept());await page.locator('#applyMatch').click();await page.waitForFunction(()=>document.querySelectorAll('#preview image').length===4);
// Exact visible-image gaps when cell and source have the same aspect ratio.
await page.locator('#ratio').selectOption('2');await page.locator('#gap').fill('1.5');await page.locator('#gapY').fill('3.5');await page.locator('#headerGap').fill('1.5');
const gapBoxes=()=>page.locator('#preview svg').evaluate(svg=>[...svg.querySelectorAll('clipPath rect')].map(e=>({x:+e.getAttribute('x'),y:+e.getAttribute('y'),w:+e.getAttribute('width'),h:+e.getAttribute('height')})));
let gb=await gapBoxes();assert.equal(gb.length,4);assert(Math.abs(gb[1].x-gb[0].x-gb[0].w-1.5)<.01);assert(Math.abs(gb[2].y-gb[0].y-gb[0].h-3.5)<.01);
await page.locator('#gapY').fill('');gb=await gapBoxes();assert(Math.abs(gb[2].y-gb[0].y-gb[0].h-1.5)<.01);
await page.locator('#gapY').fill('3.5');await page.locator('#ratio').selectOption('1');
console.log('PASS independent horizontal and vertical matrix spacing and linked-gap fallback');
await page.locator('#scaleOn').check();await page.locator('#pixel').fill('1');await page.locator('#bar').fill('10');
assert.equal(await page.locator('#preview [data-scale-um="10"]').count(),4);
 await page.locator('#editCell').selectOption(JSON.stringify(['Control','DAPI']));for(const [k,v]of Object.entries({roiX:'10',roiY:'5',roiW:'40',roiH:'20',cellPixel:'2'}))await page.locator('#'+k).fill(v);await page.locator('#applyRoi').click();await page.locator('#sameField').check();await page.locator('#copyRoiRow').click();assert.equal(await page.locator('#preview [data-matrix-roi="10,5,40,20"]').count(),2);assert.equal(await page.locator('#preview [data-pixel-um="2"]').count(),1);await page.locator('#transpose').click();assert.equal(await page.locator('#preview [data-matrix-roi="10,5,40,20"]').count(),2);await page.locator('#transpose').click();assert.equal(await page.locator('#preview [data-matrix-roi="10,5,40,20"]').count(),2);
const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);const svg=await fs.readFile(await dl.path(),'utf8');assert(svg.includes('data-matrix-roi="10,5,40,20"'));assert(svg.includes('data-matrix-row="Control"'));assert(svg.includes('data-matrix-col="IBA1"'));assert(svg.includes('data-sci-source="matrix-'));assert(!svg.includes('Missing'));
const [saved]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const buf=await fs.readFile(await saved.path()),doc=JSON.parse(buf);
assert.equal(doc.settings.gap,1.5);assert.equal(doc.settings.gapY,3.5);assert.equal(doc.settings.headerGap,1.5);assert.equal(doc.cellOpts[JSON.stringify(['Control','DAPI'])].pixel,2);assert.equal(doc.sources[0].sha256,createHash('sha256').update(files[0].buffer).digest('hex'));assert.deepEqual(Buffer.from(doc.sources[0].data.split(',')[1],'base64'),files[0].buffer);
await page.reload();await page.locator('#load').setInputFiles({name:'test.json',mimeType:'application/json',buffer:buf});await page.waitForFunction(()=>document.querySelectorAll('#preview image').length===4&&!document.querySelector('#open').disabled);assert.equal(await page.locator('#preview [data-scale-um="10"]').count(),4);assert.equal(await page.locator('#preview [data-matrix-roi="10,5,40,20"]').count(),2);
assert.equal(await page.locator('#gapY').inputValue(),'3.5');assert.equal(await page.locator('#headerGap').inputValue(),'1.5');
const legacy=JSON.parse(buf);delete legacy.settings.gapY;delete legacy.settings.headerGap;
await page.locator('#load').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});await page.waitForFunction(()=>document.querySelector('#gapY').value===''&&document.querySelector('#headerGap').value===''&&!document.querySelector('#open').disabled);
console.log('PASS new spacing options roundtrip and legacy project fallback');
const sels=page.locator('#matrix select');const first=await sels.nth(0).inputValue(),second=await sels.nth(1).inputValue();await sels.nth(1).selectOption(first);await page.locator('#export').click();assert((await page.locator('#status').textContent()).includes('重复分配'));await sels.nth(1).selectOption(second);
await page.locator('#clear').click();await page.locator('#export').click();assert((await page.locator('#status').textContent()).includes('缺图'));
console.log('PASS Stage 2 matrix allocation, scale bars, SVG and project original-byte roundtrip');
await page.goto(url+'/app.html');assert.equal(await page.locator('#mWn[open]').count(),0);await page.locator('[data-a="assayMatrix"]').evaluate(e=>e.click());
const frame=page.frameLocator('#assayMatrixFrame');await frame.locator('#load').setInputFiles({name:'test.json',mimeType:'application/json',buffer:buf});await frame.locator('#preview image').first().waitFor({state:'attached'});await frame.locator('#export').click();await page.waitForFunction(()=>document.querySelectorAll('image[data-sci-source^="matrix-"]').length>=4&&!document.querySelector('#assayMatrixDialog').open);
const identities=await page.locator('[data-sci-workspace][data-sci-group-id][data-sci-revision="1"]').evaluateAll(els=>els.map(e=>({workspace:e.getAttribute('data-sci-workspace'),id:e.getAttribute('data-sci-group-id')})));assert(identities.some(e=>e.workspace==='matrix'&&e.id),'imported assay matrix must carry persistent group identity');assert.equal(new Set(identities.map(e=>e.id)).size,identities.length,'workspace IDs must be unique');
const groupCountBefore=await page.locator('[data-sci-workspace][data-sci-group-id]').count();
await page.evaluate(()=>setSel([document.querySelector('[data-sci-workspace="matrix"]')]));
page.once('dialog',d=>d.accept());
await page.locator('[data-a="sciReopenWorkspace"]').evaluate(e=>e.click());
await page.locator('#assayMatrixDialog').waitFor({state:'visible'});
assert.equal(await page.locator('[data-sci-workspace][data-sci-group-id]').count(),groupCountBefore,'opening source workspace must not change existing groups');
await page.locator('#assayMatrixClose').click();
const beforeUpdate=await page.locator('[data-sci-workspace="matrix"][data-sci-group-id]').first().evaluate(g=>{
 const r=g.getBoundingClientRect();return {id:g.getAttribute('data-sci-group-id'),rect:{x:r.x,y:r.y,w:r.width,h:r.height}}});
// Closing the source workspace must disarm pending replacement.
page.once('dialog',d=>d.accept());
await page.locator('[data-a="sciPrepareGroupUpdate"]').evaluate(e=>e.click());
await page.locator('#assayMatrixDialog').waitFor({state:'visible'});
await page.locator('#assayMatrixClose').click();
assert.equal(await page.locator('[data-sci-workspace="matrix"][data-sci-revision="1"]').count(),1);
// The explicit cancel command must also leave the existing group unchanged.
page.once('dialog',d=>d.accept());
await page.locator('[data-a="sciPrepareGroupUpdate"]').evaluate(e=>e.click());
await page.locator('#assayMatrixDialog').waitFor({state:'visible'});
await page.locator('[data-a="sciCancelGroupUpdate"]').evaluate(e=>e.click());
await page.locator('#assayMatrixClose').click();
assert.equal(await page.locator('[data-sci-workspace="matrix"][data-sci-revision="1"]').count(),1);
page.once('dialog',d=>d.accept());
await page.locator('[data-a="sciPrepareGroupUpdate"]').evaluate(e=>e.click());
await page.locator('#assayMatrixDialog').waitFor({state:'visible'});
page.once('dialog',d=>d.accept());
await frame.locator('#export').click();
try{await page.waitForFunction(()=>document.querySelector('[data-sci-workspace="matrix"][data-sci-revision="2"]')&&!document.querySelector('#assayMatrixDialog').open,{timeout:15000})}catch(e){console.error('Group replacement timeout diagnostics',JSON.stringify({status:await page.locator('#mMsg').textContent(),workspaceStatus:await frame.locator('#status').textContent().catch(()=>null),dialogOpen:await page.locator('#assayMatrixDialog').evaluate(x=>x.open),groups:await page.locator('[data-sci-workspace="matrix"]').evaluateAll(els=>els.map(x=>({id:x.getAttribute('data-sci-group-id'),revision:x.getAttribute('data-sci-revision')}))),errors}));throw e}
const afterUpdate=await page.locator('[data-sci-workspace="matrix"][data-sci-revision="2"]').evaluate(g=>{
 const r=g.getBoundingClientRect();return {id:g.getAttribute('data-sci-group-id'),rect:{x:r.x,y:r.y,w:r.width,h:r.height}}});
assert.equal(afterUpdate.id,beforeUpdate.id,'explicit replacement must preserve stable group ID');
assert.equal(await page.locator('[data-sci-workspace="matrix"]').count(),groupCountBefore,'replacement must not append an extra group');
for(const coord of ['x','y','w','h'])assert(Math.abs(afterUpdate.rect[coord]-beforeUpdate.rect[coord])<1.5,'replacement must preserve bbox '+coord);
const updatedId=afterUpdate.id;
await page.locator('[data-a="undo"]').evaluate(e=>e.click());
await page.waitForFunction(()=>document.querySelector('[data-sci-workspace="matrix"][data-sci-revision="1"]'));
assert.equal(await page.locator('[data-sci-workspace="matrix"]').count(),groupCountBefore,'undo must restore exactly one original group');
assert.equal(await page.locator('[data-sci-workspace="matrix"][data-sci-revision="1"]').getAttribute('data-sci-group-id'),updatedId);
await page.locator('[data-a="redo"]').evaluate(e=>e.click());
await page.waitForFunction(()=>document.querySelector('[data-sci-workspace="matrix"][data-sci-revision="2"]'));
console.log('PASS explicit in-place matrix replacement, stable identity, geometry and undo/redo');


const [fig]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);const figure=JSON.parse(await fs.readFile(await fig.path(),'utf8'));assert.equal(figure.sources.filter(s=>s.id.startsWith('matrix-')).length,4);assert(figure.svg.includes('data-sci-group-id=')&&figure.svg.includes('data-sci-revision='),'Figure project must retain workspace group identity metadata');assert.equal(figure.untrackedImageCount,0);assert.deepEqual(errors,[]);
console.log('PASS Stage 2 embedded matrix editable import and source linkage');

await page.goto(url+'/matrix.html');
await page.locator('#rows').fill('Control\nModel');await page.locator('#cols').fill('DAPI\nIBA1\nMerge');await page.locator('#build').click();
const gray=[];for(let i=0;i<4;i++){const b=await page.evaluate(i=>{const c=document.createElement('canvas');c.width=8;c.height=8;const g=c.getContext('2d');const v=[64,128,32,192][i];g.fillStyle='rgb('+v+','+v+','+v+')';g.fillRect(0,0,8,8);return c.toDataURL('image/png').split(',')[1]},i);gray.push({name:['Control_DAPI','Control_IBA1','Model_DAPI','Model_IBA1'][i]+'.png',mimeType:'image/png',buffer:Buffer.from(b,'base64')})}
await page.locator('#files').setInputFiles(gray);await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===4&&!document.querySelector('#match').disabled);await page.locator('#match').click();assert.equal(await page.locator('#preview image').count(),0,'preview may not change existing assignments');page.once('dialog',dialog=>dialog.accept());await page.locator('#applyMatch').click();
await page.locator('#blueCol').selectOption('DAPI');await page.locator('#greenCol').selectOption('IBA1');await page.locator('#mergeCol').selectOption('Merge');
await page.locator('#blueRange').fill('0,255');await page.locator('#greenRange').fill('0,256');await page.locator('#registered').check();await page.locator('#mergeBatch').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('未应用')&&!document.querySelector('#mergeBatch').disabled);assert.equal(await page.locator('#preview image').count(),4);
await page.locator('#greenRange').fill('0,255');await page.locator('#mergeBatch').click();await page.waitForFunction(()=>!document.querySelector('#mergeBatch').disabled);assert.equal(await page.locator('#preview image[data-sci-recipe]').count(),6,await page.locator('#status').textContent());
const px=await page.evaluate(async()=>{const im=document.querySelector('[data-matrix-row="Control"][data-matrix-col="Merge"] image');const b=await createImageBitmap(await(await fetch(im.getAttribute('href'))).blob());const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const g=c.getContext('2d');g.drawImage(b,0,0);b.close();return Array.from(g.getImageData(0,0,1,1).data)});assert.deepEqual(px,[0,128,64,255]);
await page.locator('#mergeBatch').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已生成')&&!document.querySelector('#mergeBatch').disabled);assert.equal(await page.locator('#assets>div').count(),10);
const [flsaved]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const flbuf=await fs.readFile(await flsaved.path()),fldoc=JSON.parse(flbuf);assert.equal(fldoc.sources.length,10);assert.equal(fldoc.sources.filter(s=>s.recipe?.kind==='merge').length,2);for(const original of gray){const source=fldoc.sources.find(s=>s.name===original.name);assert(source);assert.deepEqual(Buffer.from(source.data.split(',')[1],'base64'),original.buffer)}
await page.reload();await page.locator('#load').setInputFiles({name:'fluorescence.json',mimeType:'application/json',buffer:flbuf});await page.waitForFunction(()=>document.querySelectorAll('#preview image[data-sci-recipe]').length===6&&!document.querySelector('#open').disabled);
const bad=JSON.parse(flbuf);bad.sources.find(s=>s.recipe?.kind==='merge').recipe.parents[0]='missing';await page.locator('#load').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('衍生图来源')&&!document.querySelector('#open').disabled);assert.equal(await page.locator('#preview image[data-sci-recipe]').count(),6);
await page.goto(url+'/app.html');await page.locator('[data-a="assayMatrix"]').evaluate(e=>e.click());
const flframe=page.frameLocator('#assayMatrixFrame');await flframe.locator('#load').setInputFiles({name:'fluorescence.json',mimeType:'application/json',buffer:flbuf});await flframe.locator('#preview image[data-sci-recipe]').first().waitFor({state:'attached'});await flframe.locator('#export').click();await page.waitForFunction(()=>document.querySelectorAll('image[data-sci-parents]').length===6&&!document.querySelector('#assayMatrixDialog').open);
const [flfig]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);const flproject=JSON.parse(await fs.readFile(await flfig.path(),'utf8'));assert.equal(flproject.sources.filter(s=>s.id.startsWith('matrix-')).length,10);assert.equal(flproject.untrackedImageCount,0);assert(flproject.svg.includes('data-sci-recipe'));for(const original of gray){const source=flproject.sources.find(s=>s.name===original.name);assert(source);assert.deepEqual(Buffer.from(source.data.split(',')[1],'base64'),original.buffer)}assert.deepEqual(errors,[]);
console.log('PASS Stage 2.10 shared LUT, Merge pixels, atomic rejection, matrix roundtrip and main Figure provenance');


await page.goto(url+'/matrix.html');await page.locator('#template').selectOption('ihc');await page.locator('#rows').fill('Control');await page.locator('#build').click();await page.locator('#files').setInputFiles(files.slice(0,1));await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===1&&!document.querySelector('#fill').disabled);await page.locator('#fill').click();
await page.locator('#editCell').selectOption(JSON.stringify(['Control','Overview']));for(const [k,v] of Object.entries({roiX:'10',roiY:'5',roiW:'20',roiH:'15'}))await page.locator('#'+k).fill(v);await page.locator('#insetTarget').selectOption(JSON.stringify(['Control','Detail (crop)']));await page.locator('#makeInset').click();
assert.equal(await page.locator('#preview [data-matrix-inset-of]').count(),1);assert.equal(await page.locator('#preview [data-matrix-inset-target]').count(),1);assert.equal(await page.locator('#preview [data-matrix-roi="10,5,20,15"]').count(),1);
await page.locator('#scaleOn').check();await page.locator('#pixel').fill('1');await page.locator('#bar').fill('20');await page.locator('#editCell').selectOption(JSON.stringify(['Control','Detail (crop)']));await page.locator('#cellBar').fill('5');await page.locator('#applyRoi').click();assert.equal(await page.locator('#preview [data-scale-um="20"]').count(),1);assert.equal(await page.locator('#preview [data-scale-um="5"]').count(),1);
const [psave]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const pbuf=await fs.readFile(await psave.path()),pdoc=JSON.parse(pbuf);assert.equal(pdoc.sources.length,1);assert.equal(pdoc.cellOpts[JSON.stringify(['Control','Detail (crop)'])].insetOf,JSON.stringify(['Control','Overview']));
await page.locator('#transpose').click();assert.equal(await page.locator('#preview [data-matrix-inset-target]').count(),1);await page.locator('#transpose').click();
const [pout]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);assert((await fs.readFile(await pout.path(),'utf8')).includes('data-matrix-inset-of'));
await page.reload();await page.locator('#load').setInputFiles({name:'pathology.json',mimeType:'application/json',buffer:pbuf});await page.waitForFunction(()=>document.querySelectorAll('#preview [data-matrix-inset-target]').length===1&&!document.querySelector('#open').disabled);
await page.locator('#fit').selectOption('crop');await page.locator('#export').click();assert((await page.locator('#status').textContent()).includes('局部放大'));
await page.locator('#fit').selectOption('contain');await page.locator('#matrix select').nth(0).selectOption('');await page.locator('#export').click();assert((await page.locator('#status').textContent()).includes('失联'));assert.deepEqual(errors,[]);
console.log('PASS Stage 2.11 linked pathology inset, overview marker, transpose, project roundtrip and stale-link rejection');


await page.goto(url+'/matrix.html');await page.locator('#template').selectOption('ihc');await page.locator('#rows').fill('Control');await page.locator('#build').click();await page.locator('#files').setInputFiles(files.slice(0,2));await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===2&&!document.querySelector('#fill').disabled);await page.locator('#fill').click();
await page.locator('#editCell').selectOption(JSON.stringify(['Control','Detail (crop)']));await page.locator('#cellPixel').fill('.25');await page.locator('#applyRoi').click();
await page.locator('#editCell').selectOption(JSON.stringify(['Control','Overview']));for(const [k,v] of Object.entries({roiX:'10',roiY:'5',roiW:'20',roiH:'15'}))await page.locator('#'+k).fill(v);await page.locator('#highTarget').selectOption(JSON.stringify(['Control','Detail (crop)']));await page.locator('#linkHigh').click();assert.equal(await page.locator('#preview [data-matrix-inset-mode="independent"]').count(),0);
await page.locator('#highConfirmed').check();await page.locator('#linkHigh').click();assert.equal(await page.locator('#preview [data-matrix-inset-mode="independent"]').count(),1);assert.equal(await page.locator('#preview [data-matrix-inset-connector] path').count(),2);await page.locator('#insetLines').uncheck();assert.equal(await page.locator('#preview [data-matrix-inset-connector]').count(),0);await page.locator('#insetLines').check();
const [hsave]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const hbuf=await fs.readFile(await hsave.path()),hdoc=JSON.parse(hbuf);assert.equal(hdoc.sources.length,2);assert.equal(hdoc.cellOpts[JSON.stringify(['Control','Detail (crop)'])].pixel,.25);
await page.reload();await page.locator('#load').setInputFiles({name:'independent.json',mimeType:'application/json',buffer:hbuf});await page.waitForFunction(()=>document.querySelectorAll('#preview [data-matrix-inset-connector] path').length===2&&!document.querySelector('#open').disabled);await page.locator('#transpose').click();assert.equal(await page.locator('#preview [data-matrix-inset-connector] path').count(),2);
const [hout]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);assert((await fs.readFile(await hout.path(),'utf8')).includes('data-matrix-inset-mode="independent"'));assert.deepEqual(errors,[]);
console.log('PASS Stage 2.11 independent high-power manual confirmation, optional connectors and roundtrip');


await page.goto(url+'/matrix.html');await page.locator('#template').selectOption('flow');await page.locator('#rows').fill('Control\nModel');await page.locator('#build').click();
const plot='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><defs><clipPath id="area"><rect x="10" y="10" width="70" height="60"/></clipPath></defs><g clip-path="url(#area)"><circle cx="20" cy="30" r="2" fill="blue"/><circle cx="40" cy="50" r="2" fill="red"/></g><path d="M10 10 V70 H80" style="fill:none;stroke:black;stroke-width:1"/><text x="50" y="78" text-anchor="middle">FITC-A</text></svg>';
const vectors=['Control_Dot plot.svg','Model_Dot plot.svg'].map(name=>({name,mimeType:'image/svg+xml',buffer:Buffer.from(plot)}));
const unsafe={name:'bad.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>throw Error("unsafe")</script></svg>')};
const external={name:'external.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="url(https://example.com/a)"/></svg>')};
await page.locator('#files').setInputFiles([...vectors,unsafe,external]);await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===2&&!document.querySelector('#fill').disabled);assert((await page.locator('#status').textContent()).includes('不支持'));await page.locator('#fill').click();assert.equal(await page.locator('#preview [data-matrix-vector] circle').count(),4);assert.equal(await page.locator('#preview image').count(),0);assert.equal(await page.locator('#preview #plot0_0_area').count(),1);assert.equal(await page.locator('#preview #plot1_0_area').count(),1);
const [vsave]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const vbuf=await fs.readFile(await vsave.path()),vdoc=JSON.parse(vbuf);assert.equal(vdoc.sources.length,2);for(const source of vdoc.sources)assert.equal(Buffer.from(source.data.split(',')[1],'base64').toString(),plot);
await page.reload();await page.locator('#load').setInputFiles({name:'vector.json',mimeType:'application/json',buffer:vbuf});await page.waitForFunction(()=>document.querySelectorAll('#preview [data-matrix-vector]').length===2&&!document.querySelector('#open').disabled);
const [vout]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);const vsvg=await fs.readFile(await vout.path(),'utf8');assert(vsvg.includes('FITC-A'));assert(!vsvg.includes('<image'));assert(vsvg.includes('url(#plot0_0_area)'));
await page.goto(url+'/app.html');await page.locator('[data-a="assayMatrix"]').evaluate(e=>e.click());const vf=page.frameLocator('#assayMatrixFrame');await vf.locator('#load').setInputFiles({name:'vector.json',mimeType:'application/json',buffer:vbuf});await vf.locator('#preview [data-matrix-vector]').first().waitFor({state:'attached'});await vf.locator('#export').click();await page.waitForFunction(()=>document.querySelectorAll('[data-matrix-vector] circle').length===4&&!document.querySelector('#assayMatrixDialog').open);
const [vfig]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);const vproj=JSON.parse(await fs.readFile(await vfig.path(),'utf8'));assert.equal(vproj.sources.filter(s=>s.id.startsWith('matrix-')).length,2);assert(vproj.svg.includes('FITC-A'));assert.equal(vproj.untrackedImageCount,0);assert.deepEqual(errors,[]);
console.log('PASS Stage 2.12 native vector plot, unsafe SVG refusal, unique clip IDs and main Figure provenance');

await page.locator('[data-a="sciTools"]').evaluate(e=>e.click());
const [archive]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#sciArchiveSave').evaluate(e=>e.click())]);
assert(archive.suggestedFilename().endsWith('.submission.zip'));
const verify=require('node:child_process').spawnSync('python3',['-c',[
'import sys, zipfile, json, hashlib',
'with zipfile.ZipFile(sys.argv[1]) as z:',
' assert z.testzip() is None',
' m=json.loads(z.read("manifest.json"))',
' q=json.loads(z.read("preflight.json"))',
' assert m["sourceRecordsComplete"] and len(m["sources"])==2',
' assert q["format"]=="image-layout-preflight" and q["checks"]',
' assert hashlib.sha256(z.read("figure.svg")).hexdigest()==m["figure"]["sha256"]',
' assert b"FITC-A" in z.read("figure.svg")',
' for s in m["sources"]:',
'  b=z.read(s["path"])',
'  assert len(b)==s["bytes"] and hashlib.sha256(b).hexdigest()==s["sha256"]',
'  assert b.decode()==sys.argv[2]',
' assert len(set(z.namelist()))==len(z.namelist())',
].join('\n'),await archive.path(),plot],{encoding:'utf8'});assert.equal(verify.status,0,verify.stderr||String(verify.error));await page.locator('#sciClose').click();assert.deepEqual(errors,[]);
console.log('PASS Stage 4.5 submission ZIP, independently verified source bytes, SHA-256, CRC and fresh QC');



await page.goto(url+'/matrix.html');await page.locator('#template').selectOption('prism');await page.locator('#rows').fill('Outcome');await page.locator('#cols').fill('Plot A');await page.locator('#build').click();await page.locator('#files').setInputFiles(vectors.slice(0,1));await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===1&&!document.querySelector('#fill').disabled);await page.locator('#fill').click();
await page.locator('#plotFont').selectOption('Arial');await page.locator('#plotPt').fill('8');const pt=await page.locator('#preview [data-matrix-vector] text').evaluate(t=>{const m=t.getCTM(),svg=t.ownerSVGElement;return {font:t.getAttribute('font-family'),text:t.textContent,pt:Number(t.getAttribute('font-size'))*Math.hypot(m.a,m.b)/(svg.getBoundingClientRect().width/svg.viewBox.baseVal.width)*72/25.4}});assert.equal(pt.font,'Arial');assert.equal(pt.text,'FITC-A');assert(Math.abs(pt.pt-8)<.01,JSON.stringify(pt));
await page.locator('#plotFont').selectOption('');await page.locator('#plotPt').fill('');assert.equal(await page.locator('#preview [data-matrix-vector] text').getAttribute('font-size'),null);
function tinyPdf(){const stream='0 0 1 rg 10 10 30 20 re f\n0 0 0 RG 1 w 5 5 m 5 70 l 95 70 l S\n',objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 80] /Resources << >> /Contents 4 0 R >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream'];let str='%PDF-1.4\n',offs=[0];for(let i=0;i<objects.length;i++){offs.push(Buffer.byteLength(str));str+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}const xref=Buffer.byteLength(str);str+='xref\n0 '+offs.length+'\n0000000000 65535 f \n'+offs.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offs.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(str)}
const pdfbuf=tinyPdf();await page.goto(url+'/app.html');await page.locator('[data-a="assayMatrix"]').evaluate(e=>e.click());const pf=page.frameLocator('#assayMatrixFrame');await pf.locator('#template').selectOption('flow');await pf.locator('#rows').fill('Control');await pf.locator('#build').click();await pf.locator('#files').setInputFiles({name:'Control_Dot plot.pdf',mimeType:'application/pdf',buffer:pdfbuf});await pf.locator('#fill').waitFor({state:'visible'});await pf.locator('#fill').click({timeout:120000});assert.equal(await pf.locator('#assets>div').count(),1,await pf.locator('#status').textContent());assert.equal(await pf.locator('#preview [data-matrix-vector]').count(),1);assert.equal(await pf.locator('#preview image').count(),0);
const [pdsave]=await Promise.all([page.waitForEvent('download'),pf.locator('#save').click()]);const pdfproject=await fs.readFile(await pdsave.path()),pdfdoc=JSON.parse(pdfproject);assert.equal(pdfdoc.sources[0].name,'Control_Dot plot.pdf');assert.deepEqual(Buffer.from(pdfdoc.sources[0].data.split(',')[1],'base64'),pdfbuf);
await pf.locator('#load').setInputFiles({name:'pdf-project.json',mimeType:'application/json',buffer:pdfproject});await pf.locator('#export').click({timeout:120000});await page.waitForFunction(()=>document.querySelectorAll('[data-matrix-vector]').length===1&&!document.querySelector('#assayMatrixDialog').open);
const [pdfFigure]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);const pdfFig=JSON.parse(await fs.readFile(await pdfFigure.path(),'utf8'));assert.deepEqual(Buffer.from(pdfFig.sources.find(s=>s.name==='Control_Dot plot.pdf').data.split(',')[1],'base64'),pdfbuf);assert.deepEqual(errors,[]);
console.log('PASS Stage 2.12/2.13 single-page PDF source roundtrip and opt-in Prism typography');


await page.goto(url+'/matrix.html');await page.locator('#template').selectOption('prism');await page.locator('#rows').fill('Outcome');await page.locator('#cols').fill('Plot A\nPlot B');await page.locator('#build').click();
const collide='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><text x="15" y="25" font-size="12">Overlapping</text><text x="15" y="26" font-size="12">Label</text><text x="98" y="70" font-size="10">Clipped</text></svg>';
await page.locator('#files').setInputFiles([{name:'Outcome_Plot A.svg',mimeType:'image/svg+xml',buffer:Buffer.from(collide)},files[0]]);await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===2&&!document.querySelector('#fill').disabled);await page.locator('#fill').click();
await page.locator('#panelAuto').check();await page.locator('#hideRowLabels').check();await page.locator('#hideColLabels').check();await page.locator('#letter').fill('Z');assert.deepEqual(await page.locator('#preview [data-layout-label="cell-panel"]').allTextContents(),['Z','AA']);assert.equal(await page.locator('#preview [data-layout-label="row"],#preview [data-layout-label="column"]').count(),0);
const positioned=await page.evaluate(()=>{const p=document.querySelector('[data-layout-label="cell-panel"]'),im=document.querySelector('#preview [data-matrix-vector]'),b=p.getBoundingClientRect(),r=im.getBoundingClientRect();return b.bottom<=r.top+.5});assert(positioned);
await page.locator('#targetDpi').selectOption('600');const q=await page.locator('#quality').textContent();assert(q.includes('DPI'),q);assert(q.includes('矢量文字可能重叠'),q);assert(q.includes('矢量文字可能被边界裁切'),q);
const [qsave]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const qbuf=await fs.readFile(await qsave.path()),qdoc=JSON.parse(qbuf);assert.equal(qdoc.settings.targetDpi,600);assert.equal(qdoc.settings.panelAuto,true);await page.reload();await page.locator('#load').setInputFiles({name:'quality.json',mimeType:'application/json',buffer:qbuf});await page.waitForFunction(()=>document.querySelectorAll('#preview [data-layout-label="cell-panel"]').length===2&&!document.querySelector('#open').disabled);assert.equal(await page.locator('#targetDpi').inputValue(),'600');assert.deepEqual(await page.locator('#preview [data-layout-label="cell-panel"]').allTextContents(),['Z','AA']);
console.log('PASS Stage 2.13 panel letters, non-overlapping letter bands, label warnings and effective DPI roundtrip');
assert.equal(await page.locator('#plotStyle').isVisible(),true);assert.equal(await page.locator('#fluorescence').isVisible(),false);assert.equal(await page.locator('#pathology').isVisible(),false);assert.equal(await page.locator('#microScale').isVisible(),false);await page.locator('#ratio').selectOption('0.75');assert.equal(await page.locator('#preview svg').count(),1);page.once('dialog',d=>d.dismiss());await page.locator('#template').selectOption('ihc');assert.equal(await page.locator('#template').inputValue(),'prism');assert.equal(await page.locator('#preview [data-layout-label="cell-panel"]').count(),2);
page.once('dialog',d=>d.accept());await page.locator('#template').selectOption('ihc');assert.equal(await page.locator('#pathology').isVisible(),true);assert.equal(await page.locator('#plotStyle').isVisible(),false);assert.equal(await page.locator('#matrix select').count(),6);assert.equal(await page.locator('#preview image').count(),0);assert.equal(await page.locator('#assets>div').count(),2);
await page.locator('#template').selectOption('if');assert.equal(await page.locator('#fluorescence').isVisible(),true);assert.equal(await page.locator('#pathology').isVisible(),false);assert.equal(await page.locator('#matrix select').count(),12);assert((await page.locator('#matrix th').allTextContents()).includes('DAPI'));await page.locator('#template').selectOption('flow');assert.equal(await page.locator('#matrix select').count(),3);assert((await page.locator('#matrix th').allTextContents()).includes('Dot plot'));await page.locator('#template').selectOption('scratch');assert.equal(await page.locator('#matrix select').count(),6);assert((await page.locator('#matrix th').allTextContents()).includes('24 h'));
console.log('PASS immediate assay preset switching, cancel preserves assignment, accept preserves source assets and updates grid');
console.log('PASS context-sensitive controls and portrait layout');


await page.goto(url+'/matrix.html');await page.locator('#template').selectOption('transwell');await page.locator('#rows').fill('Control\nModel');await page.locator('#cols').fill('Image');await page.locator('#build').click();
await page.locator('#files').setInputFiles(files.slice(0,2));await page.waitForFunction(()=>document.querySelectorAll('#assets>div').length===2&&!document.querySelector('#fill').disabled);await page.locator('#fill').click();await page.locator('#editCell').selectOption(JSON.stringify(['Control','Image']));
await page.locator('#fixedW').fill('30');await page.locator('#fixedH').fill('20');await page.locator('#centerFixed').click();assert.equal(await page.locator('#roiX').inputValue(),'25');assert.equal(await page.locator('#roiY').inputValue(),'10');await page.locator('#fixedRoi').check();await page.locator('#roiImage').scrollIntoViewIfNeeded();const im=await page.locator('#roiImage').boundingBox();await page.mouse.move(im.x+im.width*.85,im.y+im.height*.8);await page.mouse.down();await page.mouse.move(im.x+im.width*.9,im.y+im.height*.9);await page.mouse.up();assert.equal(await page.locator('#roiW').inputValue(),'30');assert.equal(await page.locator('#roiH').inputValue(),'20');
await page.locator('#batchCropConfirmed').check();await page.locator('#batchFixedCol').click();assert.equal(await page.locator('#preview [data-matrix-roi="25,10,30,20"]').count(),2);await page.locator('#fixedW').fill('1000');await page.locator('#batchCropConfirmed').check();await page.locator('#batchFixedCol').click();assert.equal(await page.locator('#preview [data-matrix-roi="25,10,30,20"]').count(),2);assert((await page.locator('#status').textContent()).includes('未应用'));
const [cropSave]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const cropdoc=JSON.parse(await fs.readFile(await cropSave.path(),'utf8'));assert.equal(cropdoc.sources.length,2);for(const original of files.slice(0,2)){const src=cropdoc.sources.find(s=>s.name===original.name);assert.deepEqual(Buffer.from(src.data.split(',')[1],'base64'),original.buffer)}assert.deepEqual(errors,[]);
console.log('PASS Stage 3.1 fixed-size ROI, atomic batch crop, oversized refusal and original bytes');

}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
