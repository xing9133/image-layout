const {chromium}=require((()=>{try{return require.resolve('playwright')}catch{return require.resolve('../build-cache/desktop-test/node_modules/playwright')}})());
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),net=require('node:net'),{spawn}=require('node:child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p}
async function until(fn,ms=90000){const end=Date.now()+ms;let last;while(Date.now()<end){try{const x=await fn();if(x)return x}catch(e){last=e}await sleep(250)}throw last||Error('Timed out')}
(async()=>{
 const exe=path.resolve(process.argv[2]),folder=path.resolve(process.argv[3]),names=['PKM2.tif','β-actin.tif'];
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'figure-wb-')),p=await port();
 const app=spawn(exe,[],{cwd:dir,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:path.join(dir,'profile'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+p},windowsHide:true,stdio:'ignore'});
 let browser;
 try{
  await until(async()=>{if(app.exitCode!==null)throw Error('EXE exited '+app.exitCode);return (await fetch('http://127.0.0.1:'+p+'/json/version',{signal:AbortSignal.timeout(2000)})).ok});
  browser=await chromium.connectOverCDP('http://127.0.0.1:'+p);const page=await until(()=>browser.contexts()[0].pages().find(x=>x.url().startsWith('https://tauri.localhost')));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const name of names){const bytes=(await fs.readFile(path.join(folder,name))).toString('base64');await page.evaluate(async({name,bytes})=>{const raw=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0));await readFile(new File([raw],name,{type:'image/tiff'}),1)},{name,bytes})}
  await page.waitForFunction(()=>root?.querySelectorAll('image[data-sci-source]').length===2);
  const imported=await page.evaluate(async()=>Promise.all([...root.querySelectorAll('image[data-sci-source]')].map(async i=>({name:sciOriginals.get(i.getAttribute('data-sci-source'))?.name,pixels:await fgNat(i)}))));
  assert(imported.every(x=>x.pixels[0]===963&&x.pixels[1]===772),JSON.stringify(imported));
  await page.evaluate(()=>setSel([...root.querySelectorAll('image[data-sci-source]')]));
  await page.locator('[data-sr-tab="wb"]').click();await page.locator('[data-sr-panel="wb"] [data-sr-action="fgBc"]').click();
  for(const [key,value] of [['kx','50'],['ky','50'],['kw','800'],['kh','600']])await page.locator('#mFg section[data-p="bcrop"] [data-g="'+key+'"]').fill(value);
  await page.locator('#mFg section[data-p="bcrop"] [data-a="fgBcGo"]').click();
  assert.equal(await page.evaluate(()=>[...root.querySelectorAll('image[data-sci-source]')].filter(i=>!!fgCk(i)).length),2);
  await page.evaluate(()=>setSel([[...root.querySelectorAll('image[data-sci-source]')][0]]));
  await page.locator('[data-sr-panel="wb"] [data-sr-action="fgWb"]').click();
  for(const [key,value] of [['wbn','3'],['wbp','PKM2'],['wbm','58 kDa'],['wbs','−,−,+'],['wbg','验收测试 | 1-3']])await page.locator('#mFg section[data-p="wb"] [data-g="'+key+'"]').fill(value);
  await page.locator('#mFg section[data-p="wb"] [data-a="fgWbGo"]').click();
  const panel=page.locator('[data-sci-wb-panel="1"]');assert.equal(await panel.count(),1);
  assert.equal(await panel.locator('image').count(),1);assert.equal(await panel.locator('[data-sci-wb-annotation]').count(),7);
  assert((await panel.textContent()).includes('PKM2'));
  await page.locator('#mFg section[data-p="wb"] [data-g="wbm"]').fill('60 kDa');await page.locator('#mFg section[data-p="wb"] [data-a="fgWbGo"]').click();
  assert.equal(await panel.count(),1);assert((await panel.textContent()).includes('60 kDa'));
  const screenshot=path.join(dir,'wb-main-canvas.png');await page.screenshot({path:screenshot});
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);const project=JSON.parse(await fs.readFile(await download.path(),'utf8'));
  assert.equal(project.sources.length,2);for(const name of names){const src=project.sources.find(s=>s.name===name);assert(src);assert.deepEqual(Buffer.from(src.data.split(',')[1],'base64'),await fs.readFile(path.join(folder,name)))}
  await page.locator('[data-a="new"]').evaluate(e=>e.click());const chooser=page.waitForEvent('filechooser');await page.locator('[data-a="sciOpenProject"]').evaluate(e=>e.click());await (await chooser).setFiles({name:'wb.figure.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});await page.waitForFunction(()=>!!root?.querySelector('[data-sci-wb-panel="1"]'));
  assert((await page.locator('[data-sci-wb-panel="1"]').textContent()).includes('60 kDa'));
  assert.deepEqual(errors,[]);console.log(JSON.stringify({imported,batchCrop:true,editableWbPanel:true,projectReload:true,originalBytesPreserved:true,screenshot,errors}));
 }finally{if(browser)await browser.close().catch(()=>{});app.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
