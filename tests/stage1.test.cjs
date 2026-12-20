// Stage 1 regression checks. Run: node tests/stage1.test.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('app.html','utf8'),wb=fs.readFileSync('wb.html','utf8');
for(const [name,html] of [['app',app],['wb',wb]]) {
  const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  assert(scripts.length>0);
  scripts.forEach((m,i)=>new vm.Script(m[1],{filename:name+'-script-'+i+'.js'}));
  console.log('PASS '+name+' JavaScript syntax');
}
const start=app.indexOf('function sciTiffBytes('),end=app.indexOf('async function exportTiff(',start);
assert(start>0&&end>start);
const encode=vm.runInNewContext(app.slice(start,end)+'\nsciTiffBytes');
for(const dpi of [300,600,1200]){
  const pixels=Uint8ClampedArray.from([255,0,0,255,0,255,0,255,0,0,255,255,255,255,255,255]);
  const b=encode(pixels,2,2,dpi),v=new DataView(b.buffer);
  assert.equal(v.getUint16(0,true),0x4949);assert.equal(v.getUint16(2,true),42);
  const p=v.getUint32(4,true),n=v.getUint16(p,true),tags=new Map();
  for(let i=0;i<n;i++){const a=p+2+i*12;tags.set(v.getUint16(a,true),[v.getUint16(a+2,true),v.getUint32(a+4,true),v.getUint32(a+8,true)])}
  const val=k=>tags.get(k)[2];
  assert.equal(val(256),2);assert.equal(val(257),2);assert.equal(val(259),1);assert.equal(val(262),2);assert.equal(val(277),3);assert.equal(val(279),12);assert.equal(val(296),2);
  assert.equal(v.getUint32(val(282),true)/v.getUint32(val(282)+4,true),dpi);
  assert.equal(v.getUint32(val(283),true)/v.getUint32(val(283)+4,true),dpi);
  assert.deepEqual(Array.from(b.slice(val(273))),[255,0,0,0,255,0,0,0,255,255,255,255]);
  console.log('PASS TIFF RGB pixel bytes and '+dpi+' dpi metadata');
}
assert.throws(()=>encode(new Uint8Array(4),2,2,300));
assert.throws(()=>encode(new Uint8Array(4),1,1,0));
assert.throws(()=>encode(new Uint8Array(4),100000,100000,300));
const begin=wb.indexOf('function sharedHeaderPlan('),finish=wb.indexOf('async function svgText(',begin);
assert(begin>=0&&finish>begin,'WB layout extraction anchors');
const layout=vm.runInNewContext(wb.slice(begin,finish)+'\nmakeSvg()',{
  saveFields(){},panels:[{crop:{x:0,y:0,w:800,h:200},height:22,lanes:4},{crop:{x:0,y:0,w:600,h:300},height:22,lanes:4}],
  $:k=>({value:k==='figWidth'?170:8}),parseRows:()=>[],parseGroups:()=>[]
});
assert.equal(layout.items.length,2);
for(const i of layout.items){assert(Math.abs(i.mw/i.mh-i.p.crop.w/i.p.crop.h)<1e-10);assert(i.mh<=22&&i.mw<=140)}
assert(!wb.includes('preserveAspectRatio="none"'));
console.log('PASS WB aspect ratio and maximum height');
const share=vm.runInNewContext(wb.slice(begin,finish)+'\nsharedHeaderPlan',{lanePositions:(raw,n)=>raw==='invalid'?null:raw?raw.split(',').map(Number):Array.from({length:n},(_,i)=>(i+.5)/n)});
const sharedFixture={p:{laneCenters:''},mw:80,lanes:4,groups:[{label:'Control',start:1,end:2}],upper:[],conditions:[]};
assert.equal(share([sharedFixture,structuredClone(sharedFixture)],true).enabled,true);
assert.equal(share([sharedFixture,{...sharedFixture,mw:81}],true).enabled,false);
assert.equal(share([sharedFixture,{...sharedFixture,p:{laneCenters:'0.1,0.4,0.6,0.9'}}],true).enabled,false);
assert.equal(share([sharedFixture,{...sharedFixture,groups:[{label:'Different',start:1,end:2}]}],true).enabled,false);
assert.equal(share([sharedFixture,sharedFixture],false).enabled,false);
console.log('PASS WB shared header compatibility and opt-in');
assert(app.includes('width.baseVal.value*sx*U'));
assert(app.includes('sc(sciMatrix(t))*U*72/25.4'));
assert(app.includes('getScreenCTM()'));
assert(app.includes('low||unknown?'));
console.log('PASS preflight unit formula source checks');
assert(wb.includes('original:f'));
assert(wb.includes('data:await readData(original)'));
assert(app.includes('sciOriginals.set(sourceId,original)'));
assert(app.includes('data:await sciProjectData(f)'));
console.log('PASS source preservation wiring checks (browser roundtrip tested separately)');

