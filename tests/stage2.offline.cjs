const {chromium}=require('playwright'),fs=require('node:fs/promises'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});try{
const context=await browser.newContext({acceptDownloads:true,offline:true}),page=await context.newPage(),errors=[],remote=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url())});
const launcher='启动科研组图工作站.html',rootNames=(await fs.readdir(process.cwd())).sort();
assert.deepEqual(rootNames,['system','使用说明.txt',launcher].sort());
const local=name=>pathToFileURL(path.resolve(name==='app.html'?launcher:path.join('system',name))).href;

await page.goto(local('matrix.html'));await page.locator('#template').selectOption('custom');await page.locator('#rows').fill(Array.from({length:6},(_,i)=>'Group '+(i+1)).join('\n'));await page.locator('#cols').fill(Array.from({length:8},(_,i)=>'Image '+(i+1)).join('\n'));await page.locator('#build').click();
const base=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d'),im=g.createImageData(512,512);let n=12345;for(let i=0;i<im.data.length;i+=4){n=(Math.imul(n,1664525)+1013904223)>>>0;im.data[i]=n>>>24;im.data[i+1]=n>>>16&255;im.data[i+2]=n>>>8&255;im.data[i+3]=255}g.putImageData(im,0,0);return c.toDataURL('image/png').split(',')[1]});
const buf=Buffer.from(base,'base64'),files=Array.from({length:48},(_,i)=>({name:'field-'+i+'.png',mimeType:'image/png',buffer:buf}));
const start=Date.now();await page.locator('#files').setInputFiles(files,{timeout:120000});await page.locator('#fill').click({timeout:120000});assert.equal(await page.locator('#preview image').count(),48);
const imported=Date.now()-start,metrics=await page.evaluate(()=>{const t=performance.now();for(let i=0;i<6;i++){document.querySelector('#width').value=String(180+i);document.querySelector('#width').dispatchEvent(new Event('input'))}return {ms:performance.now()-t,markup:document.querySelector('#preview').innerHTML.length,urls:[...document.querySelectorAll('#preview image')].every(e=>e.getAttribute('href').startsWith('blob:'))}});
assert(metrics.urls);assert(metrics.markup<200000,JSON.stringify(metrics));assert(metrics.ms<15000,JSON.stringify(metrics));
const [dl]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#export').click()]);const svg=await fs.readFile(await dl.path(),'utf8');const matches=[...svg.matchAll(/href="data:image\/png;base64,([^"]+)"/g)];assert.equal(matches.length,48);assert.deepEqual(Buffer.from(matches[0][1],'base64'),buf);assert(!svg.includes('href="blob:'));assert.equal(await page.locator('#preview image').count(),48);
console.log('PASS offline 48-panel raster stress',JSON.stringify({sourceBytes:buf.length*48,importMs:imported,sixRendersMs:Math.round(metrics.ms),previewMarkupBytes:metrics.markup,exportBytes:Buffer.byteLength(svg)}));
await page.goto(local('app.html'));await page.waitForURL('**/system/app.html');await page.locator('#sciQuick').waitFor({state:'visible'});assert.equal(await page.locator('#wbFrame').getAttribute('src'),null);assert.equal(await page.locator('#assayMatrixFrame').getAttribute('src'),null);const welcome=page.locator('#mWn[open]');try{await welcome.waitFor({state:'visible',timeout:2000});await page.locator('#mWnOk').click()}catch(_){}
await page.locator('[data-a="assayMatrix"]').evaluate(e=>e.click());const frame=page.frameLocator('#assayMatrixFrame');await frame.locator('#rows').fill('Control');await frame.locator('#cols').fill('Image');await frame.locator('#build').click();await frame.locator('#files').setInputFiles(files.slice(0,1));await frame.locator('#fill').click();await frame.locator('#export').click();await page.waitForFunction(()=>document.querySelectorAll('image[data-sci-source^="matrix-"]').length===1&&!document.querySelector('#assayMatrixDialog').open);
assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
console.log('PASS offline file:// main editor and embedded matrix transfer without network');

