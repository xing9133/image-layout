const {chromium}=require((()=>{try{return require.resolve('playwright')}catch{return require.resolve('../build-cache/desktop-test/node_modules/playwright')}})());
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),net=require('node:net'),{spawn}=require('node:child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p}
async function until(fn,ms=90000){const end=Date.now()+ms;let last;while(Date.now()<end){try{const x=await fn();if(x)return x}catch(e){last=e}await sleep(250)}throw last||Error('Timed out')}
(async()=>{
 const exe=path.resolve(process.argv[2]),folder=path.resolve(process.argv[3]);
 const all=(await fs.readdir(folder)).filter(n=>n.toLowerCase().endsWith('.tif'));
 const names=['_c1已用2027国自然.tif','_c2已用2027国自然.tif'].map(s=>all.find(n=>n.endsWith(s)));
 assert(names.every(Boolean),'Missing c1 or c2 TIFF');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'figure-real-')),p=await port();
 const app=spawn(exe,[],{cwd:dir,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:path.join(dir,'profile'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+p},windowsHide:true,stdio:'ignore'});
 let browser;
 try{
  await until(async()=>{if(app.exitCode!==null)throw Error('EXE exited '+app.exitCode);return (await fetch('http://127.0.0.1:'+p+'/json/version',{signal:AbortSignal.timeout(2000)})).ok});
  browser=await chromium.connectOverCDP('http://127.0.0.1:'+p);const page=await until(()=>browser.contexts()[0].pages().find(x=>x.url().startsWith('https://tauri.localhost')));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const name of names){const bytes=(await fs.readFile(path.join(folder,name))).toString('base64');await page.evaluate(async({name,bytes})=>{const raw=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0));await readFile(new File([raw],name,{type:'image/tiff'}),1)},{name,bytes})}
  await page.waitForFunction(()=>root?.querySelectorAll('image[data-sci-source]').length===2);
  const imported=await page.evaluate(async()=>Promise.all([...root.querySelectorAll('image[data-sci-source]')].map(async i=>({source:sciOriginals.get(i.getAttribute('data-sci-source'))?.name,pixels:await fgNat(i),href:i.href.baseVal.slice(0,30)}))));
  assert(imported.every(x=>x.pixels[0]===1024&&x.pixels[1]===1024),JSON.stringify(imported));
  await page.evaluate(()=>setSel([...root.querySelectorAll('image[data-sci-source]')]));
  await page.locator('[data-sr-tab="if"]').click();await page.locator('[data-sr-panel="if"] [data-sr-action="fgMergeGo"]').click();
  await page.waitForFunction(()=>!!root.querySelector('[data-figkit="merge"]'));
  const merge=await page.evaluate(()=>({html:root.querySelector('[data-figkit="merge"]').outerHTML.slice(0,900),sources:[...root.querySelector('[data-figkit="merge"]').querySelectorAll('image')].map(i=>i.getAttribute('data-figkit-ch'))}));
  assert(merge.sources.every(s=>s.endsWith(' original-rgb')),'Already-colored TIFF channels must retain their RGB in direct Merge');
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);
  const project=JSON.parse(await fs.readFile(await download.path(),'utf8'));
  assert.equal(project.format,'svguest-figure-project');
  assert.equal(project.sources.length,2);
  for(const name of names){const src=project.sources.find(s=>s.name===name);assert(src,'Original missing from Figure project: '+name);assert.deepEqual(Buffer.from(src.data.split(',')[1],'base64'),await fs.readFile(path.join(folder,name)))}
  const report={names,imported,mergeSources:merge.sources,originalBytesPreserved:true,errors};assert.deepEqual(errors,[]);console.log(JSON.stringify(report));
 }finally{if(browser)await browser.close().catch(()=>{});app.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
