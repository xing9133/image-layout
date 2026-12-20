// Test the actual compiled EXE, not a normal Chrome page.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),net=require('node:net'),{spawn,execFileSync}=require('node:child_process'),{performance}=require('node:perf_hooks');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function freePort(){const server=net.createServer();await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));const port=server.address().port;await new Promise(r=>server.close(r));return port;}
async function until(f,ms=45000){const end=Date.now()+ms;let last;while(Date.now()<end){try{const r=await f();if(r)return r}catch(e){last=e}await sleep(250)}throw Error('Timed out waiting for desktop: '+(last?.message||''))}
(async()=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'Scientific Figure ')),isolated=path.join(temp,'科研 单文件'),downloads=path.join(temp,'downloads');
 await fs.mkdir(isolated);await fs.mkdir(downloads);
 const exe=path.join(isolated,'ScientificFigure_Portable.exe');await fs.copyFile(path.resolve(process.argv[2]),exe);
 const port=await freePort(),t=performance.now();
 const logdir=path.resolve(process.env.DESKTOP_REPORT_DIR||'desktop-report');await fs.mkdir(logdir,{recursive:true});
 const app=spawn(exe,[],{cwd:isolated,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:path.join(temp,'profile'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+port+' --disable-background-networking'},stdio:['ignore','pipe','pipe'],windowsHide:false});
 const procLog=[];app.stdout.on('data',d=>procLog.push(d.toString()));app.stderr.on('data',d=>procLog.push(d.toString()));app.on('error',e=>procLog.push(String(e)));app.on('exit',(code,signal)=>procLog.push('exit: '+code+' '+signal));
 console.log('EXE pid:',app.pid,'test CDP port:',port);
 let browser;
 try{
  try{
  await until(async()=>{if(app.exitCode!==null)throw Error('EXE exited '+app.exitCode);const r=await fetch('http://127.0.0.1:'+port+'/json/version',{signal:AbortSignal.timeout(2500)});return r.ok},90000);
  }catch(err){
   let diagnostics='';try{diagnostics=execFileSync('powershell.exe',['-NoProfile','-Command',"$ErrorActionPreference='Continue'; whoami /groups; Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'ScientificFigure_Portable.exe','msedgewebview2.exe' } | Select-Object Name,ProcessId,ParentProcessId,CommandLine | Format-List | Out-String"],{encoding:'utf8',timeout:10000})}catch(e){diagnostics=String(e)}
   await fs.writeFile(path.join(logdir,'startup-diagnostic.txt'),JSON.stringify({pid:app.pid,exitCode:app.exitCode,port,error:String(err),procLog},null,2)+'\n'+diagnostics);
   throw err;
  }
  browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);
  const context=browser.contexts()[0];assert(context,'Missing WebView2 context');
  const page=await until(()=>context.pages().find(p=>p.url().startsWith('https://tauri.localhost')));
  const errors=[],remote=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('https://tauri.localhost/'))remote.push(r.url())});
  const quick=page.locator('#sciQuick');await quick.waitFor({state:'visible'});const startupMs=performance.now()-t;
  assert.equal(await page.locator('#wbFrame').getAttribute('src'),null);assert.equal(await page.locator('#assayMatrixFrame').getAttribute('src'),null);
  assert.equal(await page.evaluate(()=>isSecureContext),true);
  const base=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d');g.fillStyle='#aaa';g.fillRect(0,0,128,64);g.fillStyle='#333';g.fillRect(25,20,20,6);return c.toDataURL('image/png').split(',')[1]});
  const bytes=Buffer.from(base,'base64'),file={name:'synthetic-desktop.png',mimeType:'image/png',buffer:bytes};
  await quick.locator('[data-quick="wbStudio"]').click();const wb=page.frameLocator('#wbFrame');
  await wb.locator('#files').setInputFiles(file);await wb.locator('#preview image').waitFor({state:'attached'});
  await wb.locator('#protein').fill('Test protein');await wb.locator('#upperGroups').fill('Control | 1-1\nOGD/R | 2-4');await wb.locator('#groups').fill('− | 1-1\n− | 2-2\nshNC | 3-3\nshFOSL1 | 4-4');
  await wb.locator('#export').click();await page.waitForFunction(()=>document.querySelector('#wbWorkspace').hidden);
  assert.equal(await page.locator('[data-sci-workspace="wb"] [data-wb-label-level="upper"]').count(),2);
  await quick.locator('[data-quick="assayMatrix"]').click();const matrix=page.frameLocator('#assayMatrixFrame');
  const box=page.locator('#assayMatrixDialog'),title=page.locator('#assayMatrixHeader');
  const before=await box.boundingBox(),hb=await title.boundingBox();await page.mouse.move(hb.x+80,hb.y+15);await page.mouse.down();await page.mouse.move(hb.x+98,hb.y-8,{steps:5});await page.mouse.up();const after=await box.boundingBox();assert(after.x>before.x||after.y<before.y,'Matrix must move by dragging its header');
  await page.locator('#assayMatrixMax').click();assert((await box.boundingBox()).width>=after.width);await page.locator('#assayMatrixMax').click();
  await matrix.locator('#template').selectOption('ihc');assert.equal(await matrix.locator('#matrix select').count(),6);await matrix.locator('#template').selectOption('flow');assert.equal(await matrix.locator('#matrix select').count(),3);await matrix.locator('#template').selectOption('if');assert.equal(await matrix.locator('#matrix select').count(),12);
  await page.locator('#assayMatrixMin').click();assert.equal(await box.isVisible(),false);await quick.locator('[data-quick="assayMatrix"]').click();assert.equal(await matrix.locator('#matrix select').count(),12);
  const layout=await matrix.locator('#paramScroll').evaluate(e=>{const r=e.getBoundingClientRect(),b=document.querySelector('#outputSection').getBoundingClientRect();return {scroll:e.scrollHeight>e.clientHeight,outputVisible:b.bottom<=innerHeight,top:r.top,bottom:r.bottom}});assert(layout.scroll&&layout.outputVisible,JSON.stringify(layout));
  console.log('PASS matrix movable, maximize/restore, minimize/reopen, instant preset changes and pinned output');
  await matrix.locator('#rows').fill('Control');await matrix.locator('#cols').fill('Image');await matrix.locator('#build').click();await matrix.locator('#files').setInputFiles(file);await matrix.locator('#fill').click();await matrix.locator('#export').click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-sci-workspace]').length===2&&!document.querySelector('#assayMatrixDialog').open);
  const session=await browser.newBrowserCDPSession();await session.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads,eventsEnabled:true});
  await quick.locator('[data-quick="sciSaveProject"]').click();
  const saved=await until(async()=>{const names=await fs.readdir(downloads);for(const name of names.filter(n=>n.endsWith('.figure.json'))){try{return JSON.parse(await fs.readFile(path.join(downloads,name),'utf8'))}catch(_){}}return null});
  assert.equal(saved.format,'svguest-figure-project');assert.equal(saved.untrackedImageCount,0);
  assert(saved.svg.includes('Test protein')&&saved.svg.includes('shFOSL1'));assert(saved.sources.some(s=>s.id.startsWith('wb-'))&&saved.sources.some(s=>s.id.startsWith('matrix-')));
  for(const src of saved.sources)assert.deepEqual(Buffer.from(src.data.split(',')[1],'base64'),bytes);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  const out=path.resolve(process.env.DESKTOP_REPORT_DIR||'desktop-report');await fs.mkdir(out,{recursive:true});await page.screenshot({path:path.join(out,'desktop-smoke.png')});
  console.log(execFileSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'desktop-native-window.ps1'),'-AppProcessId',String(app.pid)],{encoding:'utf8',timeout:30000}));

  const report={exeBytes:(await fs.stat(exe)).size,startupMs:Math.round(startupMs),embeddedOnly:true,webview:browser.version(),sourceBytesVerified:true,wbAndMatrixTransfer:true,nativeWindowControls:true,matrixWindowControls:true,instantTemplateSwitch:true,compactParameters:true,projectDownload:true,externalPageRequests:remote.length,notes:'Hosted Windows runner; one CDP-enabled test launch; download destination controlled by CDP, not native save-dialog validation.'};await fs.writeFile(path.join(out,'desktop-report.json'),JSON.stringify(report,null,2));console.log('PASS actual WebView2 EXE',JSON.stringify(report));
 }finally{await fs.writeFile(path.join(logdir,'exe-process.log'),procLog.join('\n')).catch(()=>{});if(browser)await browser.close().catch(()=>{});try{execFileSync('taskkill',['/PID',String(app.pid),'/T','/F'],{stdio:'ignore'})}catch(_){}}
})().catch(e=>{console.error(e);process.exitCode=1});
