// Unit checks for matrix layout and shared TIFF display policy.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('matrix.html','utf8'),tiff=fs.readFileSync('matrix-tiff.js','utf8');
for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
new vm.Script(tiff);
const a=html.indexOf('function labels('),b=html.indexOf('function resolveCell(',a);
assert(a>0&&b>a);
const {labels,validLabels,geometry,matrixLayout,matchFilename}=vm.runInNewContext(html.slice(a,b)+'\n({labels,validLabels,geometry,matrixLayout,matchFilename})');
const plain=x=>JSON.parse(JSON.stringify(x));
assert.deepEqual(plain(labels('A\n B \n\nC')),['A','B','C']);
assert(validLabels(['A','B'],['DAPI','IBA1']));
assert(!validLabels(['A','A'],['DAPI']));
assert(!validLabels([],['DAPI']));
assert(!validLabels(Array.from({length:12},(_,i)=>String(i)),Array.from({length:12},(_,i)=>String(i))));
const contained=geometry(400,200,30,30,'contain'),cropped=geometry(400,200,30,30,'crop');
assert.deepEqual(plain(contained),{s:.075,x:0,y:7.5,w:30,h:15});
assert.deepEqual(plain(cropped),{s:.15,x:-15,y:0,w:60,h:30});
assert.equal(contained.w/contained.h,2);assert.equal(cropped.w/cropped.h,2);
const l=matrixLayout(3,4,180,2,1,8);assert(l.w>0&&l.h===l.w);assert(Math.abs(l.left+4*l.w+6+2-180)<1e-9);
assert(tiff.includes('const mx=bps===16?65535:255'));assert(!tiff.includes('if(S[k]>mx)'));
console.log('PASS Stage 2 matrix geometry, label validation and fixed TIFF display policy');

function fixture16(values){const n=10,ifd=8,pix=ifd+2+n*12+4,b=Buffer.alloc(pix+2*values.length);b.writeUInt16LE(0x4949,0);b.writeUInt16LE(42,2);b.writeUInt32LE(ifd,4);b.writeUInt16LE(n,ifd);let p=ifd+2;function tag(id,type,value){b.writeUInt16LE(id,p);b.writeUInt16LE(type,p+2);b.writeUInt32LE(1,p+4);b.writeUInt32LE(value,p+8);p+=12}tag(256,4,values.length);tag(257,4,1);tag(258,3,16);tag(259,3,1);tag(262,3,1);tag(273,4,pix);tag(277,3,1);tag(278,4,1);tag(279,4,values.length*2);tag(284,3,1);values.forEach((v,i)=>b.writeUInt16LE(v,pix+i*2));return {name:'fixture16.tiff',arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}}
const read=vm.runInNewContext(tiff+'\ntifRead');
(async()=>{const a=await read(fixture16([1000,2000])),b=await read(fixture16([1000,4000]));assert.equal(a.px[0],b.px[0]);assert.equal(a.px[0],Math.round(1000*255/65535));assert.equal(a.px[4],Math.round(2000*255/65535));assert.equal(b.px[4],Math.round(4000*255/65535));console.log('PASS actual 16-bit TIFF decoding preserves a common intensity mapping')})().catch(e=>{console.error(e);process.exitCode=1});

assert.deepEqual(plain(matchFilename('Sham_DAPI_01.tif',['Sham','OGD/R'],['DAPI','IBA1'])),['Sham','DAPI']);assert.deepEqual(plain(matchFilename('OGD-R_IBA1_01.png',['Sham','OGD/R'],['DAPI','IBA1'])),['OGD/R','IBA1']);assert.equal(matchFilename('Sham_IBA10.png',['Sham'],['IBA1']),null);assert.equal(matchFilename('Sham_Model_DAPI.png',['Sham','Model'],['DAPI']),null);console.log('PASS conservative filename token matching');

const fl=vm.runInNewContext(fs.readFileSync('matrix-fluorescence.js','utf8')+'\n({fluorescenceWindow,fluorescenceRGB,fluorescenceRecipeValid})');
assert.deepEqual(Array.from(fl.fluorescenceWindow([0,100,150,200,300],100,200,65535)),[0,0,128,255,255]);
assert.throws(()=>fl.fluorescenceWindow([10],0,256,255));
assert.deepEqual(Array.from(fl.fluorescenceRGB([{color:0,values:[128]},{color:2,values:[64]}],1)),[128,0,64,255]);
assert.throws(()=>fl.fluorescenceRGB([{color:0,values:[1]},{color:0,values:[2]}],1));
const original={id:'a',w:2,h:2},derived={w:2,h:2,recipe:{kind:'channel',parents:['a'],profiles:[{color:0,range:[0,255]}]}};
assert(fl.fluorescenceRecipeValid(derived,[original]));assert(!fl.fluorescenceRecipeValid(derived,[]));assert(!fl.fluorescenceRecipeValid({...derived,w:3},[original]));assert(!fl.fluorescenceRecipeValid({...derived,recipe:{...derived.recipe,profiles:[{color:5,range:[0,255]}]}},[original]));
console.log('PASS fluorescence shared windows, additive merge and provenance validation');

const insetCode=html.slice(html.indexOf('function validROI('),html.indexOf('function resolveCell('))+html.slice(html.indexOf('function insetValid('),html.indexOf("$('linkHigh').onclick"));
const insetValid=vm.runInNewContext(insetCode+'\ninsetValid');
const pa={id:'a',w:100,h:80},pr={x:10,y:20,w:30,h:40},pc={low:'a',high:'a'},po={high:{insetOf:'low',roi:pr,pixel:1},low:{pixel:1}};
assert(insetValid('high',po,pc,[pa],0));assert(!insetValid('high',po,{low:'b',high:'a'},[pa],0));assert(!insetValid('high',{...po,low:{pixel:2}},pc,[pa],0));assert(!insetValid('high',{...po,low:{pixel:1,roi:pr}},pc,[pa],0));assert(!insetValid('high',{...po,high:{...po.high,roi:{x:90,y:0,w:30,h:20}}},pc,[pa],0));console.log('PASS pathology inset source, ROI and calibration invariants');

