// End-to-end demonstration, NOT a biological experiment. Public images and synthetic bar chart.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const dir='/tmp/complex-figure',out=path.join(dir,'output'),url='http://127.0.0.1:8765';
const sha=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const guide=path.join(out,'guide');await fs.mkdir(guide,{recursive:true});
 const read=async(name,type)=>({name,mimeType:type,buffer:await fs.readFile(path.join(dir,name))});
 const wbFile=await read('Western_blot_example.tif','image/tiff'),brain=await read('Brain_IBA1.jpg','image/jpeg'),ihc=await read('CD68_IHC.jpg','image/jpeg'),flow=await read('Flow_CD45.png','image/png'),meta=JSON.parse(await fs.readFile(path.join(dir,'microscopy.json'),'utf8'));
 const channels=await Promise.all(meta.names.map(n=>read(n,'image/tiff')));
 // Fully editable demonstration bar chart; no significance or biological claims.
 const barSvg='<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><g font-family="Arial" font-size="10" fill="#222"><text x="120" y="15" text-anchor="middle">Synthetic example values</text><path d="M36 25V128H224" fill="none" stroke="#222" stroke-width="1.2"/>'+[0,1,2,3].map((n)=>'<text x="30" y="'+(131-n*30)+'" text-anchor="end">'+n+'</text><path d="M32 '+(128-n*30)+'H36" stroke="#222"/>').join('')+[1.2,2.1,1.65].map((v,i)=>{const x=55+i*58,y=128-v*30;return '<rect x="'+x+'" y="'+y+'" width="31" height="'+(128-y)+'" fill="'+['#8f99a6','#5685b3','#c28a72'][i]+'" stroke="#333"/><path d="M'+(x+15.5)+' '+(y-7)+'v14m-6 -14h12m-12 14h12" stroke="#333" fill="none"/><text x="'+(x+15.5)+'" y="142" text-anchor="middle">Demo '+(i+1)+'</text>'}).join('')+'<text x="12" y="80" transform="rotate(-90 12 80)" text-anchor="middle">Illustrative units</text></g></svg>';
 const bar={name:'Demo_bars.svg',mimeType:'image/svg+xml',buffer:Buffer.from(barSvg)};
 const browser=await chromium.launch({headless:true}),context=await browser.newContext({acceptDownloads:true,viewport:{width:1700,height:1200}}),page=await context.newPage(),errors=[];
 const report={status:'in_progress',checks:[],notes:'Independent public samples and synthetic bar chart. Not a scientific result. No actual scale calibration supplied.'};
 page.on('pageerror',e=>errors.push(e.message));const pass=x=>{report.checks.push(x);console.log('PASS '+x)};
 const save=async(p,action,name)=>{const [d]=await Promise.all([p.waitForEvent('download',{timeout:120000}),action()]);const b=await fs.readFile(await d.path());if(name)await fs.writeFile(path.join(out,name),b);return b};
 const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
 async function build(template,cols,files,letter,width,ratio='1'){
  await p.goto(url+'/matrix.html');await p.locator('#template').selectOption(template);await p.locator('#rows').fill('Public');await p.locator('#cols').fill(cols.join('\n'));await p.locator('#build').click();
  await p.locator('#width').fill(String(width));await p.locator('#ratio').selectOption(ratio);await p.locator('#letter').fill(letter);await p.locator('#hideRowLabels').check();
  await p.locator('#files').setInputFiles(files);await p.waitForFunction(n=>document.querySelectorAll('#assets>div').length===n&&!document.querySelector('#fill').disabled,files.length);await p.locator('#fill').click();
 }
 const saveMatrix=()=>save(p,()=>p.locator('#save').click());
 const roi=async(q)=>{for(const [k,v]of Object.entries(q))await p.locator('#roi'+k.toUpperCase()).fill(String(v))};
 const imported=[];
 async function addMatrix(bytes,tag){
  await page.locator('[data-a="assayMatrix"]').first().evaluate(e=>e.click());const f=page.frameLocator('#assayMatrixFrame');
  await f.locator('#load').setInputFiles({name:tag+'.json',mimeType:'application/json',buffer:bytes});const expected=JSON.parse(bytes).settings.letter;await f.locator('#letter').evaluate((e,letter)=>{if(e.value===letter&&!e.disabled)return;return new Promise((resolve,reject)=>{const start=Date.now(),timer=setInterval(()=>{if(e.value===letter&&!e.disabled){clearInterval(timer);resolve()}else if(Date.now()-start>30000){clearInterval(timer);reject(Error('Matrix load did not finish: '+letter))}},40)})},expected);await f.locator('#preview svg').waitFor({state:'attached'});
  await f.locator('#export').click();await page.waitForFunction(()=>!document.querySelector('#assayMatrixDialog').open);
  const id=await page.evaluate(()=>[...root.querySelectorAll('[data-sci-workspace="matrix"]')].at(-1).id);assert(!imported.includes(id));imported.push(id);return id;
 }
 try{
  await page.goto(url+'/app.html');await page.locator('[data-a="wbStudio"]').first().evaluate(e=>e.click());const wb=page.frameLocator('#wbFrame');
  await wb.locator('#files').setInputFiles(wbFile);await wb.locator('#preview image').waitFor({state:'attached'});
  await wb.locator('#fixedW').fill('420');await wb.locator('#fixedH').fill('75');await wb.locator('#cropMode').selectOption('fixed');
  await wb.locator('#cx').fill('630');await wb.locator('#cx').dispatchEvent('change');
  await wb.locator('#lanes').fill('6');await wb.locator('#groups').fill('Lanes 1-2 | 1-2\nLanes 3-4 | 3-4\nLanes 5-6 | 5-6');
  await wb.locator('#figWidth').fill('100');await wb.locator('#gap').fill('3');await wb.locator('#labelPlacement').selectOption('side');
  for(let i=0;i<3;i++){if(i)await wb.locator('#duplicateCrop').click();await wb.locator('#protein').fill('ROI '+(i+1));await wb.locator('#cy').fill(String([95,175,280][i]));await wb.locator('#cy').dispatchEvent('change')}
  page.once('dialog',d=>d.accept());await wb.locator('#sharedHeader').check();await wb.locator('#preview svg[data-wb-shared-header="1"]').waitFor();
  await page.screenshot({path:path.join(guide,'01_wb_workspace.png'),animations:'disabled'});
  await wb.locator('#export').click();await page.waitForFunction(()=>document.querySelector('#wbWorkspace').hidden&&root.querySelectorAll('image[data-sci-source^="wb-"]').length===3);
  const A=await page.evaluate(()=>root.querySelector('[data-sci-workspace="wb"]').id);pass('A: three fixed WB crops from visible signal rows, shared lane labels and linked borders');
  await build('prism',['Demo statistics'],[bar],'B',65,'1.5');const B=await addMatrix(await saveMatrix(),'bar');pass('B: editable vector bars, error bars and axis text');
  await build('if',['DNA','Microtubules','Actin','Merge'],channels,'C',180,'1');
  await p.locator('#blueCol').selectOption('DNA');await p.locator('#greenCol').selectOption('Microtubules');await p.locator('#redCol').selectOption('Actin');await p.locator('#mergeCol').selectOption('Merge');
  for(const [i,n]of ['blue','green','red'].entries())await p.locator('#'+n+'Range').fill(meta.ranges[i].join(','));
  await p.locator('#registered').check();await p.locator('#mergeBatch').click();await p.waitForFunction(()=>document.querySelectorAll('#preview image[data-sci-recipe]').length===4&&!document.querySelector('#mergeBatch').disabled);
  const boxes=()=>p.locator('#preview svg').evaluate(svg=>[...svg.querySelectorAll('clipPath rect')].map(e=>({x:+e.getAttribute('x'),y:+e.getAttribute('y'),w:+e.getAttribute('width'),h:+e.getAttribute('height')})));
  await p.locator('#gap').fill('1.5');await p.locator('#headerGap').fill('1');const compact=await boxes();assert.equal(compact.length,4);
  for(let i=1;i<4;i++)assert(Math.abs(compact[i].x-compact[i-1].x-compact[i-1].w-1.5)<.01);
  await p.locator('#headerGap').fill('');const legacy=await boxes();assert(legacy[0].y>compact[0].y+8);await p.locator('#headerGap').fill('1');
  assert((await p.locator('#preview svg').boundingBox()).width>850,'wide matrix preview should use available screen space');
  await p.screenshot({path:path.join(guide,'02_fluorescence_matrix.png'),animations:'disabled'});
  const C=await addMatrix(await saveMatrix(),'fluorescence');pass('C: real 16-bit merge, adjustable horizontal gap and compact header');
  await build('if',['Brain IBA1'],[brain],'D',85,'1.5');await p.locator('#editCell').selectOption(JSON.stringify(['Public','Brain IBA1']));await roi({x:700,y:400,w:1200,h:1000});await p.locator('#applyRoi').click();
  const D=await addMatrix(await saveMatrix(),'brain');pass('D: real brain tissue cropped ROI');
  await build('ihc',['CD68 overview','Detail (crop)'],[ihc],'F',170,'1.3333333333');await p.locator('#editCell').selectOption(JSON.stringify(['Public','CD68 overview']));await roi({x:400,y:350,w:600,h:500});await p.locator('#insetTarget').selectOption(JSON.stringify(['Public','Detail (crop)']));await p.locator('#makeInset').click();await p.locator('#preview [data-matrix-inset-of]').waitFor({state:'attached'});
  await p.screenshot({path:path.join(guide,'03_ihc_inset.png'),animations:'disabled'});
  const E=await addMatrix(await saveMatrix(),'ihc');pass('F: real CD68 overview, linked crop and connectors');
  await build('flow',['CD45 / SSC'],[flow],'E',85,'1.5');const F=await addMatrix(await saveMatrix(),'flow');pass('E: actual public flow cytometry raster plot');
  const ids=[A,B,C,D,E,F];
  // Arrange using the application's actual main-canvas transformation/commit API.
  const layout=await page.evaluate(ids=>{
    const groups=ids.map(id=>root.querySelector('[id="'+id+'"]')),mm=1/U;
    const move=(e,x,y,w)=>{const b=bbox(e),s=w*mm/b.w;applyM(T(x*mm-b.x,y*mm-b.y).multiply(about(S(s),b.x,b.y)),[e]);return bbox(e)};
    const a=move(groups[0],5,10,100),b=move(groups[1],112,10,63),y2=(Math.max(a.y+a.h,b.y+b.h)*U)+5;
    const c=move(groups[2],5,y2,170),y3=(c.y+c.h)*U+5;
    const d=move(groups[3],5,y3,80),f=move(groups[5],95,y3,80),y4=Math.max(d.y+d.h,f.y+f.h)*U+5;
    const e=move(groups[4],5,y4,170),end=(e.y+e.h)*U+8;
    // A is the WB workspace (no native letter); label it and clearly identify the figure as a test.
    const top=mk('text',{x:5*mm,y:5*mm,'font-size':3*mm,'font-family':'Arial','font-weight':'bold',fill:'#222'},root,'SOFTWARE TEST ONLY | independent public samples + synthetic statistics');
    mk('text',{x:5*mm,y:9*mm,'font-size':3.5*mm,'font-family':'Arial','font-weight':'bold',fill:'#111'},root,'A');
    setPage(0,0,180*mm,end*mm);ctx=root;setSel([]);why='Complex Figure arrangement';commit();
    const boxes=groups.map(g=>{const b=bbox(g);return {id:g.id,x:b.x*U,y:b.y*U,w:b.w*U,h:b.h*U}});
    return {width:vb.w*U,height:vb.h*U,boxes,images:root.querySelectorAll('image').length,vector:root.querySelectorAll('[data-matrix-vector]').length,frames:root.querySelectorAll('[data-figkit="frame"]').length};
  },ids);
  assert.equal(layout.images,11);assert.equal(layout.vector,1);assert.equal(layout.frames,3);
  for(let i=0;i<layout.boxes.length;i++)for(let j=i+1;j<layout.boxes.length;j++){const a=layout.boxes[i],b=layout.boxes[j];assert(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)<.02||Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)<.02,JSON.stringify({a,b}))}
  report.layout=layout;pass('Six panels on one real editor canvas; 11 image placements, 1 vector plot, no panel overlap');
  // Exercise the actual precise-layout controls on two complete neighbouring groups.
  const geom=()=>page.evaluate(ids=>ids.map(id=>{const e=byId(id),b=bbox(e);return {x:b.x*U,y:b.y*U,w:b.w*U,h:b.h*U,images:[...e.querySelectorAll('image')].map(n=>{const m=ctm(n);return {w:n.getAttribute('width'),h:n.getAttribute('height'),ratio:Math.hypot(m.a,m.b)/Math.hypot(m.c,m.d),angle:(m.a*m.c+m.b*m.d)/(Math.hypot(m.a,m.b)*Math.hypot(m.c,m.d))}}),clips:[...e.querySelectorAll('[clip-path]')].map(n=>n.getAttribute('clip-path')),sources:[...e.querySelectorAll('[data-sci-source]')].map(n=>n.getAttribute('data-sci-source'))}}),[D,F]);
  const initial=await geom();
  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));const set=(id,v)=>{$(id).value=v;$(id).dispatchEvent(new Event('input',{bubbles:true}))};set('sciLayoutMode','row');set('sciLayoutOrder','doc');set('sciLayoutSize','keep');set('sciLayoutGX','2');$('sciLayoutCenter').checked=false;$('sciLayoutCenter').dispatchEvent(new Event('input',{bubbles:true}));},[D,F]);
  await page.locator('#sciLayoutApply').evaluate(e=>e.click());
  const spaced=await geom();assert(Math.abs(spaced[1].x-spaced[0].x-spaced[0].w-2)<.025,JSON.stringify(spaced));assert(Math.abs(spaced[0].y-spaced[1].y)<.025);
  for(let i=0;i<2;i++){assert.deepEqual(spaced[i].clips,initial[i].clips);assert.deepEqual(spaced[i].sources,initial[i].sources);assert(Math.abs(spaced[i].w-initial[i].w)<.025)}
  await page.evaluate(()=>view.focus());await page.keyboard.press('Control+z');const restored=await geom();
  for(let i=0;i<2;i++)for(const k of ['x','y','w','h'])assert(Math.abs(restored[i][k]-initial[i][k])<.025);
  await page.keyboard.press('Control+Shift+z');const redone=await geom();assert(Math.abs(redone[1].x-redone[0].x-redone[0].w-2)<.025);
  await page.keyboard.press('Control+z');await page.keyboard.press('Escape');
  pass('Main-canvas exact 2 mm horizontal spacing, source preservation, undo and redo');
  for(const [action,axis,size] of [['fgGapH','x','w'],['fgGapV','y','h']]){
    await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));view.focus()},[D,F]);
    const before=await geom();await page.locator('[data-a="'+action+'"]').evaluate(e=>e.click());
    const after=await geom(),sorted=after.slice().sort((a,b)=>a[axis]-b[axis]);
    assert(Math.abs(sorted[1][axis]-sorted[0][axis]-sorted[0][size]-2)<.025);
    for(let i=0;i<2;i++){assert.deepEqual(after[i].clips,before[i].clips);assert.deepEqual(after[i].sources,before[i].sources);for(const k of ['w','h'])assert(Math.abs(after[i][k]-before[i][k])<.025)}
    await page.evaluate(()=>view.focus());await page.keyboard.press('Control+z');const back=await geom();for(let i=0;i<2;i++)for(const k of ['x','y','w','h'])assert(Math.abs(back[i][k]-before[i][k])<.025);
  }
  pass('Quick horizontal and vertical 2 mm panel spacing, source preservation and undo');

  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));view.focus()},[D,F]);
  // Isolated temporary vector panels in a separate group: real pointer equal-gap drag.
  const gapFixture=await page.evaluate(()=>{const g=mk('g',{id:uid('g')},root),u=1/(Z*k),p=toU([view.clientWidth*.25,view.clientHeight*.25]);const ids=[0,100,220].map(x=>mk('rect',{id:uid('rect'),x:p.x+x*u,y:p.y,width:60*u,height:40*u,fill:'#777'},g).id);ctx=g;setSel([byId(ids[1])]);commit();return {g:g.id,ids}});
  const gapState=()=>page.evaluate(ids=>ids.map(id=>{const b=bbox(byId(id));return {x:b.x,w:b.w,y:b.y,h:b.h}}),gapFixture.ids);
  const moveGap=async(ctrl)=>{const b=await page.locator('#mHud [data-h="mv"]').boundingBox();assert(b);const x=b.x+b.width/2,y=b.y+b.height/2;if(ctrl)await page.keyboard.down('Control');try{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+8,y,{steps:8});const labels=await page.locator('#mHud [data-layout-gap]').count();await page.mouse.up();return labels}finally{if(ctrl)await page.keyboard.up('Control')}};
  const gb=await gapState();const labels=await moveGap(false);const ga=await gapState();
  assert(Math.abs((ga[1].x-ga[0].x-ga[0].w)-(ga[2].x-ga[1].x-ga[1].w))<.001,'equal gap snap');assert(labels>=2);assert.equal(await page.locator('#mHud [data-layout-gap]').count(),0);
  await page.keyboard.press('Control+z');await page.evaluate(({g,ids})=>{ctx=byId(g);setSel([byId(ids[1])]);view.focus()},gapFixture);
  await moveGap(true);const gc=await gapState();assert(Math.abs((gc[1].x-gc[0].x-gc[0].w)-(gc[2].x-gc[1].x-gc[1].w))>.001,'Ctrl bypasses equal gap snap');
  await page.evaluate(({g})=>{byId(g).remove();ctx=root;setSel([]);commit()},gapFixture);
  pass('Real pointer equal gap snap, live indicators, cleanup and Ctrl bypass');
  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));view.focus()},[D,F]);
  for(const [action,axis,arrange] of [['fgMatchW','w',false],['fgMatchH','h',false],['fgMatchRow','h',true],['fgMatchColumn','w',true]]){
    await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));view.focus()},[D,F]);
    const before=await geom();await page.locator('[data-a="'+action+'"]').evaluate(e=>e.click());const after=await geom();
    assert(Math.abs(after[0][axis]-after[1][axis])<.025,action+' equal dimensions '+JSON.stringify({before,after}));
    for(let i=0;i<2;i++){assert.equal(after[i].images.length,before[i].images.length);for(let j=0;j<before[i].images.length;j++){const a=after[i].images[j],b=before[i].images[j];assert.equal(a.w,b.w);assert.equal(a.h,b.h);assert(Math.abs(a.ratio-b.ratio)<.00001,action+' image transform aspect ratio');assert(Math.abs(a.angle-b.angle)<.00001,action+' image transform shear')}const drift=Math.abs((after[i].w/after[i].h)/(before[i].w/before[i].h)-1);assert(drift<.005,action+' decorated panel bounds relative drift '+JSON.stringify({drift,before:before[i],after:after[i]}));assert.deepEqual(after[i].clips,before[i].clips);assert.deepEqual(after[i].sources,before[i].sources)}
    if(arrange){const p=axis==='h'?'x':'y',q=axis==='h'?'y':'x',w=axis==='h'?'w':'h',sorted=after.slice().sort((a,b)=>a[p]-b[p]);assert(Math.abs(sorted[1][p]-sorted[0][p]-sorted[0][w]-2)<.025,action+' gap');assert(Math.abs(sorted[0][q]-sorted[1][q])<.025,action+' alignment')}
    await page.evaluate(()=>view.focus());await page.keyboard.press('Control+z');const back=await geom();for(let i=0;i<2;i++)for(const k of ['x','y','w','h'])assert(Math.abs(back[i][k]-before[i][k])<.025,action+' undo');
    await page.keyboard.press('Control+Shift+z');const redo=await geom();for(let i=0;i<2;i++)for(const k of ['x','y','w','h'])assert(Math.abs(redo[i][k]-after[i][k])<.025,action+' redo');
    await page.keyboard.press('Control+z');
  }
  pass('Four quick proportional sizing and arrangement commands: aspect ratio, sources, clips, exact gap and undo redo');
  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));view.focus()},[D,F]);
  const calibrationFixture=await page.evaluate(id=>{const i=byId(id).querySelector('image'),old=i.getAttribute(FGC),n=fgAsp(i),oldId=i.getAttribute('id');if(!oldId)i.setAttribute('id',uid('calSource'));i.setAttribute(FGC,fgS([n[0],n[1],.5,.5,'um']));const g=mk('g',{id:uid('bar'),[FGK]:'bar',[FGF]:'url(#'+i.id+')',[FGB]:'1 um h 2',[FGP]:'br 0 0'},root);mk('rect',{id:uid('rect'),fill:'#fff'},g);FG.v++;fgGo(g,1);commit();return {id:g.id,image:i.getAttribute('id'),old,oldId}},F);
  const calState=()=>page.evaluate(({id,image:sourceId})=>{const g=byId(id),i=byId(sourceId);return {width:+g.querySelector('rect').getAttribute('width'),expected:fgPer(i,g.parentNode,'h'),cal:g.getAttribute(FGB),source:i.getAttribute(FGC)}},calibrationFixture);
  const calBefore=await calState();
  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));view.focus()},[D,F]);
  await page.locator('[data-a="fgMatchH"]').evaluate(e=>e.click());
  const calAfter=await calState();assert(Math.abs(calAfter.width-calAfter.expected)<.001);assert.equal(calAfter.cal,calBefore.cal);assert.equal(calAfter.source,calBefore.source);
  await page.evaluate(()=>view.focus());await page.keyboard.press('Control+z');const calUndo=await calState();assert(Math.abs(calUndo.width-calBefore.width)<.001);
  await page.evaluate(({id,image:sourceId,old,oldId})=>{byId(id).remove();const i=byId(sourceId);old===null?i.removeAttribute(FGC):i.setAttribute(FGC,old);if(oldId===null)i.removeAttribute('id');FG.v++;commit()},calibrationFixture);
  pass('Quick panel sizing preserves linked scale bar physical calibration and undo');
  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));view.focus()},[D,F]);
  const previewBefore=await geom();
  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));fgOpen('grid');Gf.in.checked=false;Gf.gc.value=2;Gf.gx.value=2;Gf.gy.value=2;Gf.gs.value='h';fgRef()},[D,F]);
  const preview=await page.evaluate(()=>({count:FG.pv?.length||0,boxes:FG.pv?.map(p=>p.b)}));assert.equal(preview.count,2);assert(preview.boxes.every(b=>b&&b.w>0&&b.h>0));
  assert.deepEqual(await geom(),previewBefore,'grid preview must not modify source geometry');
  await page.locator('#mFgX').click();assert.equal(await page.evaluate(()=>!!FG.pv),false,'closing clears layout preview');
  assert.deepEqual(await geom(),previewBefore,'closing preview preserves geometry');
  pass('Existing grid live preview and cancel preserve real panel geometry and source data');
  // Also verify the same precomputed preview against actual placement of all six real/mixed panels.
  const allGeometry=()=>page.evaluate(ids=>ids.map(id=>{const e=byId(id),b=bbox(e);return {x:b.x*U,y:b.y*U,w:b.w*U,h:b.h*U,hrefs:[...e.querySelectorAll('image')].map(i=>i.href.baseVal.length),clips:[...e.querySelectorAll('[clip-path]')].map(i=>i.getAttribute('clip-path'))}}),ids);
  const allBefore=await allGeometry();
  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));fgOpen('grid');$('mFgU').value='mm';Gf.in.checked=false;Gf.gc.value=2;Gf.gx.value=2;Gf.gy.value=3;Gf.gs.value='';Gf.go.value='sel';Gf.ga.value='tl';fgRef()},ids);
  const allPreview=await page.evaluate(()=>FG.pv.map(({b})=>({x:b.x*U,y:b.y*U,w:b.w*U,h:b.h*U})));
  assert.equal(allPreview.length,6);assert.deepEqual(await allGeometry(),allBefore);
  await page.evaluate(()=>A.fgGridGo());const allAfter=await allGeometry();
  for(let i=0;i<6;i++){for(const k of ['x','y','w','h'])assert(Math.abs(allAfter[i][k]-allPreview[i][k])<.025,'grid preview '+i+' '+k);assert.deepEqual(allAfter[i].hrefs,allBefore[i].hrefs);assert.deepEqual(allAfter[i].clips,allBefore[i].clips)}
  await page.evaluate(()=>A.undo());const allUndo=await allGeometry();for(let i=0;i<6;i++)for(const k of ['x','y','w','h'])assert(Math.abs(allUndo[i][k]-allBefore[i][k])<.025);
  await page.locator('#mFgX').click();pass('All six mixed public-image/vector panels: grid prediction equals application and undo; image links and crop references preserved');

  await page.evaluate(ids=>{ctx=root;setSel(ids.map(byId));view.focus()},[D,F]);
  const preScale=await geom();
  await page.keyboard.press('Control+t');
  const handle=await page.locator('#mHud [data-h="se"]').boundingBox();assert(handle);
  const span=await page.evaluate(()=>{const a=toS({x:sb.x,y:sb.y}),b=toS({x:sb.x+sb.w,y:sb.y+sb.h});return [b[0]-a[0],b[1]-a[1]]});
  const hx=handle.x+handle.width/2,hy=handle.y+handle.height/2;
  await page.mouse.move(hx,hy);await page.mouse.down();await page.mouse.move(hx+span[0]*.1,hy+span[1]*.1,{steps:12});await page.mouse.up();
  const scaled=await geom();
  for(let i=0;i<2;i++){assert(Math.abs(scaled[i].w/preScale[i].w-1.1)<.02);assert(Math.abs(scaled[i].h/preScale[i].h-1.1)<.02);assert.deepEqual(scaled[i].clips,preScale[i].clips);assert.deepEqual(scaled[i].sources,preScale[i].sources)}
  await page.keyboard.press('Control+z');const unscaled=await geom();
  for(let i=0;i<2;i++)for(const k of ['x','y','w','h'])assert(Math.abs(unscaled[i][k]-preScale[i][k])<.025);
  await page.keyboard.press('Escape');
  pass('Real brain fluorescence and flow panels: pointer proportional scaling, source preservation and undo');

  // Synthetic significance label: exercise actual pointer handles, not direct geometry mutation.
  await page.evaluate(id=>{ctx=root;setSel([byId(id)]);view.focus()},B);
  page.once('dialog',d=>d.accept('**'));
  await page.locator('[data-a="fgSigAdd"]').first().evaluate(e=>e.click());
  const sigId=await page.evaluate(()=>sel[0].id);
  const sigState=()=>page.evaluate(id=>{const g=byId(id),a=fgSigGeo(g),t=g.querySelector('text');return {...a,x:Number(t.getAttribute('x')),font:getComputedStyle(t).fontSize,label:t.textContent}},sigId);
  const dragSig=async(h,dx,dy)=>{const b=await page.locator('#mHud [data-h="'+h+'"]').boundingBox();assert(b,h);const x=b.x+b.width/2,y=b.y+b.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:12});await page.mouse.up()};
  const sig0=await sigState();assert.equal(sig0.label,'**');
  await dragSig('sigL',-18,0);const sig1=await sigState();assert(sig1.l<sig0.l);assert.equal(sig1.r,sig0.r);assert.equal(sig1.font,sig0.font);assert(Math.abs(sig1.x-(sig1.l+sig1.r)/2)<.001);
  await dragSig('sigR',18,0);const sig2=await sigState();assert(sig2.r>sig1.r);assert.equal(sig2.l,sig1.l);assert.equal(sig2.font,sig0.font);
  await dragSig('sigH',0,-15);const sig3=await sigState();assert(sig3.y<sig2.y);assert.equal(sig3.b,sig2.b);assert.equal(sig3.font,sig0.font);
  await page.keyboard.press('Control+z');assert.deepEqual(await sigState(),sig2);
  await page.keyboard.press('Control+Shift+z');assert.deepEqual(await sigState(),sig3);
  await page.evaluate(id=>{ctx=root;setSel([byId(id)]);view.focus()},sigId);
  const sigBox=()=>page.evaluate(id=>{const b=bbox(byId(id));return {x:b.x,y:b.y,w:b.w,h:b.h}},sigId);
  const pos0=await sigBox();await dragSig('mv',24,12);const pos1=await sigBox();assert(pos1.x>pos0.x);assert(pos1.y>pos0.y);assert(Math.abs(pos1.w-pos0.w)<.001);assert(Math.abs(pos1.h-pos0.h)<.001);
  await page.keyboard.press('Control+z');const posUndo=await sigBox();assert(Math.abs(posUndo.x-pos0.x)<.001);
  await page.keyboard.press('Control+Shift+z');assert(Math.abs((await sigBox()).x-pos1.x)<.001);
  await page.evaluate(()=>setSel([]));
  const labelPoint=await page.evaluate(id=>{const t=byId(id).querySelector('text'),b=t.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}},sigId);
  await page.mouse.dblclick(labelPoint.x,labelPoint.y);
  await page.waitForFunction(()=>ed&&ed.t.closest('[data-sci-significance]')&&document.activeElement===ed.d);await page.keyboard.insertText('P = 0.012');await page.keyboard.press('Enter');
  assert.equal((await sigState()).label,'P = 0.012');
  assert.equal((await sigState()).font,sig0.font);
  const sigSvg=await page.evaluate(()=>svgText());assert(sigSvg.includes('P = 0.012'));assert(sigSvg.includes('data-sci-significance'));
  pass('Significance bracket: real pointer whole drag, undo redo, double click label edit and vector SVG');
  // Keep the annotation in the project and verify Ctrl multi-selection with a real pointer.
  await page.evaluate(id=>{ctx=root;setSel([byId(id)]);view.focus()},sigId);
  const other=await page.evaluate(id=>{const b=bbox(byId(id));const e=mk('rect',{id:uid('rect'),x:b.x+b.w+4/U,y:b.y,width:3/U,height:3/U,fill:'#555'},root);commit();return e.id},sigId);
  const otherPoint=await page.evaluate(id=>{const b=byId(id).getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}},other);
  await page.keyboard.down('Control');await page.mouse.click(otherPoint.x,otherPoint.y);await page.keyboard.up('Control');
  assert.deepEqual(await page.evaluate(()=>sel.map(e=>e.id).sort()),[sigId,other].sort());
  const pair=()=>page.evaluate(ids=>ids.map(id=>{const b=bbox(byId(id));return {x:b.x,y:b.y,w:b.w,h:b.h}}),[sigId,other]);
  const pair0=await pair();await dragSig('mv',16,10);const pair1=await pair();
  assert(pair1[0].x>pair0[0].x);assert(Math.abs((pair1[0].x-pair0[0].x)-(pair1[1].x-pair0[1].x))<.001);assert(Math.abs((pair1[0].y-pair0[0].y)-(pair1[1].y-pair0[1].y))<.001);
  await page.keyboard.press('Control+z');
  await page.evaluate(id=>{byId(id).remove();setSel([]);commit()},other);
  await page.evaluate(id=>{ctx=root;setSel([byId(id)]);A.fgSigDuplicate()},sigId);
  const duplicate=await page.evaluate(()=>sel[0].id);assert.notEqual(duplicate,sigId);
  await page.evaluate(ids=>{setSel(ids.map(byId));A.fgSigStack();A.fgSigStyle()},[sigId,duplicate]);
  const stacked=await page.evaluate(ids=>ids.map(id=>{const b=bbox(byId(id));return {x:b.x,y:b.y,w:b.w,h:b.h}}),[sigId,duplicate]);
  const gapMm=await page.evaluate(()=>2/U);assert(Math.max(stacked[1].y-stacked[0].y-stacked[0].h,stacked[0].y-stacked[1].y-stacked[1].h)>=gapMm-.001,'stacked brackets must retain 2 mm clearance');
  const styleState=()=>page.evaluate(ids=>ids.map(id=>{const g=byId(id);return [g.querySelector('path').getAttribute('style'),g.querySelector('text').getAttribute('style')]}),[sigId,duplicate]);
  const beforeStyle=await styleState();
  await page.locator('dialog [data-k="font"]').evaluate(e=>{e.value='18';e.dispatchEvent(new Event('input',{bubbles:true}))});
  assert.notDeepEqual(await styleState(),beforeStyle);
  await page.locator('dialog [data-cancel]').click();assert.deepEqual(await styleState(),beforeStyle);
  await page.evaluate(()=>A.fgSigStyle());
  await page.locator('dialog [data-k="font"]').evaluate(e=>{e.value='18';e.dispatchEvent(new Event('input',{bubbles:true}))});
  await page.locator('dialog [data-ok]').click();assert.notDeepEqual(await styleState(),beforeStyle);
  await page.keyboard.press('Control+z');assert.deepEqual(await styleState(),beforeStyle);
  await page.evaluate(id=>{byId(id).remove();setSel([]);commit()},duplicate);
  pass('Significance UX: duplicate, arrange, batch style preview, cancel, apply and undo');
  const snapCheck=await page.evaluate(id=>{const g=byId(id),a=fgSigGeo(g),m=ctm(g),q=m.transformPoint({x:a.l,y:a.b}),p=g.parentNode,inv=ctm(p).inverse(),c=inv.transformPoint(q),w=fgL(p,2),h=fgL(p,8),e=mk('rect',{id:uid('rect'),x:c.x-w/2,y:c.y+fgL(p,2),width:w,height:h,fill:'#555'},p);try{const dx=fgL(g,.2),actual=fgSigSnap(g,a.l+dx,a.b);return {actual,expected:a.l,offset:dx}}finally{e.remove()}},sigId);
  assert(Math.abs(snapCheck.actual-snapCheck.expected)<.001,'nearby vector bar center must attract endpoint');
  await page.evaluate(id=>{ctx=root;setSel([byId(id)]);view.focus()},sigId);
  const alt0=await sigState();
  await page.keyboard.down('Alt');try{await dragSig('sigL',-12,0)}finally{await page.keyboard.up('Alt')}
  const alt1=await sigState();assert(alt1.l<alt0.l);assert.equal(alt1.r,alt0.r);
  await page.keyboard.press('Control+z');assert.deepEqual(await sigState(),alt0);
  pass('Significance UX: 2 mm clearance, vector bar center snap and Alt pointer drag');

  const savedSig=await sigState();
  pass('Significance bracket: Ctrl multi-select and real pointer batch translation');
  pass('Significance bracket: real pointer endpoint and height handles, centred label, protected font, undo and redo');

  const project=await save(page,()=>page.locator('[data-a="sciSaveProject"]').first().evaluate(e=>e.click()),'Complex_Figure.figure.json'),doc=JSON.parse(project);
  assert.equal(doc.untrackedImageCount,0);for(const f of [wbFile,brain,ihc,flow,bar,...channels])assert(doc.sources.some(s=>s.sha256===sha(f.buffer)),f.name);
  const svg=await page.evaluate(()=>svgText());await fs.writeFile(path.join(out,'Complex_Figure.svg'),svg);
  const png=await save(page,()=>page.locator('[data-a="p300"]').first().evaluate(e=>e.click()),'Complex_Figure_300dpi.png');assert.equal(png.readUInt32BE(16),Math.round(layout.width/25.4*300));assert.equal(png.readUInt32BE(20),Math.round(layout.height/25.4*300));
  const tiff=await save(page,()=>page.locator('[data-a="t600"]').first().evaluate(e=>e.click()),'Complex_Figure_600dpi.tiff');assert.equal(tiff.readUInt16LE(0),0x4949);const off=tiff.readUInt32LE(4),tags=new Map();for(let i=0;i<tiff.readUInt16LE(off);i++){const p=off+2+i*12;tags.set(tiff.readUInt16LE(p),tiff.readUInt32LE(p+8))}assert.equal(tags.get(256),Math.round(layout.width/25.4*600));assert.equal(tags.get(257),Math.round(layout.height/25.4*600));assert.equal(tiff.readUInt32LE(tags.get(282))/tiff.readUInt32LE(tags.get(282)+4),600);
  report.exports={png:{width:png.readUInt32BE(16),height:png.readUInt32BE(20),bytes:png.length},tiff:{width:tags.get(256),height:tags.get(257),bytes:tiff.length},svg:Buffer.byteLength(svg),project:project.length};
  // Independent TIFF parser/PackBits decoder: compare every decoded RGB byte.
  function inspectTiff(buf){assert.equal(buf.readUInt16LE(0),0x4949);assert.equal(buf.readUInt16LE(2),42);const off=buf.readUInt32LE(4),m=new Map();for(let i=0;i<buf.readUInt16LE(off);i++){const p=off+2+i*12;m.set(buf.readUInt16LE(p),{count:buf.readUInt32LE(p+4),value:buf.readUInt32LE(p+8)})}const v=k=>m.get(k).value,arr=k=>{const q=m.get(k);return q.count===1?[q.value]:Array.from({length:q.count},(_,i)=>buf.readUInt32LE(q.value+4*i))};const offsets=arr(273),counts=arr(279);assert.equal(offsets.length,counts.length);assert(offsets.every((p,i)=>p+counts[i]<=buf.length));for(const k of [282,283])assert.equal(buf.readUInt32LE(v(k))/buf.readUInt32LE(v(k)+4),600);assert.equal(v(277),3);assert.equal(v(296),2);return {w:v(256),h:v(257),rows:v(278),compression:v(259),offsets,counts}}
  const packed=await save(page,()=>page.locator('[data-a="tz600"]').first().evaluate(e=>e.click()),'Complex_Figure_600dpi_PackBits.tiff');
  const raw=inspectTiff(tiff),pack=inspectTiff(packed);
  assert.equal(raw.compression,1);assert.equal(pack.compression,32773);
  assert.equal(pack.w,raw.w);assert.equal(pack.h,raw.h);assert.equal(pack.rows,raw.rows);assert.equal(pack.offsets.length,raw.offsets.length);
  let verified=0;
  for(let i=0;i<pack.offsets.length;i++){
    const src=packed.subarray(pack.offsets[i],pack.offsets[i]+pack.counts[i]),ref=tiff.subarray(raw.offsets[i],raw.offsets[i]+raw.counts[i]),dst=Buffer.alloc(ref.length);
    let j=0,k=0;while(j<src.length){const c=src.readInt8(j++);if(c>=0){const n=c+1;assert(j+n<=src.length&&k+n<=dst.length);src.copy(dst,k,j,j+n);j+=n;k+=n}else if(c!==-128){const n=1-c;assert(j<src.length&&k+n<=dst.length);dst.fill(src[j++],k,k+n);k+=n}}
    assert.equal(k,ref.length);assert.equal(Buffer.compare(dst,ref),0,'Lossless TIFF mismatch in strip '+i);verified+=k;
  }
  assert.equal(verified,raw.w*raw.h*3);
  report.exports.packbits={width:pack.w,height:pack.h,bytes:packed.length,identicalRgbBytes:verified,compression:32773};
  pass('RC2.6 real complex Figure PackBits lossless: '+verified+' RGB bytes match');
  let phys=null;for(let i=8;i+12<=png.length;){const n=png.readUInt32BE(i),tag=png.toString('ascii',i+4,i+8);if(tag==='pHYs'){assert.equal(n,9);phys=[png.readUInt32BE(i+8),png.readUInt32BE(i+12),png[i+16]];break}i+=n+12}
  assert.deepEqual(phys,[Math.round(300/.0254),Math.round(300/.0254),1]);
  const svgCheck=await page.evaluate(x=>{const d=new DOMParser().parseFromString(x,'image/svg+xml'),images=[...d.querySelectorAll('image')],ids=[...d.querySelectorAll('[id]')].map(e=>e.id);return {parseError:!!d.querySelector('parsererror'),images:images.length,embedded:images.every(e=>(e.getAttribute('href')||e.getAttributeNS('http://www.w3.org/1999/xlink','href')||'').startsWith('data:image/')),missingClip:[...d.querySelectorAll('[clip-path]')].filter(e=>{const id=e.getAttribute('clip-path').match(/#([^)]+)/)?.[1];return id&&!d.getElementById(id)}).length,uniqueIds:new Set(ids).size===ids.length}},svg);
  assert.deepEqual(svgCheck,{parseError:false,images:11,embedded:true,missingClip:0,uniqueIds:true});
  pass('RC2.6 PNG physical DPI and standalone SVG embedded images, unique IDs and clip references');

  // Browser recovery must survive a fresh renderer, not merely persist display pixels.
  await page.evaluate(async()=>{await RDB;opts.auto=true;asOk=true;DI='stage59-complex-real';asNow(1);await rdQ});
  const rec=await page.evaluate(async()=>{const r=await rdb('readonly',s=>s.get('stage59-complex-real')),m=rlR().find(x=>x.id==='stage59-complex-real');return {sources:r?.sources?.length,index:!!m,sourceBytes:r?.sources?.reduce((n,s)=>n+s.file.size,0)}});
  assert.equal(rec.sources,doc.sources.length);assert(rec.index);
  await page.reload();await page.waitForFunction(()=>typeof root!=='undefined'&&root&&typeof rdOpen==='function');
  await page.evaluate(async()=>{await rdQ;await rdOpen('stage59-complex-real')});
  await page.waitForFunction(()=>root.querySelectorAll('image').length===11);
  assert.equal(await page.evaluate(()=>root.querySelectorAll('[data-sci-workspace]').length),6);
  assert.deepEqual(await sigState(),savedSig);
  const recoveredProject=JSON.parse(await save(page,()=>page.evaluate(()=>A.sciSaveProject())));
  assert.equal(recoveredProject.untrackedImageCount,0);assert.equal(recoveredProject.sources.length,doc.sources.length);
  for(const expected of doc.sources){const actual=recoveredProject.sources.find(s=>s.id===expected.id);assert(actual,expected.name);for(const k of ['name','mime','modified','sha256','data'])assert.equal(actual[k],expected[k],expected.name+' '+k)}
  report.recovery={linkedOriginals:rec.sources,sourceBytes:rec.sourceBytes,byteIdentical:true,editablePanels:6};
  await page.evaluate(()=>{lgSet('zh');ctx=root;setSel([])});
  await page.screenshot({path:path.join(guide,'04_recovered_editor.png'),animations:'disabled'});
  await page.evaluate(()=>lgSet('en'));
  pass('Stage 5.9 reload recovery preserves all original source bytes, six panels and significance geometry');
  await page.reload();const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('[data-a="sciOpenProject"]').first().evaluate(e=>e.click())]);await chooser.setFiles({name:'Complex_Figure.figure.json',mimeType:'application/json',buffer:project});await page.waitForFunction(()=>root.querySelectorAll('image').length===11);
  assert.equal(await page.evaluate(()=>root.querySelectorAll('[data-sci-workspace]').length),6);assert.deepEqual(errors,[]);
  assert.deepEqual(await sigState(),savedSig);pass('Significance bracket geometry, text and font survive project reopen');
  report.status='success';pass('Editable Figure project, PNG 300 DPI, TIFF 600 DPI, SVG and project reopen');
 }catch(e){report.status='failure';report.failure=String(e.stack||e);await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw e}
 finally{report.errors=errors;await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
