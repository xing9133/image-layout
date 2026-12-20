const {chromium}=require('playwright'),fs=require('node:fs/promises'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const fixture=await fs.readFile(process.argv[2]);
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1400,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(bytes=>{window.__TAURI_INTERNALS__={invoke:async name=>{if(name!=='read_clipboard_emf')throw Error(name);return bytes}}},Array.from(fixture));
  await page.goto(pathToFileURL(path.resolve('app.html')).href);
  await page.locator('#pastePrismVector').click();await page.waitForFunction(()=>!prismPasteBusy&&root.querySelector('[data-prism-vector]'));
  const counts=await page.evaluate(()=>({text:root.querySelectorAll('text').length,paths:root.querySelectorAll('path').length,images:root.querySelectorAll('image').length}));
  assert(counts.text>0&&counts.paths>0);assert.equal(counts.images,0);
  await page.locator('#ungroupPrismVector').click();assert(await page.evaluate(()=>sel.some(e=>e.localName==='text')));
  const text=page.locator('text[data-sci-source^="prism-"]').filter({hasText:/^Vector$/}).first();
  const box=await text.boundingBox();await page.mouse.dblclick(box.x+box.width/2,box.y+box.height/2);const editor=page.locator('#mView .ed[contenteditable="true"]');await editor.fill('Control edited');await editor.press('Escape');
  assert.equal(await page.locator('text').filter({hasText:/^Control edited$/}).count(),1);
  assert.equal(await page.locator('text').filter({hasText:/^Control edited$/}).getAttribute('data-emf-positioned'),null);
  const download=page.waitForEvent('download');await page.locator('[data-quick="sciSaveProject"]').click();
  const project=JSON.parse(await fs.readFile(await (await download).path(),'utf8'));assert(project.svg.includes('Control edited'));assert(project.sources.some(s=>s.name.endsWith('.emf')&&Buffer.from(s.data.split(',')[1],'base64').equals(fixture)));
  const before=await page.evaluate(()=>root.querySelectorAll('text').length);
  await page.evaluate(()=>{const d=new DataTransfer();d.setData('text/plain','<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><text x="1" y="12">SVG priority</text></svg>');d.items.add(new File([new Uint8Array([1])],'fallback.png',{type:'image/png'}));window.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,cancelable:true}))});
  assert.equal(await page.evaluate(()=>root.querySelectorAll('text').length),before+1);assert.equal(await page.locator('text').filter({hasText:'SVG priority'}).count(),1);
  assert.deepEqual(errors,[]);await page.screenshot({path:'build-cache/prism-editable-canvas.png'});
  console.log('PASS Prism vector import, ungroup, real text editing, original EMF preservation and SVG-before-bitmap paste',counts);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