const wbFrame=page.frameLocator('#wbFrame');
for(const protein of ['Target one','Target two']){
  await page.locator('#sciQuick [data-quick="wbStudio"]').click();
  if(protein==='Target one')await wbFrame.locator('#files').setInputFiles({name:'mixed-wb.png',mimeType:'image/png',buffer:buf});
  await wbFrame.locator('#preview image').waitFor({state:'attached'});
  assert((await wbFrame.locator('#preview image').first().getAttribute('href')).startsWith('blob:'));
  await wbFrame.locator('#protein').fill(protein);
  await wbFrame.locator('#export').click();
  await page.waitForFunction(()=>document.querySelector('#wbWorkspace').hidden);
}
assert.equal(await page.locator('image[data-sci-source^="wb-"]').count(),2);
assert.equal(await page.locator('image[data-sci-source^="matrix-"]').count(),1);

const groupBoxes=await page.evaluate(()=>[...root.querySelectorAll('[data-sci-workspace]')].map(e=>{const b=bbox(e);return {...b,placement:e.getAttribute('data-sci-placement')}}));
assert.equal(groupBoxes.length,3);
const wbBackgrounds=await page.locator('[data-sci-workspace="wb"] > rect[fill="white"]:not([x]):not([y])').count();
assert.equal(wbBackgrounds,0,'WB must not contain a selectable synthetic backdrop');
const wbBounds=await page.evaluate(()=>[...root.querySelectorAll('image[data-sci-source^="wb-"]')].map(e=>{const c=clipOf(e),r=c?.firstElementChild,b=bbox(e);return {w:b.w,h:b.h,ratio:r?Number(r.getAttribute('width'))/Number(r.getAttribute('height')):0}}));
assert.equal(wbBounds.length,2);for(const b of wbBounds)assert(b.w>0&&b.h>0&&Math.abs(b.w/b.h-b.ratio)<.01,JSON.stringify(b));

for(let i=0;i<groupBoxes.length;i++){const a=groupBoxes[i];assert(['inside','outside'].includes(a.placement),JSON.stringify(a));for(let j=i+1;j<groupBoxes.length;j++){const b=groupBoxes[j],overlap=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));assert(overlap<1,JSON.stringify({a,b,overlap}));}}
console.log('PASS mixed workspace group non-overlap',JSON.stringify(groupBoxes));


await page.locator('#sciQuick [data-quick="wbStudio"]').click();
const oldWB=await wbFrame.locator('#preview image').first().getAttribute('href');
page.once('dialog',d=>d.dismiss());await wbFrame.locator('#clearAssets').click();assert.equal(await wbFrame.locator('#preview image').count(),1);
page.once('dialog',d=>d.accept());await wbFrame.locator('#clearAssets').click();await wbFrame.locator('#preview image').waitFor({state:'detached'});
assert.equal(await wbFrame.locator('#source').getAttribute('src'),null);
assert.equal(await wbFrame.locator('body').evaluate(async(e,url)=>{try{await fetch(url);return false}catch(_){return true}},oldWB),true);
await page.locator('#wbWorkspaceClose').click();
await page.locator('#sciQuick [data-quick="assayMatrix"]').click();
const oldMatrix=await frame.locator('#preview image').first().getAttribute('href');
page.once('dialog',d=>d.accept());await frame.locator('#clearAssets').click();
assert.equal(await frame.locator('#assets > div').count(),0);
assert.equal(await frame.locator('#preview image').count(),0);
assert.equal(await frame.locator('body').evaluate(async(e,url)=>{try{await fetch(url);return false}catch(_){return true}},oldMatrix),true);
await page.locator('#assayMatrixClose').click();
assert.equal(await page.locator('[data-sci-workspace]').count(),3);
console.log('PASS Stage 5 workspace cleanup: cancel safety, revoked preview URLs and imported groups remain');

