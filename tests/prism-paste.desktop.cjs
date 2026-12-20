// Read the user's current EMF clipboard without replacing it. Compare to a locally captured fixture.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {emfToSvg}=require('../emf-vector.js');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const expected=await fs.readFile(process.argv[3]),folder=await fs.mkdtemp(path.join(os.tmpdir(),'Prism vector test '));
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const proc=spawn(path.resolve(process.argv[2]),[],{windowsHide:true,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:path.join(folder,'profile'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+port+' --disable-background-networking'},stdio:'ignore'});
 let browser;
 try{
  for(let n=0;n<120;n++){try{const r=await fetch(`http://127.0.0.1:${port}/json/version`);if(r.ok)break}catch{}await pause(250)}
  browser=await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const context=browser.contexts()[0];let page;
  for(let n=0;n<80;n++){page=context.pages().find(p=>p.url().startsWith('https://tauri.localhost'));if(page)break;await pause(250)}
  assert(page,'Main window did not load');const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.locator('#pastePrismVector').waitFor();
  const actual=await page.evaluate(()=>window.__TAURI_INTERNALS__.invoke('read_clipboard_emf'));
  assert(actual?.length,'Clipboard no longer contains EMF; copy the Prism chart again');
  assert(emfToSvg(actual)===emfToSvg(expected),'Clipboard chart differs from the locally captured fixture');
  await page.locator('#pastePrismVector').click();await page.waitForFunction(()=>!prismPasteBusy&&!!root.querySelector('[data-prism-vector]'));
  assert.equal(await page.evaluate(()=>root.querySelectorAll('image').length),0);
  const count=await page.evaluate(()=>root.querySelectorAll('text').length);assert(count>0);
  await page.keyboard.press('Control+z');await page.waitForFunction(()=>!root.querySelector('[data-prism-vector]'));
  await page.locator('#mView').click({position:{x:10,y:10}});await page.keyboard.press('Control+v');
  await page.waitForFunction(()=>!prismPasteBusy&&!!root.querySelector('[data-prism-vector]'));
  assert.equal(await page.evaluate(()=>root.querySelectorAll('text').length),count);
  await page.locator('#ungroupPrismVector').click();assert(await page.evaluate(()=>sel.some(e=>e.localName==='text')));
  const text=page.locator('text[data-sci-source^="prism-"]').filter({hasText:/^Vector$/}).first();const box=await text.boundingBox();await page.mouse.dblclick(box.x+box.width/2,box.y+box.height/2);
  const editor=page.locator('#mView .ed[contenteditable="true"]');await editor.fill('Control edited');await editor.press('Escape');
  assert.equal(await page.locator('text').filter({hasText:/^Control edited$/}).count(),1);
  const downloadDir=path.join(folder,'downloads');await fs.mkdir(downloadDir);const cdp=await browser.newBrowserCDPSession();await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir});
  await page.locator('[data-quick="sciSaveProject"]').click();let project;
  for(let n=0;n<100;n++){const name=(await fs.readdir(downloadDir)).find(n=>n.endsWith('.figure.json'));if(name){try{project=JSON.parse(await fs.readFile(path.join(downloadDir,name),'utf8'));break}catch{}}await pause(100)}
  assert(project&&project.svg.includes('Control edited'));assert(project.sources.some(s=>Buffer.from(s.data.split(',')[1],'base64').equals(Buffer.from(actual))));
  await page.evaluate(doc=>load(doc.svg,'reopened.svg'),project);assert.equal(await page.locator('text').filter({hasText:/^Control edited$/}).count(),1);
  assert.deepEqual(errors,[]);await fs.mkdir('desktop-report',{recursive:true});await page.screenshot({path:'desktop-report/prism-editable.png'});
  const result={nativeClipboardBytes:actual.length,editableTextCount:count,bitmapCount:0,buttonPaste:true,ctrlVPaste:true,ungroup:true,textEdit:true,originalEmfSaved:true,reopened:true};
  await fs.writeFile('desktop-report/prism-paste-report.json',JSON.stringify(result,null,2));console.log('PASS native Prism vector paste',JSON.stringify(result));
 }finally{if(browser)await browser.close().catch(()=>{});try{execFileSync('taskkill',['/PID',String(proc.pid),'/T','/F'],{stdio:'ignore'})}catch{}}
})().catch(e=>{console.error(e);process.exitCode=1});
