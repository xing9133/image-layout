const {chromium}=require((()=>{try{return require.resolve('playwright')}catch{return require.resolve('../build-cache/desktop-test/node_modules/playwright')}})());
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const net=require('node:net');
const {spawn}=require('node:child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p}
async function until(fn,ms=90000){const end=Date.now()+ms;let last;while(Date.now()<end){try{const x=await fn();if(x)return x}catch(e){last=e}await sleep(250)}throw last||Error('Timed out')}
(async()=>{
 const exe=path.resolve(process.argv[2]);const dir=await fs.mkdtemp(path.join(os.tmpdir(),'figure-accept-'));const p=await port();
 const app=spawn(exe,[],{cwd:dir,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:path.join(dir,'profile'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+p},windowsHide:true,stdio:'ignore'});
 let browser;
 try{
  await until(async()=>{if(app.exitCode!==null)throw Error('EXE exited '+app.exitCode);return (await fetch('http://127.0.0.1:'+p+'/json/version',{signal:AbortSignal.timeout(2000)})).ok});
  browser=await chromium.connectOverCDP('http://127.0.0.1:'+p);
  const page=await until(()=>browser.contexts()[0].pages().find(x=>x.url().startsWith('https://tauri.localhost')));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.evaluate(()=>{
   const c=document.createElement('canvas');c.width=32;c.height=32;const g=c.getContext('2d');
   const imgs=[0,1].map(k=>{g.fillStyle='#000';g.fillRect(0,0,32,32);g.fillStyle=k?'#999':'#ccc';g.fillRect(k?12:4,8,12,12);return c.toDataURL('image/png')});
   const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="60" viewBox="0 0 100 60">'+imgs.map((u,i)=>`<image id="channel${i}" x="${i*40}" y="0" width="32" height="32" href="${u}"/>`).join('')+'</svg>';
   load(svg,'accept.svg');
  });
  await page.waitForFunction(()=>document.querySelectorAll('#mView image[id^="channel"]').length===2);
  await page.locator('[data-sr-tab="if"]').click();
  assert(await page.locator('[data-sr-action="fgChan"]').isVisible());
  await page.evaluate(()=>setSel([root.querySelector('#channel0')]));
  await page.locator('[data-sr-panel="if"] [data-sr-action="cropI"]').click();
  assert.equal(await page.evaluate(()=>tool),'crop');
  await page.evaluate(()=>setTool('sel'));
  await page.locator('[data-sr-panel="if"] [data-sr-action="fgScale"]').click();
  assert.equal(await page.locator('#mFg section[data-p="scale"]').isVisible(),true);
  await page.locator('#mFgCd').evaluate(e=>e.open=true);
  await page.locator('#mFg section[data-p="scale"] [data-g="px"]').fill('1');
  await page.locator('#mFg section[data-p="scale"] [data-a="fgCalGo"]').click();
  await page.locator('#mFg section[data-p="scale"] [data-a="fgBarGo"]').click();
  assert(await page.evaluate(()=>!!root.querySelector('[data-figkit="bar"]')));
  await page.evaluate(()=>setSel([root.querySelector('#channel0'),root.querySelector('#channel1')]));
  await page.locator('[data-sr-panel="if"] [data-sr-action="fgBc"]').click();
  for(const [key,value] of [['kx','0'],['ky','0'],['kw','24'],['kh','24']])await page.locator('#mFg section[data-p="bcrop"] [data-g="'+key+'"]').fill(value);
  await page.locator('#mFg section[data-p="bcrop"] [data-a="fgBcGo"]').click();
  assert.equal(await page.evaluate(()=>[0,1].filter(i=>!!fgCk(root.querySelector('#channel'+i))).length),2);
  for(const [id,color,expected] of [['channel0','#ff00ff','#ff00ff'],['channel1','#ffff00','#ffff00']]){
   await page.evaluate(id=>setSel([root.querySelector('#'+id)]),id);
   await page.locator('[data-sr-action="fgChan"]').click();
   await page.locator('[data-g="tc"]').fill(color);
   if(id==='channel0'){
    await page.locator('#mFg section[data-p="chan"] details.fgx').evaluate(e=>e.open=true);
    await page.locator('#mFg section[data-p="chan"] [data-g="t0"]').fill('30');
    await page.locator('#mFg section[data-p="chan"] [data-g="t1"]').fill('200');
   }
   await page.locator('[data-a="fgTintGo"]').click();
   assert.equal(await page.evaluate(id=>lvOf(root.querySelector('#'+id)).c,id),expected);
  }
  await page.evaluate(()=>setSel([root.querySelector('#channel0'),root.querySelector('#channel1')]));
  await page.evaluate(()=>$('mFg').hidden=true);
  await page.locator('[data-sr-action="fgMergeGo"]').click();
  await page.waitForFunction(()=>!!root.querySelector('[data-figkit="merge"]'));
  const merged=await page.evaluate(()=>root.querySelector('[data-figkit="merge"]').outerHTML);
  assert(merged.includes('channel0')||merged.includes('image'));
  assert(merged.includes('#ff00ff')&&merged.includes('#ffff00'),'Merge must use applied custom pseudocolors');
  assert(merged.includes('#ff00ff 30 200'),'Merge must keep the source display range');
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-a="sciSaveProject"]').evaluate(e=>e.click())]);
  const project=JSON.parse(await fs.readFile(await download.path(),'utf8'));
  assert.equal(project.format,'svguest-figure-project');
  assert(project.svg.includes('channel0')&&project.svg.includes('channel1'));
  await page.locator('[data-a="new"]').evaluate(e=>e.click());
  const chooser=page.waitForEvent('filechooser');
  await page.locator('[data-a="sciOpenProject"]').evaluate(e=>e.click());
  await (await chooser).setFiles({name:'accept.figure.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await page.waitForFunction(()=>!!root?.querySelector('#channel0'));
  assert.deepEqual(await page.evaluate(()=>[0,1].map(i=>lvOf(root.querySelector('#channel'+i)).c)),['#ff00ff','#ffff00']);
  assert.deepEqual(await page.evaluate(()=>{const v=lvOf(root.querySelector('#channel0'));return [v.lo,v.hi]}),[30,200]);
  assert(await page.evaluate(()=>!!root.querySelector('[data-figkit="merge"]')));
  assert(await page.evaluate(()=>!!root.querySelector('[data-figkit="bar"]')));
  assert.equal(await page.evaluate(()=>[0,1].filter(i=>!!fgCk(root.querySelector('#channel'+i))).length),2);
  const report={exe,webview:browser.version(),pseudoColors:['#ff00ff','#ffff00'],roiTool:true,batchRoi:true,scaleBar:true,merge:true,projectReload:true,errors};
  await fs.writeFile(path.join(dir,'report.json'),JSON.stringify(report,null,2));
  assert.deepEqual(errors,[]);console.log(JSON.stringify(report));
 }finally{if(browser)await browser.close().catch(()=>{});app.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