const [mixedDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#sciQuick [data-quick="sciSaveProject"]').click()]);
const mixed=JSON.parse(await fs.readFile(await mixedDownload.path(),'utf8'));
assert(mixed.svg.includes('Target one')&&mixed.svg.includes('Target two'));
assert(mixed.sources.some(s=>s.id.startsWith('wb-'))&&mixed.sources.some(s=>s.id.startsWith('matrix-')));
for(const s of mixed.sources)assert.deepEqual(Buffer.from(s.data.split(',')[1],'base64'),buf);
assert.equal(mixed.untrackedImageCount,0);
assert(!mixed.svg.includes('href="blob:'));
console.log('PASS Stage 5 mixed figure: two appended WB groups, matrix, editable labels, exact source bytes and Blob preview');

await page.locator('#sciQuick [data-quick="wbStudio"]').click();
await wbFrame.locator('#files').setInputFiles([{name:'group-a.png',mimeType:'image/png',buffer:buf},{name:'group-b.png',mimeType:'image/png',buffer:buf}]);
await wbFrame.locator('#preview image').nth(1).waitFor({state:'attached'});
await wbFrame.locator('details:has(#groupTemplate) summary').click();
await wbFrame.locator('#groupTemplate').fill('Control\t2\nModel\t1');
await wbFrame.locator('#groupApplyAll').click();
assert.equal(await wbFrame.locator('#groups').inputValue(),'');
await wbFrame.locator('#groupTemplate').fill('Control\t2\nModel\t2');
page.once('dialog',d=>d.accept());await wbFrame.locator('#groupApplyAll').click();
assert.equal(await wbFrame.locator('#groups').inputValue(),'Control | 1-2\nModel | 3-4');
await wbFrame.locator('#conditions').fill('OGD/R | - - + +');
page.once('dialog',d=>d.accept());await wbFrame.locator('#conditionAll').click();
await wbFrame.locator('#fileList .file').first().click();
assert.equal(await wbFrame.locator('#groups').inputValue(),'Control | 1-2\nModel | 3-4');
assert.equal(await wbFrame.locator('#conditions').inputValue(),'OGD/R | - - + +');
await wbFrame.locator('#groupShare').click();
await wbFrame.locator('#toast').filter({hasText:'已共享组名'}).waitFor();
await page.locator('#wbWorkspaceClose').click();
await page.locator('#sciQuick [data-quick="assayMatrix"]').click();
await frame.locator('#sharedGet').click();
await frame.locator('#status').filter({hasText:'已读取共享组名'}).waitFor();
assert.equal(await frame.locator('#rows').inputValue(),'Control\nModel');
await frame.locator('#files').setInputFiles(files.slice(0,1));await frame.locator('#fill').click();
await page.locator('#assayMatrixClose').click();
await page.locator('#sciQuick [data-quick="wbStudio"]').click();
await wbFrame.locator('#groupTemplate').fill('Other\t4');
await wbFrame.locator('#groupShare').click();
await wbFrame.locator('#toast').filter({hasText:'已共享组名'}).waitFor();
await page.locator('#wbWorkspaceClose').click();
await page.locator('#sciQuick [data-quick="assayMatrix"]').click();
await frame.locator('#sharedGet').click();
await frame.locator('#status').filter({hasText:'当前已有样本分配'}).waitFor();
assert.equal(await frame.locator('#rows').inputValue(),'Control\nModel');
assert.equal(await frame.locator('#preview image').count(),1);
await page.locator('#assayMatrixClose').click();
console.log('PASS shared group template: Excel paste, validated batch groups/conditions, cross-workspace reuse and no silent relabeling');

await page.locator('#sciQuick [data-quick="wbStudio"]').click();
await wbFrame.locator('#upperGroups').fill('Control | 1-1\nOGD/R | 2-4');
await wbFrame.locator('#groups').fill('− | 1-1\n− | 2-2\nshNC | 3-3\nshFOSL1 | 4-4');
await wbFrame.locator('#conditions').fill('');
page.once('dialog',d=>d.accept());await wbFrame.locator('#hierarchyAll').click();
await wbFrame.locator('#preview [data-wb-label-level="upper"]').nth(3).waitFor({state:'attached'});
const labels=await wbFrame.locator('#preview [data-wb-label-level]').evaluateAll(es=>es.map(e=>({kind:e.getAttribute('data-wb-label-level'),text:e.querySelector('text').textContent,y:Number(e.querySelector('text').getAttribute('y')),line:e.querySelector('path')?.getAttribute('d')||null})));
assert.equal(labels.filter(x=>x.kind==='upper').length,4);
assert.equal(labels.filter(x=>x.kind==='short').length,8);
assert.equal(labels[0].y,labels[1].y);
assert(labels[2].y>labels[0].y);
assert(labels.filter(x=>x.kind==='upper').every(x=>/H/.test(x.line)));
assert(labels.filter(x=>x.kind==='short').every(x=>x.line===null));
await wbFrame.locator('#fileList .file').last().click();
assert.equal(await wbFrame.locator('#upperGroups').inputValue(),'Control | 1-1\nOGD/R | 2-4');
await wbFrame.locator('#export').click();await page.waitForFunction(()=>document.querySelector('#wbWorkspace').hidden);
assert.equal(await page.locator('[data-sci-workspace="wb"] [data-wb-label-level="upper"]').count(),4);
assert.equal(await page.locator('[data-sci-workspace="wb"] [data-wb-label-level="short"]').count(),8);
console.log('PASS WB hierarchical upper lines and editable short labels, compact aligned tiers and cross-canvas transfer');

await page.locator('#sciQuick [data-quick="wbStudio"]').click();
const [templateDL]=await Promise.all([page.waitForEvent('download'),wbFrame.locator('#saveLabelTemplate').click()]);
const templateBytes=await fs.readFile(await templateDL.path()),labelTemplate=JSON.parse(templateBytes);
assert.equal(labelTemplate.lanes,4);assert.equal(labelTemplate.upperGroups,'Control | 1-1\nOGD/R | 2-4');
assert.equal(labelTemplate.groups,'− | 1-1\n− | 2-2\nshNC | 3-3\nshFOSL1 | 4-4');
assert(!templateBytes.toString().includes('base64,'));
await page.locator('#wbWorkspaceClose').click();
const templatePage=await context.newPage();
templatePage.on('pageerror',e=>errors.push(e.message));templatePage.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url())});
await templatePage.goto(local('wb.html'));await templatePage.locator('#files').setInputFiles(files.slice(0,2));await templatePage.locator('#preview image').nth(1).waitFor({state:'attached'});
await templatePage.locator('details:has(#groupTemplate) summary').click();
await templatePage.locator('#loadLabelTemplate').setInputFiles({name:'WB-label-template.json',mimeType:'application/json',buffer:templateBytes});
await templatePage.locator('#labelTemplateStatus').filter({hasText:'已读取 4 泳道模板'}).waitFor();
assert.equal(await templatePage.locator('#upperGroups').inputValue(),'');
await templatePage.locator('#lanes').fill('3');await templatePage.locator('#applyLabelTemplateAll').click();assert.equal(await templatePage.locator('#upperGroups').inputValue(),'');
await templatePage.locator('#lanes').fill('4');
templatePage.once('dialog',d=>d.accept());await templatePage.locator('#applyLabelTemplateAll').click();
assert.equal(await templatePage.locator('#upperGroups').inputValue(),labelTemplate.upperGroups);
await templatePage.locator('#fileList .file').first().click();assert.equal(await templatePage.locator('#groups').inputValue(),labelTemplate.groups);
await templatePage.close();
console.log('PASS reusable WB label-only JSON template: independent workspace load, no image bytes, lane mismatch guard and batch hierarchical application');





