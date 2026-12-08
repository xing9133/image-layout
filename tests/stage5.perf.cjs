// Record reproducible offline startup measurements; no fabricated speed/memory thresholds.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),{performance}=require('node:perf_hooks'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});const samples=[];
 try{
  for(let i=0;i<5;i++){
   const context=await browser.newContext({offline:true,viewport:{width:1280,height:800}});
   try{
    const page=await context.newPage(),requests=[],errors=[];
    page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});page.on('pageerror',e=>errors.push(e.message));
    const t=performance.now();
    await page.goto(pathToFileURL(path.resolve('启动科研组图工作站.html')).href);
    await page.waitForURL('**/system/app.html');
    await page.locator('#sciQuick').waitFor({state:'visible'});
    const toolbarReadyMs=performance.now()-t;
    const welcome=page.locator('#mWn[open]');
    if(await welcome.isVisible())await page.locator('#mWnOk').click();
    await page.locator('#sciQuick [data-quick="wbStudio"]').waitFor({state:'visible'});
    assert.equal(await page.locator('#wbFrame').getAttribute('src'),null);
    assert.equal(await page.locator('#assayMatrixFrame').getAttribute('src'),null);
    const navigation=await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {domContentLoadedMs:n.domContentLoadedEventEnd,loadMs:n.loadEventEnd,jsHeapBytes:performance.memory?.usedJSHeapSize??null}});
    const wb=performance.now();await page.locator('#sciQuick [data-quick="wbStudio"]').click();await page.frameLocator('#wbFrame').locator('#files').waitFor({state:'attached'});const wbFirstOpenMs=performance.now()-wb;
    await page.locator('#wbWorkspaceClose').click();
    const matrix=performance.now();await page.locator('#sciQuick [data-quick="assayMatrix"]').click();await page.frameLocator('#assayMatrixFrame').locator('#template').waitFor({state:'visible'});const matrixFirstOpenMs=performance.now()-matrix;
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
    samples.push({toolbarReadyMs,wbFirstOpenMs,matrixFirstOpenMs,...navigation});
   }finally{await context.close()}
  }
  const med=k=>samples.map(s=>s[k]).sort((a,b)=>a-b)[2];
  const result={environment:{platform:process.platform,arch:process.arch,chromium:browser.version(),freshContexts:true,channel:process.env.BROWSER_CHANNEL||'bundled-chromium'},notes:'Fresh browser contexts, not fresh OS process or disk cache. JS heap is an optional browser estimate, not process memory. Hosted-runner measurements, not a physical PC cold-start benchmark.',samples,median:{toolbarReadyMs:med('toolbarReadyMs'),wbFirstOpenMs:med('wbFirstOpenMs'),matrixFirstOpenMs:med('matrixFirstOpenMs')}};
  console.log('PERFORMANCE_BASELINE '+JSON.stringify(result));if(process.env.PERF_REPORT)fs.writeFileSync(process.env.PERF_REPORT,JSON.stringify(result,null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
