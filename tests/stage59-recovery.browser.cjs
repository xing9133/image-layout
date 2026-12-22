// Stage 5.9: browser recovery preserves source bytes, editable SVG, and explicit deletion.
// Independent synthetic images. These are software test fixtures, not research results.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),{createHash}=require('node:crypto');
const sha=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
 const url=(process.env.TEST_URL||'http://127.0.0.1:8765')+'/app.html';
 const ready=()=>page.waitForFunction(()=>typeof root!=='undefined'&&root&&typeof rdSources==='function');
 await page.goto(url);await ready();
 const welcome=page.locator('#mWn[open]');if(await welcome.isVisible())await page.locator('#mWnOk').click();
 const files=await page.evaluate(async()=>{
  const result=[];for(const [n,mime] of [['recovery-red.png','image/png'],['recovery-blue.jpg','image/jpeg']]){
   const c=document.createElement('canvas');c.width=64;c.height=48;const g=c.getContext('2d');g.fillStyle=n.includes('red')?'#b23a48':'#3758a0';g.fillRect(0,0,64,48);g.fillStyle='#f7f7f7';g.fillRect(12,8,24,18);
   const blob=await new Promise(ok=>c.toBlob(ok,mime,.91)),file=new File([blob],n,{type:mime,lastModified:1700000000000});await placeImg(file);
   const e=sel[0],id=e.getAttribute('data-sci-source');result.push({id,name:n,mime,modified:file.lastModified,bytes:Array.from(new Uint8Array(await file.arrayBuffer()))});
  }
  const t=mk('text',{id:'recovery-text',x:10,y:20,'font-size':14,fill:'#123456'},root);t.textContent='Editable recovery label';commit();
  const second=root.querySelectorAll('image[data-sci-source]')[1];second.setAttribute('data-sci-replaced-from',result[0].id);commit();
  return result
 });
 const expected=files.map(f=>({...f,sha256:sha(Buffer.from(f.bytes))})).sort((a,b)=>a.id.localeCompare(b.id));
 const geometry=()=>page.evaluate(()=>[...root.querySelectorAll('image[data-sci-source]')].map(e=>({id:e.getAttribute('data-sci-source'),href:e.href.baseVal,geometry:['x','y','width','height','transform','data-sci-replaced-from'].map(k=>e.getAttribute(k))})));
 const before=await geometry();
 await page.evaluate(async()=>{await RDB;await rdQ;opts.auto=true;asOk=true;DI='stage59-recovery-A';asNow(1);DI='stage59-recovery-B';asNow(1);await rdQ});
 const snapshots=await page.evaluate(async()=>{const results=[];for(const id of ['stage59-recovery-A','stage59-recovery-B']){const r=await rdb('readonly',s=>s.get(id)),m=rlR().find(x=>x.id===id);results.push({exists:!!r,index:!!m,sourceCount:r?.sources?.length,sourceBytes:r?.sources?.reduce((n,x)=>n+x.file.size,0),bytes:m?.b,svg:r&&await ungz(r.z)})}return results});
 for(const r of snapshots){assert(r.exists&&r.index);assert.equal(r.sourceCount,2);assert(r.bytes>=r.sourceBytes);assert.match(r.svg,/Editable recovery label/)}
 console.log('PASS two distinct queued document saves, source accounting and SVG persistence');
 // Simulate a legacy SVG-only pagehide backup from a previous version; it must not replace the full record.
 await page.evaluate(()=>{const m=rlR().find(x=>x.id==='stage59-recovery-B');localStorage.setItem('sgDocCrash',JSON.stringify({m:{...m,t:m.t+10000},txt:'<svg xmlns="http://www.w3.org/2000/svg"/>',g:[],v:null}))});
 await page.reload();await ready();await page.evaluate(async()=>{await rdQ;await rdOpen('stage59-recovery-B')});
 assert.deepEqual(await geometry(),before);assert.equal(await page.locator('#recovery-text').textContent(),'Editable recovery label');
 const [saved]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>A.sciSaveProject())]);
 const project=JSON.parse(await fs.readFile(await saved.path(),'utf8'));
 assert.equal(project.untrackedImageCount,0);assert.equal(project.sources.length,2);
 for(const e of expected){const s=project.sources.find(s=>s.id===e.id);assert(s,e.id);assert.equal(s.name,e.name);assert.equal(s.mime,e.mime);assert.equal(s.modified,e.modified);assert.equal(s.sha256,e.sha256);assert.deepEqual(Buffer.from(s.data.split(',')[1],'base64'),Buffer.from(e.bytes))}
 assert.equal(await page.evaluate(()=>localStorage.getItem('sgDocCrash')),null);
 console.log('PASS reload, editable SVG, byte-identical original files, metadata, and stale crash-backup protection');
 // An injected failed deletion must not clear the index or claim success.
 await page.evaluate(async()=>{const db=await RDB,orig=db.transaction;window.restoreRecoveryTx=()=>db.transaction=orig;db.transaction=function(store,mode){if(mode==='readwrite')throw Error('injected clear failure');return orig.call(this,store,mode)}});
 page.once('dialog',d=>d.accept());await page.evaluate(()=>rdClr());await page.evaluate(()=>window.restoreRecoveryTx());
 assert(await page.evaluate(()=>rlR().some(x=>x.id==='stage59-recovery-B')));
 // Clear while a save timer and an idle callback may be pending. Keep active canvas intact.
 await page.evaluate(()=>{opts.auto=true;asOk=true;asQ();const e=document.querySelector('#recovery-text');e.textContent='Updated editable label';commit();asQ()});
 page.once('dialog',d=>d.accept());await page.evaluate(()=>rdClr());
 await page.waitForTimeout(2500);
 assert.equal(await page.evaluate(()=>rlR().length),0);assert.deepEqual(await page.evaluate(()=>rdb('readonly',s=>s.getAll())),[]);
 assert.equal(await page.locator('#recovery-text').textContent(),'Updated editable label');
 await page.reload();await ready();await page.evaluate(()=>rdQ);
 assert.equal(await page.evaluate(()=>rlR().length),0);assert.deepEqual(await page.evaluate(()=>rdb('readonly',s=>s.getAll())),[]);
 console.log('PASS failed deletion preserves records; successful clear cancels pending saves and survives reload');
 assert.deepEqual(errors,[]);console.log('PASS no uncaught browser errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
