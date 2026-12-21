// Independent synthetic fixture for geometry, layers and export. No scientific findings.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  const page=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try {
    await page.goto((process.env.TEST_URL||'http://127.0.0.1:8765')+'/app.html');
    await page.waitForFunction(()=>typeof root!=='undefined'&&root&&typeof sciSelectable==='function');
    const ids=await page.evaluate(()=>{
      ctx=root;setPage(0,0,180/U,140/U);
      const a=mk('g',{id:uid('panel'),'data-sci-workspace':'wb'},root),b=mk('g',{id:uid('panel'),'data-sci-workspace':'matrix'},root),c=mk('g',{id:uid('panel'),'data-sci-workspace':'matrix'},root);
      mk('rect',{x:10/U,y:10/U,width:40/U,height:20/U,fill:'#777'},a);
      const tile=document.createElement('canvas');tile.width=tile.height=8;const g=tile.getContext('2d');g.fillStyle='#5287c3';g.fillRect(0,0,8,8);const img=mk('image',{id:uid('image'),x:70/U,y:10/U,width:30/U,height:30/U,href:tile.toDataURL()},b);
      mk('rect',{x:10/U,y:60/U,width:60/U,height:15/U,fill:'#333','data-matrix-vector':'1'},c);
      for(const [i,e] of [a,b,c].entries()){xns('inkscape');setA(e,'inkscape:label','Stage58 panel '+i)}
      setSel([a,b,c]);commit();return [a.id,b.id,c.id,img.id];
    });
    const box=()=>page.evaluate(ids=>ids.slice(0,3).map(id=>{const b=bbox(byId(id));return {x:b.x*U,y:b.y*U,w:b.w*U,h:b.h*U}}),ids);
    const original=await box();
    await page.evaluate(()=>{fgOpen('grid');$('mFgU').value='mm';Gf.in.checked=false;Gf.go.value='sel';Gf.gc.value=2;Gf.gx.value=2;Gf.gy.value=3;Gf.gs.value='h';Gf.gv.value=20;fgRef()});
    const planned=await page.evaluate(()=>FG.pv.map(p=>({x:p.b.x*U,y:p.b.y*U,w:p.b.w*U,h:p.b.h*U})));
    assert.deepEqual(await box(),original);
    await page.evaluate(()=>A.fgGridGo());
    const applied=await box();for(let i=0;i<3;i++)for(const k of ['x','y','w','h'])assert(Math.abs(applied[i][k]-planned[i][k])<.03,JSON.stringify({applied,planned}));
    await page.evaluate(()=>A.undo());
    const undone=await box();for(let i=0;i<3;i++)for(const k of ['x','y','w','h'])assert(Math.abs(undone[i][k]-original[i][k])<.03);
    await page.evaluate(()=>{Gf.gx.value=-2;fgRef()});assert.equal(await page.evaluate(()=>FG.pv),null);
    await page.locator('#mFgX').click();
    console.log('PASS mixed grid preview equals application, undo and negative gap refusal');
    await page.evaluate(ids=>{ctx=root;setSel(ids.slice(0,3).map(byId));A.sciTools?.();if(!$('mSci').open)$('mSci').showModal();document.querySelector('[data-sci-tab="objects"]').click()},ids);
    await page.locator('#sciObjQuery').fill('Stage58 panel');
    assert.equal(await page.locator('#sciObjRows tr').count(),3);
    const row=i=>page.locator('#sciObjRows tr[data-object-id="'+ids[i]+'"]');
    await row(0).getByRole('button',{name:'Lock',exact:true}).click();
    await row(1).getByRole('button',{name:'Hide',exact:true}).click();
    await page.locator('#sciObjSelectShown').click();
    assert.deepEqual(await page.evaluate(()=>sel.map(e=>e.id)),[ids[2]]);
    await row(0).getByRole('button',{name:'Unlock',exact:true}).click();
    await row(1).getByRole('button',{name:'Show',exact:true}).click();
    await page.locator('#sciObjClear').click();
    await row(0).getByRole('checkbox').check();await row(2).getByRole('checkbox').check();
    assert.deepEqual(await page.evaluate(()=>sel.map(e=>e.id)),[ids[0],ids[2]]);
    await page.locator('#sciObjCanvas').click();
    assert.equal(await page.evaluate(()=>$('mSci').open),false);
    const inherited=await page.evaluate(id=>{const e=byId(id);xns('sodipodi');setA(e,'sodipodi:insensitive','true');setSel([e]);const locked=sel.length;e.removeAttributeNS(NS.sodipodi,'insensitive');setSt(e,'display','none');setSel([e]);const hidden=sel.length;setSt(e,'display',null);commit();return {locked,hidden}},ids[0]);
    assert.deepEqual(inherited,{locked:0,hidden:0});
    console.log('PASS object filtering, lock/hide, bulk selection, independent checkboxes and canvas return');
    const limits=await page.evaluate(()=>{const ok=sciRasterDimensions(300);const bad=sciRasterDimensions(100000);return {ok,bad}});
    assert(limits.ok.w>0&&limits.ok.h>0);assert.equal(limits.bad,null);
    const get=async action=>{const [d]=await Promise.all([page.waitForEvent('download'),page.evaluate(action)]);return fs.readFile(await d.path())};
    const png=await get(()=>A.p300());assert.equal(png.readUInt32BE(16),limits.ok.w);assert.equal(png.readUInt32BE(20),limits.ok.h);
    const tiff=await get(()=>A.tz300());assert.equal(tiff.readUInt16LE(0),0x4949);
    const tag=n=>{const o=tiff.readUInt32LE(4),count=tiff.readUInt16LE(o);for(let i=0;i<count;i++){const p=o+2+12*i;if(tiff.readUInt16LE(p)===n)return tiff.readUInt32LE(p+8)}};
    assert.equal(tag(256),limits.ok.w);assert.equal(tag(257),limits.ok.h);assert.equal(tag(259),32773);
    assert.deepEqual(await page.evaluate(()=>[sciRasterBusy,sciTiffBusy]),[false,false]);
    console.log('PASS PNG dimensions, lossless TIFF metadata, allocation limits and export cleanup');
    assert.deepEqual(errors,[]);console.log('PASS no browser JavaScript errors');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
