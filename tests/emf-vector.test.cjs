const assert=require('node:assert/strict');
const {emfToSvg}=require('../emf-vector.js');
function record(type,values=[]){const b=Buffer.alloc(8+values.length*4);b.writeUInt32LE(type);b.writeUInt32LE(b.length,4);values.forEach((v,i)=>b.writeInt32LE(v,8+4*i));return b}
function file(records){const h=Buffer.alloc(88);h.writeUInt32LE(1);h.writeUInt32LE(88,4);h.writeInt32LE(99,16);h.writeInt32LE(99,20);h.writeInt32LE(2540,32);h.writeInt32LE(2540,36);h.writeUInt32LE(0x464d4520,40);h.writeUInt32LE(0x10000,44);const all=[h,...records,record(14,[0,0,20])];h.writeUInt32LE(all.reduce((s,b)=>s+b.length,0),48);h.writeUInt32LE(all.length,52);return Buffer.concat(all)}
const good=file([record(38,[1,0,2,0,255]),record(37,[1]),record(4,[0,0,50,50,2,10,20,30,40])]);
const svg=emfToSvg(good);assert(svg.includes('M10 20L30 40'));assert(svg.includes('stroke="#ff0000"'));assert(!svg.includes('<image'));
assert.throws(()=>emfToSvg(good.subarray(0,good.length-1)));
const overflow=Buffer.from(good);overflow.writeUInt32LE(0xfffffff0,92);assert.throws(()=>emfToSvg(overflow));
assert.throws(()=>emfToSvg(file([record(999)])),/999/);
assert.throws(()=>emfToSvg(file([record(34,[-1])])));
assert.throws(()=>emfToSvg(file([record(4,[0,0,1,1,999])])));
assert.throws(()=>emfToSvg(file([record(9,[0,0])])));
assert.throws(()=>emfToSvg(file([record(37,[777])])));
console.log('PASS EMF paths/colors and rejection of truncation, invalid record lengths/counts, unknown drawings, invalid state and objects');