const fa=wb.indexOf('function fixedCrop('),fb=wb.indexOf('function fixedUI(',fa);
const crop=vm.runInNewContext(wb.slice(fa,fb)+'\nfixedCrop');
const plain=o=>JSON.parse(JSON.stringify(o));
assert.deepEqual(plain(crop({w:1000,h:400},800,200,999,999)),{x:200,y:200,w:800,h:200});
assert.deepEqual(plain(crop({w:1000,h:400},800,200,-10,-2)),{x:0,y:0,w:800,h:200});
assert.deepEqual(plain(crop({w:800,h:200},800,200,3,4)),{x:0,y:0,w:800,h:200});
assert.equal(crop({w:799,h:200},800,200,0,0),null);
assert.equal(crop({w:800,h:199},800,200,0,0),null);
assert.equal(crop({w:800,h:200},0,200,0,0),null);
assert.equal(crop({w:800,h:200},20.5,10,0,0),null);
assert.equal(crop({w:800,h:200},20,10,NaN,0),null);
console.log('PASS fixed WB crop boundaries, exact dimensions and oversized template refusal');

const la=wb.indexOf('function lanePositions('),lb=wb.indexOf('function matrixError(',la);
const lanes=vm.runInNewContext(wb.slice(la,lb)+'\nlanePositions');
assert.deepEqual(plain(lanes('',4)),[.125,.375,.625,.875]);
assert.deepEqual(plain(lanes('12,36,62,88',4)),[.12,.36,.62,.88]);
assert.equal(lanes('12,62,36,88',4),null);
assert.equal(lanes('0,36,62,88',4),null);
assert.equal(lanes('12,36,62',4),null);
console.log('PASS manual lane centers and invalid input checks');

const pa=app.indexOf('function sciPackRow('),pb=app.indexOf('let sciTiffBusy=',pa);
const {pack,header}=vm.runInNewContext(app.slice(pa,pb)+'\n({pack:sciPackRow,header:sciTiffStripHeader})');
function unpack(bytes){let o=[];for(let i=0;i<bytes.length;){const n=bytes[i++];if(n<=127){for(let k=0;k<=n;k++)o.push(bytes[i++])}else if(n>=129){const v=bytes[i++];for(let k=0;k<257-n;k++)o.push(v)}}return o}
for(const vals of [[1],[1,1],[1,1,1],Array(300).fill(7),Array.from({length:300},(_,i)=>i%251),[1,2,3,3,3,5,5,6,7]])assert.deepEqual(unpack(pack(Uint8Array.from(vals))),vals);
const h=header(4,3,600,2,[18,9],true),hv=new DataView(h.buffer),ht=new Map();
for(let i=0;i<hv.getUint16(8,true);i++){const k=10+i*12;ht.set(hv.getUint16(k,true),[hv.getUint32(k+4,true),hv.getUint32(k+8,true)])}
assert.equal(ht.get(259)[1],32773);assert.equal(ht.get(273)[0],2);assert.equal(hv.getUint32(ht.get(273)[1],true),h.length);assert.equal(hv.getUint32(ht.get(273)[1]+4,true),h.length+18);assert.equal(hv.getUint32(ht.get(279)[1]+4,true),9);
console.log('PASS PackBits scanline roundtrip and multi-strip TIFF offsets');
const sa=wb.indexOf('function splicePositions('),sb=wb.indexOf('function lanePositions(',sa),splice=vm.runInNewContext(wb.slice(sa,sb)+'\nsplicePositions');
assert.deepEqual(plain(splice('25, 75')),[.25,.75]);assert.deepEqual(plain(splice('')),[]);assert.equal(splice('50, 40'),null);assert.equal(splice('100'),null);
console.log('PASS splice annotation coordinate validation');

