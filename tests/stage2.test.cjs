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
