// Real tissue IF and CD68 IHC; mixed main-canvas operations.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const dir=process.env.TISSUE_DIR||'/tmp/rc24-tissue',url='http://127.0.0.1:8765',sha=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 const read=async name=>({name,mimeType:'image/jpeg',buffer:await fs.readFile(path.join(dir,name))});
 const tissue=await read('Brain_IBA1.jpg'),ihc=await read('CD68_IHC.jpg');
 const browser=await chromium.launch({headless:true}),context=await browser.newContext({acceptDownloads:true,viewport:{width:1600,height:1000}}),page=await context.newPage(),errors=[];
 const report={sources:[{name:tissue.name,sha256:sha(tissue.buffer),credit:'Syed07, CC BY 4.0; 3840 px derivative',url:'https://commons.wikimedia.org/wiki/File:Fluorescently_Labeled_Microglia_in_a_Coronal_Brain_Section_from_a_C57_Mouse.jpg'},{name:ihc.name,sha256:sha(ihc.buffer),credit:'Marvin 101, CC BY-SA 3.0',url:'https://commons.wikimedia.org/wiki/File:MS_Demyelinisation_CD68_10xv2.jpg'}],checks:[],note:'Test ROI and scale calibration only; not biological measurement.'};
 page.on('pageerror',e=>errors.push(e.message));const pass=x=>{report.checks.push(x);console.log('PASS '+x)};
 const download=async(locator)=>{const [d]=await Promise.all([page.waitForEvent('download'),locator.click()]);return fs.readFile(await d.path())};
 const load=async(f,template,cols,file)=>{await f.locator('#template').selectOption(template);await f.locator('#rows').fill('Public');await f.locator('#cols').fill(cols);await f.locator('#build').click();await f.locator('#files').setInputFiles(file);await f.locator('#assets>div').first().waitFor();await f.locator('#fill').click();await f.locator('#preview image').first().waitFor({state:'attached'})};
 const roi=async(f,q)=>{for(const [k,v] of Object.entries(q))await f.locator('#roi'+k.toUpperCase()).fill(String(v))};
 try{
  await page.goto(url+'/matrix.html');await load(page,'if','IBA1',tissue);
  await page.locator('#editCell').selectOption(JSON.stringify(['Public','IBA1']));
  const q={x:700,y:400,w:1200,h:1000};await roi(page,q);await page.locator('#applyRoi').click();
  await page.locator('#preview [data-matrix-roi="700,400,1200,1000"]').waitFor({state:'attached'});
  const ifBytes=await download(page.locator('#save')),ifDoc=JSON.parse(ifBytes);
  assert.equal(ifDoc.sources[0].sha256,sha(tissue.buffer));assert.deepEqual(Buffer.from(ifDoc.sources[0].data.split(',')[1],'base64'),tissue.buffer);
  pass('Real brain IBA1 fluorescence crop and file integrity');
  await page.goto(url+'/matrix.html');await load(page,'ihc','Overview\nDetail (crop)',ihc);
  const low=JSON.stringify(['Public','Overview']),high=JSON.stringify(['Public','Detail (crop)']);
  await page.locator('#editCell').selectOption(low);await roi(page,{x:400,y:350,w:600,h:500});
  await page.locator('#insetTarget').selectOption(high);await page.locator('#makeInset').click();
  await page.locator('#preview [data-matrix-inset-of]').waitFor({state:'attached'});
  assert.equal(await page.locator('#preview [data-matrix-inset-target]').count(),1);
  await page.locator('#insetLines').check();assert.equal(await page.locator('#preview [data-matrix-inset-connector] path').count(),2);
  // Explicitly synthetic calibration to exercise scale bar geometry.
  await page.locator('#pixel').fill('0.5');await page.locator('#bar').fill('50');await page.locator('#scaleOn').check();
  await page.locator('#editCell').selectOption(high);await page.locator('#cellBar').fill('20');await page.locator('#applyRoi').click();
  assert.equal(await page.locator('#preview [data-scale-um="20"]').count(),1);
  const before=await page.locator('#preview').innerHTML();
  await page.locator('#resetRoi').click();assert((await page.locator('#status').textContent()).includes('未应用'));assert.equal(await page.locator('#preview').innerHTML(),before);
  await page.locator('#editCell').selectOption(low);await roi(page,{x:100,y:100,w:1000,h:900});await page.locator('#applyRoi').click();
  assert((await page.locator('#status').textContent()).includes('未应用'));assert.equal(await page.locator('#preview').innerHTML(),before);
  await page.locator('#sameField').check();await page.locator('#copyRoiRow').click();assert((await page.locator('#status').textContent()).includes('未应用'));
  assert.equal(await page.locator('#preview').innerHTML(),before);
  pass('Real CD68 IHC inset, connectors, scale bar and atomic invalid edit refusal');
  const ihcBytes=await download(page.locator('#save')),ihcDoc=JSON.parse(ihcBytes);
  assert.equal(ihcDoc.sources.length,1);assert.equal(ihcDoc.sources[0].sha256,sha(ihc.buffer));assert.deepEqual(Buffer.from(ihcDoc.sources[0].data.split(',')[1],'base64'),ihc.buffer);
  await page.reload();await page.locator('#load').setInputFiles({name:'ihc.json',mimeType:'application/json',buffer:ihcBytes});await page.locator('#preview [data-matrix-inset-of]').waitFor({state:'attached'});
  assert.equal(await page.locator('#preview [data-matrix-inset-target]').count(),1);pass('Real IHC project roundtrip');
  await page.goto(url+'/app.html');
  for(const [name,bytes,count] of [['if.json',ifBytes,1],['ihc.json',ihcBytes,2]]){
    await page.locator('[data-a="assayMatrix"]').first().evaluate(e=>e.click());const f=page.frameLocator('#assayMatrixFrame');
    await f.locator('#load').setInputFiles({name,mimeType:'application/json',buffer:bytes});await f.locator('#preview image').nth(count-1).waitFor({state:'attached'});await f.locator('#export').click();await page.waitForFunction(()=>!document.querySelector('#assayMatrixDialog').open);
  }
  const state=()=>page.evaluate(()=>[...root.querySelectorAll('[data-sci-workspace="matrix"]')].map(e=>({id:e.id,b:{...bbox(e)},images:[...e.querySelectorAll('image')].map(i=>[i.getAttribute('data-sci-source'),i.getAttribute('href'),i.getAttribute('clip-path')])})));
  const initial=await state();assert.equal(initial.length,2);assert.equal(initial[1].images.length,2);
  await page.evaluate(()=>{ctx=root;setSel([...root.querySelectorAll('[data-sci-workspace="matrix"]')]);view.focus()});
  await page.keyboard.press('Control+g');assert.equal(await page.evaluate(()=>sel.length===1&&sel[0].querySelectorAll('[data-sci-workspace="matrix"]').length===2),true);
  await page.keyboard.press('ArrowRight');const moved=await state();assert(moved.every((v,i)=>v.b.x>initial[i].b.x));
  await page.keyboard.press('Control+z');const reverted=await state();for(let i=0;i<2;i++)assert(Math.abs(reverted[i].b.x-initial[i].b.x)<.015);
  await page.keyboard.press('Control+Shift+z');const redone=await state();for(let i=0;i<2;i++)assert(Math.abs(redone[i].b.x-moved[i].b.x)<.015);
  await page.evaluate(()=>{const a=[...root.querySelectorAll('[data-sci-workspace="matrix"]')];setSel([a[0].parentNode]);view.focus()});
  await page.keyboard.press('Control+Shift+g');const ungrouped=await state();
  for(let i=0;i<2;i++){assert.deepEqual(ungrouped[i].images,initial[i].images);for(const k of ['x','y','w','h'])assert(Math.abs(ungrouped[i].b[k]-redone[i].b[k])<.015)}
  pass('RC2.5 real mixed tissue panels group, move, undo, redo and ungroup');
  // Select complete panels (not their clipped internal image nodes).
  await page.evaluate(()=>{ctx=root;setSel([...root.querySelectorAll('[data-sci-workspace="matrix"]')]);view.focus()});
  await page.locator('[data-a="al"]').first().evaluate(e=>e.click());
  const aligned=await state();assert(Math.abs(aligned[0].b.x-aligned[1].b.x)<.015);
  for(let i=0;i<2;i++){assert.deepEqual(aligned[i].images,initial[i].images);assert(Math.abs(aligned[i].b.w-ungrouped[i].b.w)<.015)}
  await page.keyboard.press('Control+z');
  const unaligned=await state();for(let i=0;i<2;i++)assert(Math.abs(unaligned[i].b.x-ungrouped[i].b.x)<.015);
  pass('Real tissue panel alignment preserves clip IDs, source and size; undo restores geometry');
  await page.evaluate(()=>{const e=root.querySelector('[data-sci-workspace="matrix"]');ctx=e.parentNode;setSel([e]);view.focus()});
  await page.keyboard.press('Control+2');assert.equal(await page.evaluate(()=>lkd(root.querySelector('[data-sci-workspace="matrix"]'))),true);
  assert.equal(await page.evaluate(()=>sel.length),0);
  await page.keyboard.press('Control+Alt+2');assert.equal(await page.evaluate(()=>lkd(root.querySelector('[data-sci-workspace="matrix"]'))),false);
  await page.keyboard.press('Escape');
  pass('Real panel lock, deselection and unlock');

  const [d]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').first().evaluate(e=>e.click())]);const fig=JSON.parse(await fs.readFile(await d.path(),'utf8'));
  assert.equal(fig.untrackedImageCount,0);assert(fig.sources.some(s=>s.sha256===sha(tissue.buffer)));assert(fig.sources.some(s=>s.sha256===sha(ihc.buffer)));assert.deepEqual(errors,[]);
  pass('Mixed tissue Figure keeps originals and editable clip references');
 }catch(e){report.failure=String(e.stack||e);throw e}
 finally{report.errors=errors;await fs.writeFile(path.join(dir,'report.json'),JSON.stringify(report,null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