const quick=page.locator('#sciQuick');
assert((await quick.locator('button').count())>=8,'desktop may add optional quick actions without removing core workflow');
assert.equal(await quick.locator('[data-quick="assayMatrix"]').isVisible(),true);
assert.equal(await page.locator('#sciQuick [data-quick="sciTools"]').isEnabled(),true);
await quick.locator('[data-quick="sciTools"]').click();
assert.equal(await page.locator('#mSci').isVisible(),true);
await page.locator('#sciClose').click();
await page.locator('[data-a="lgEn"]').evaluate(e=>e.click());
assert.equal(await quick.locator('[data-quick="sciTools"] [lang="en"]').isVisible(),true);
assert.equal(await quick.locator('[data-quick="sciTools"] [lang="zh-CN"]').isVisible(),false);
await page.locator('[data-a="lgZh"]').evaluate(e=>e.click());
assert.equal(await quick.locator('[data-quick="sciTools"] [lang="zh-CN"]').isVisible(),true);
await page.setViewportSize({width:1024,height:768});
assert(await page.locator('#mView').evaluate(e=>e.getBoundingClientRect().width>250&&e.getBoundingClientRect().height>300));
await quick.locator('[data-quick="assayMatrix"]').click();
assert.equal(await page.locator('#assayMatrixDialog').isVisible(),true);
await page.locator('#assayMatrixClose').click();
for(const workspace of ['wb.html','matrix.html']){
  await page.goto(local(workspace));
  await page.setViewportSize({width:1280,height:800});
  assert.equal(await page.locator('main').isVisible(),true);
  assert.equal(await page.locator('header b').evaluate(e=>getComputedStyle(e).fontSize),'16px');
  await page.setViewportSize({width:600,height:800});
  const dimensions=await page.evaluate(()=>({w:document.documentElement.scrollWidth,v:innerWidth}));
  assert(dimensions.w<=dimensions.v+2,workspace+' horizontal overflow '+JSON.stringify(dimensions));
}
assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
console.log('PASS Stage 5.1/5.2 offline UI palette, bilingual shortcut delegation and responsive workspaces');

}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
