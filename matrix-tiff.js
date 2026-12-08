// Derived from svguest v1.10.0 TIFF decoder, © 2026 Jieqiang He, GPL-3.0-or-later.
// Matrix workspace uses a common full-range display for 16-bit images.
const TIFN=new Set([256,257,258,259,262,273,274,277,278,279,284,317,320,322,323,324,325,338,339]); // the tags that are read
const TIFS=[0,1,1,2,4,8,1,1,2,4,8,4,8]; // bytes per value of each tag type
// tifLzw(s,n): TIFF's LZW (most significant bit first, codes grow one early) to n bytes
function tifLzw(s,n){
  const o=new Uint8Array(n)
  const pre=new Int32Array(4096)
  const suf=new Uint8Array(4096)
  const fc=new Uint8Array(4096)
  const len=new Uint16Array(4096)
  for(let c=0;c<256;c++){
    suf[c]=c
    fc[c]=c
    len[c]=1
  }
  let q=0,i=0,acc=0,nb=0,sz=9,nx=258,old=-1
  while(q<n){
    while(nb<sz&&i<s.length){
      acc=acc<<8|s[i++]
      nb+=8
    }
    if(nb<sz)break
    const c=acc>>(nb-sz)&((1<<sz)-1)
    nb-=sz
    acc&=(1<<nb)-1
    if(c===257)break
    if(c===256){
      sz=9
      nx=258
      old=-1
      continue
    }
    if(old>=0&&nx<4096){
      pre[nx]=old
      suf[nx]=c<nx?fc[c]:fc[old]
      fc[nx]=fc[old]
      len[nx]=len[old]+1
      nx++
      if(nx>=(1<<sz)-1&&sz<12)sz++
    }
    if(c>=nx||!len[c]||q+len[c]>n)throw Error('invalid TIFF LZW stream')
    let p=q+len[c]
    for(let x=c;p>q;x=pre[x])o[--p]=suf[x]
    q+=len[c]
    old=c
  }
  if(q!==n)throw Error('truncated TIFF LZW stream')
  return o
}
function tifPack(s,n){
  const o=new Uint8Array(n)
  let i=0,q=0
  while(q<n&&i<s.length){
    const h=s[i++]<<24>>24
    if(h>=0){
      const m=h+1
      if(i+m>s.length||q+m>n)throw Error('invalid TIFF PackBits literal')
      o.set(s.subarray(i,i+m),q)
      i+=h+1
      q+=h+1
    }else if(h>-128){
      if(i>=s.length||q+1-h>n)throw Error('invalid TIFF PackBits run')
      o.fill(s[i++],q,q+1-h)
      q+=1-h
    }
  }
  if(q!==n)throw Error('truncated TIFF PackBits stream')
  return o
}
async function tifInf(s){
  const r=new Response(new Blob([s]).stream().pipeThrough(new DecompressionStream('deflate')))
  return new Uint8Array(await r.arrayBuffer())
}
// tifRead(f): {w,h,px (RGBA),tn (a note on what was changed or left out)}; errors it makes itself carry .own
async function tifRead(f,keepSamples=false){
  const bad=m=>Object.assign(Error(`${f.name}: ${m}`),{own:1})
  const b=new Uint8Array(await f.arrayBuffer())
  const d=new DataView(b.buffer)
  const le=b[0]===73
  const mg=b.length>8?d.getUint16(2,le):0
  if(mg===43)throw bad('BigTIFF is not supported; save it as an ordinary TIFF or PNG')
  if(mg!==42||b[0]!==b[1]||!le&&b[0]!==77)throw bad('not a TIFF file')
  const T={}
  const ifd=d.getUint32(4,le)
  const cnt=d.getUint16(ifd,le)
  for(let k=0;k<cnt;k++){
    const e=ifd+2+k*12
    const tag=d.getUint16(e,le)
    if(!TIFN.has(tag))continue
    const ty=d.getUint16(e+2,le)
    const n=d.getUint32(e+4,le)
    const p=n*(TIFS[ty]||1)>4?d.getUint32(e+8,le):e+8
    const v=[]
    for(let i=0;i<n;i++){
      if(ty===3)v.push(d.getUint16(p+2*i,le))
      else if(ty===4)v.push(d.getUint32(p+4*i,le))
      else v.push(b[p+i])
    }
    T[tag]=v
  }
  const g=(t,v)=>T[t]?T[t][0]:v
  const w=g(256),h=g(257),bps=g(258,1),spp=g(277,1),comp=g(259,1),pr=g(317,1)
  const ph=g(262,spp>=3?2:1)
  if(!w||!h)throw bad('no picture found')
  if(w*h>6e7)throw bad(`too large (${w} × ${h} px); shrink it first`)
  if(g(274,1)!==1)throw bad('non-top-left orientation is not supported; export an orientation-1 TIFF first')
  if(!Number.isInteger(spp)||spp<1||spp>4||T[258]?.some(v=>v!==bps)||T[339]?.some(v=>v!==1))throw bad('unsupported sample layout')
  if(g(284,1)!==1)throw bad('separate colour planes are not supported')
  if(g(339,1)!==1)throw bad('float and signed TIFF are not supported')
  if(bps!==8&&bps!==16)throw bad(`${bps}-bit samples are not supported; save it as 8 or 16 bit`)
  if((ph===2&&spp<3)||(ph!==2&&spp>2))throw bad('unsupported channel layout')
  if(ph>3)throw bad(`${{5:'CMYK',6:'YCbCr',8:'Lab'}[ph]||'this'} colour model is not supported; convert it to RGB`)
  if(ph===3&&(bps!==8||!T[320]||T[320].length!==768))throw bad('this palette is not supported')
  if(pr!==1&&pr!==2)throw bad('this predictor is not supported')
  if(![1,5,8,32946,32773].includes(comp))throw bad(`compression ${comp} is not supported; save it uncompressed, or with LZW or ZIP`)
  const tile=!!T[322]
  const cw=tile?T[322][0]:w
  const ch=tile?T[323][0]:Math.min(g(278,h),h)
  const off=T[tile?324:273]
  const bc=T[tile?325:279]
  const across=Math.ceil(w/cw)
  const nc=across*Math.ceil(h/ch)
  if(!Number.isInteger(cw)||!Number.isInteger(ch)||cw<=0||ch<=0||cw*ch*spp>6e7||!Number.isFinite(nc)||nc>1e6||!off||!bc||off.length<nc||bc.length<nc)throw bad('the strip or tile table is damaged')
  const m=bps===8?255:65535
  const rowB=cw*spp*(bps>>3)
  const S=new Uint16Array(w*h*spp)
  for(let i=0;i<nc;i++){
    const x0=i%across*cw
    const y0=Math.floor(i/across)*ch
    const rows=tile?ch:Math.min(ch,h-y0)
    if(!Number.isInteger(off[i])||!Number.isInteger(bc[i])||bc[i]<=0||off[i]+bc[i]>b.length)throw bad('the file is cut short')
    let raw=b.subarray(off[i],off[i]+bc[i])
    if(comp===5)raw=tifLzw(raw,rows*rowB)
    else if(comp===32773)raw=tifPack(raw,rows*rowB)
    else if(comp!==1)raw=await tifInf(raw)
    if(raw.byteLength!==rows*rowB)throw bad('decoded strip or tile size does not match TIFF metadata')
    const v=new Uint16Array(rows*cw*spp)
    if(bps===8){
      v.set(raw.subarray(0,v.length))
    }else{
      const dv=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
      const nv=Math.min(v.length,raw.byteLength>>1)
      for(let k=0;k<nv;k++)v[k]=dv.getUint16(2*k,le)
    }
    if(pr===2){
      for(let y=0;y<rows;y++){
        const e=(y+1)*cw*spp
        for(let k=y*cw*spp+spp;k<e;k++)v[k]=(v[k]+v[k-spp])&m
      }
    }
    const cx=Math.min(cw,w-x0)
    for(let y=0;y<rows&&y0+y<h;y++)S.set(v.subarray(y*cw*spp,(y*cw+cx)*spp),((y0+y)*w+x0)*spp)
  }
  const mx=bps===16?65535:255 // common full-range display, never normalize each specimen independently
  const sc=255/mx
  const cm=T[320]
  const cs=ph===2?3:1
  const al=!!T[338]&&T[338][0]>0&&spp>cs
  const px=new Uint8ClampedArray(w*h*4)
  for(let i=0,k=0,o=0;i<w*h;i++,k+=spp,o+=4){
    if(ph===3){
      px[o]=cm[S[k]]>>8
      px[o+1]=cm[256+S[k]]>>8
      px[o+2]=cm[512+S[k]]>>8
    }else if(ph===2){
      px[o]=S[k]*sc
      px[o+1]=S[k+1]*sc
      px[o+2]=S[k+2]*sc
    }else{
      const y=ph===0?255-S[k]*sc:S[k]*sc
      px[o]=y
      px[o+1]=y
      px[o+2]=y
    }
    px[o+3]=al?S[k+cs]*sc:255
  }
  const nt=[]
  if(bps===16)nt.push(`16-bit values 0–${mx} scaled to 8-bit display`)
  let pg=1
  try{
    for(let p=d.getUint32(ifd+2+cnt*12,le);p&&pg<1e4;p=d.getUint32(p+2+d.getUint16(p,le)*12,le))pg++
  }catch(_){}
  if(pg>1)nt.push(`only page 1 of ${pg}`)
  return{w,h,px,tn:nt.length?' · '+nt.join(' · '):'',...(keepSamples?{samples:S,bps,spp,ph,pages:pg}: {})}
}
async function tifPng(f){
  try{
    const r=await tifRead(f)
    const c=(()=>{const c=document.createElement('canvas');c.width=r.w;c.height=r.h;return c})()
    c.getContext('2d').putImageData(new ImageData(r.px,r.w,r.h),0,0)
    const png=await new Promise(ok=>c.toBlob(ok,'image/png'))
    if(!png)throw Object.assign(Error(`${f.name}: too large to convert here`),{own:1})
    return Object.assign(new File([png],f.name,{type:'image/png'}),{tn:r.tn})
  }catch(e){
    throw e.own?e:Error(`${f.name}: ${e.name==='RangeError'?'damaged, or too large to open here':'damaged or not a normal TIFF'}`)
  }
}