const layoutGeo=vm.runInNewContext(app.slice(app.indexOf('function sciLayoutGeometry('),app.indexOf('function sciLayoutPlan('))+'\nsciLayoutGeometry');
const box=[{x:10,y:20,w:20,h:10},{x:90,y:40,w:10,h:20},{x:50,y:80,w:30,h:15}],opt={mode:'row',size:'w',target:20,gx:3,gy:4,cols:2,center:false};
assert.deepEqual(plain(layoutGeo(box,opt)),[{s:1,w:20,h:10,x:10,y:20},{s:2,w:20,h:40,x:33,y:20},{s:2/3,w:20,h:10,x:56,y:20}]);
const grid=layoutGeo(box,{...opt,mode:'grid',center:true});assert.equal(grid[0].y,35);assert.equal(grid[1].x,33);assert.equal(grid[2].y,64);assert.equal(grid[2].w/grid[2].h,2);
assert.equal(layoutGeo(box,{...opt,mode:'right'})[0].x,80);assert.equal(layoutGeo(box,{...opt,mode:'top'})[2].y,20);assert.throws(()=>layoutGeo(box,{...opt,gx:-1}));assert.throws(()=>layoutGeo([{x:0,y:0,w:0,h:1}],opt));console.log('PASS Stage 3.5/3.6 layout geometry, exact spacing, proportional fit and alignment');

const simFns=vm.runInNewContext(app.slice(app.indexOf('function sciSimilarityFeature('),app.indexOf('async function sciSimilarityScreen('))+'\n({sciSimilarityFeature,sciSimilarityCompare})');
const simGray=Array.from({length:256},(_,i)=>30+((i*37+i*i*19)%151)),simA=simFns.sciSimilarityFeature(simGray),simB=simFns.sciSimilarityFeature(simGray.map(v=>v*.7+40)),simFlip=simFns.sciSimilarityFeature(Array.from({length:256},(_,i)=>simGray[Math.floor(i/16)*16+15-i%16])),simRot=simFns.sciSimilarityFeature(Array.from({length:256},(_,i)=>simGray[(15-i%16)*16+Math.floor(i/16)]));
for(const v of [simB,simFlip,simRot]){const match=simFns.sciSimilarityCompare(simA,v);assert(match.corr>.999&&match.edge>.999)}assert.equal(simFns.sciSimilarityFeature(Array(256).fill(127)),null);const different=simFns.sciSimilarityFeature(Array.from({length:256},(_,i)=>((i*83+i*i*7)%255)));assert(simFns.sciSimilarityCompare(simA,different).score<.95);console.log('PASS Stage 4.2 normalized luminance, rotation/flip, contrast invariance and flat-image exclusion');


const slotBegin=app.indexOf('function sciWorkspaceSlot('),slotEnd=app.indexOf('function sciPlaceWorkspace(',slotBegin);
assert(slotBegin>=0&&slotEnd>slotBegin);
const slot=vm.runInNewContext(app.slice(slotBegin,slotEnd)+'\nsciWorkspaceSlot');
const plainSlot=x=>JSON.parse(JSON.stringify(x)),pageBox={x:0,y:0,w:180,h:120},panelBox={x:0,y:0,w:80,h:40};
assert.deepEqual(plainSlot(slot(panelBox,pageBox,[],3)),{x:0,y:0,outside:false});
assert.deepEqual(plainSlot(slot(panelBox,pageBox,[panelBox],3)),{x:83,y:0,outside:false});
assert.deepEqual(plainSlot(slot(panelBox,pageBox,[panelBox,{x:83,y:0,w:80,h:40}],3)),{x:0,y:43,outside:false});
assert.deepEqual(plainSlot(slot(panelBox,pageBox,[{x:0,y:0,w:180,h:120}],3)),{x:0,y:123,outside:true});
assert.deepEqual(plainSlot(slot({x:0,y:0,w:200,h:40},pageBox,[],3)),{x:0,y:123,outside:true});
assert.deepEqual(plainSlot(slot(panelBox,{x:-10,y:-20,w:180,h:120},[],3)),{x:-10,y:-20,outside:false});
console.log('PASS Stage 5 workspace placement: free slots, rows, full-page overflow and unchanged dimensions');


// P0 guard: a resolved desktop merge must retain the full SVG editor, not
// concatenate help-page markup directly with a later JavaScript fragment.
const coreTokens=['function doImport(', 'function commit(', 'function setSel(', 'function svgText(', 'function sciWorkspaceSlot(', 'function sciPlaceWorkspace(', 'function ctm('];
for(const name of coreTokens)assert(app.includes(name),'missing core editor definition: '+name);
assert(app.includes('<dialog id="mNew"'),'help-page markup/dialogs were truncated');
assert(app.indexOf('<dialog id="mNew"')<app.indexOf('function doImport('),'core editor HTML/JS boundaries corrupted');
console.log('PASS desktop merge retains full scientific SVG editor core');

for(const id of ['assayMatrixDialog','assayMatrixHeader','assayMatrixMin','assayMatrixMax','assayMatrixClose'])assert(app.includes('id="'+id+'"'),'missing desktop matrix control: '+id);
console.log('PASS desktop matrix resize/drag controls exist for their JS event handlers');