const connect=vm.runInNewContext(insetCode+'\ninsetConnect');
assert.deepEqual(plain(connect({x:10,y:20,w:10,h:12,row:0,col:0},{x:40,y:15,w:30,h:40,row:0,col:1})),[[20,20,40,15],[20,32,40,55]]);
assert.equal(connect({row:0,col:0},{row:0,col:2}).length,0);
const independent={low:'a',high:'b'},p2={id:'b',w:80,h:60},indOpts={high:{insetOf:'low',insetMode:'independent',insetSourceId:'a',insetTargetId:'b',sourceROI:pr,pixel:.25}};
assert(insetValid('high',indOpts,independent,[pa,p2],1));assert(!insetValid('high',{high:{...indOpts.high,pixel:null}},independent,[pa,p2],1));assert(!insetValid('high',{high:{...indOpts.high,insetSourceId:'other'}},independent,[pa,p2],1));console.log('PASS pathology independent image linkage and adjacent connector geometry');

const fixed=vm.runInNewContext(html.slice(html.indexOf('function fixedMatrixROI('),html.indexOf('function resolveCell('))+'\nfixedMatrixROI');
assert.deepEqual(plain(fixed({w:100,h:80},30,20,50,40)),{x:35,y:30,w:30,h:20});assert.deepEqual(plain(fixed({w:100,h:80},30,20,100,80)),{x:70,y:60,w:30,h:20});assert.deepEqual(plain(fixed({w:100,h:80},30,20,0,0)),{x:0,y:0,w:30,h:20});assert.equal(fixed({w:100,h:80},101,20,50,40),null);assert.equal(fixed({w:100,h:80},30.5,20,50,40),null);assert.equal(fixed({w:100,h:80,vector:true},30,20,50,40),null);console.log('PASS Stage 3.1 fixed ROI dimensions, bounds and invalid inputs');


// Safe folder import and non-destructive filename matching (P0).
assert(html.includes('id="folderFiles"')&&html.includes('webkitdirectory'));
assert(html.includes('id="matchPreview"')&&html.includes('id="applyMatch"'));
const planStart=html.indexOf('function planFilenameAssignments(){');
const planEnd=html.indexOf("$('match').onclick=",planStart);
assert(planStart>0&&planEnd>planStart,'matching plan function must be available');
const planSource=html.slice(planStart,planEnd);
function matchingPlan(files,initialCells={}){
 const scope={assets:files.map((name,i)=>({id:'source-'+i,file:{name}})),rows:['Control','Model'],cols:['DAPI','IBA1'],cells:initialCells};
 return plain(vm.runInNewContext(
   'const key=(r,c)=>JSON.stringify([r,c]);'+
   html.slice(html.indexOf('function nameTokens('),html.indexOf('function validROI('))+
   planSource+'\nplanFilenameAssignments()',scope));
}
const plan=matchingPlan(['Control_DAPI_01.png','Control_IBA1_01.tif','Model_DAPI_01.tif','unlabeled.png']);
assert.equal(plan.assignments.length,3);
assert.deepEqual(plan.assignments.map(x=>x.name),['Control_DAPI_01.png','Control_IBA1_01.tif','Model_DAPI_01.tif']);
assert.equal(plan.skipped.length,1);
assert.equal(plan.conflicts.length,0);
const collide=matchingPlan(['Control_DAPI_01.png','Control_DAPI_02.png','Model_IBA1.png']);
assert.equal(collide.assignments.length,1,'two images matching the same cell must never auto-assign');
assert.equal(collide.conflicts.length,1);
const occupied=matchingPlan(['Control_DAPI_01.png','Model_IBA1.png'],{'["Control","DAPI"]':'existing-source'});
assert.equal(occupied.assignments.length,1);
assert.equal(occupied.conflicts.length,1);
assert(!html.includes("cells[k]=list[0].id;assigned++"),'legacy direct mutation without preview must be removed');
console.log('PASS safe non-overwriting filename preview, folder input and collision handling');


// Local matrix layout presets must only store layout, never sample identity or source bytes.
assert(html.includes('id="layoutPreset"')&&html.includes('id="presetApply"'));
const presetStart=html.indexOf('function presetValid(');
const presetEnd=html.indexOf('function storedPresets(',presetStart);
assert(presetStart>0&&presetEnd>presetStart);
const presetValid=vm.runInNewContext('function validLabels(r,c){return r.length>0&&c.length>0&&r.length<=12&&c.length<=12&&r.length*c.length<=96&&new Set(r).size===r.length&&new Set(c).size===c.length}\n'+html.slice(presetStart,presetEnd)+'\npresetValid');
const preset={name:'IF DAPI IBA1',template:'if',rows:['Control','OGD/R'],cols:['DAPI','IBA1'],width:180,gap:2,ratio:1};
assert(presetValid(preset));
assert(!presetValid({...preset,rows:['Control','Control']}));
assert(!presetValid({...preset,width:1000}));
assert(!presetValid({...preset,cols:Array(13).fill('x')}));
assert(html.includes('if(hasMatrixAssignments())return stat('),'existing assigned sample identities cannot be overwritten via presets');
console.log('PASS user-defined local layout presets validate geometry and guard occupied matrices');
