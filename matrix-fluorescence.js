// Fluorescence display mapping only. Original samples are never modified.
// RGB additive merge uses explicit, shared per-channel linear display windows.
function fluorescenceWindow(samples,lo,hi,max){
  if(!Number.isInteger(lo)||!Number.isInteger(hi)||lo<0||hi>max||hi<=lo)throw Error('显示范围超出原始位深或上下限无效');
  const out=new Uint8Array(samples.length);for(let i=0;i<samples.length;i++)out[i]=Math.max(0,Math.min(255,Math.round((samples[i]-lo)*255/(hi-lo))));return out
}
function fluorescenceRGB(channels,n){
  const out=new Uint8ClampedArray(n*4),seen=new Set();
  for(const c of channels){if(seen.has(c.color)||![0,1,2].includes(c.color)||c.values.length!==n)throw Error('通道重复或尺寸不一致');seen.add(c.color);for(let i=0;i<n;i++)out[4*i+c.color]=c.values[i]}
  for(let i=0;i<n;i++)out[4*i+3]=255;return out
}
async function fluorescenceRead(asset){
  if(asset.w*asset.h>12000000)throw Error('单通道超过1200万像素；请使用合理尺寸原图');
  if(/\.tiff?$/i.test(asset.file.name)){const d=await tifRead(asset.file,true);if(d.spp!==1||d.ph!==1||d.pages!==1)throw Error('只接受单页、单通道、黑底灰度TIFF：'+asset.file.name);return {w:d.w,h:d.h,max:d.bps===16?65535:255,samples:d.samples}}
  if(!/\.png$/i.test(asset.file.name))throw Error('显示映射仅接受灰度PNG或原始TIFF，避免使用有损图像');
  // Verify PNG bit depth: browser canvas would reduce 16-bit PNG to 8-bit.
  const bytes=new Uint8Array(await asset.file.slice(0,29).arrayBuffer());
  if(bytes.length<29||bytes[0]!==137||bytes[24]!==8||![0,2,4,6].includes(bytes[25]))throw Error('只接受8位灰度或RGB灰度PNG（含完全不透明Alpha）；16位请用TIFF');
  const bmp=await createImageBitmap(asset.file),cv=document.createElement('canvas');cv.width=bmp.width;cv.height=bmp.height;
  try{const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(bmp,0,0);const rgba=g.getImageData(0,0,cv.width,cv.height).data,samples=new Uint8Array(cv.width*cv.height);
    for(let i=0;i<samples.length;i++){const p=i*4;if(rgba[p]!==rgba[p+1]||rgba[p]!==rgba[p+2]||rgba[p+3]!==255)throw Error('不是不透明单通道灰度图：'+asset.file.name);samples[i]=rgba[p]}
    return {w:cv.width,h:cv.height,max:255,samples}
  }finally{bmp.close();cv.width=cv.height=0}
}
async function fluorescencePng(rgba,w,h,name){const cv=document.createElement('canvas');cv.width=w;cv.height=h;try{cv.getContext('2d').putImageData(new ImageData(rgba,w,h),0,0);const blob=await new Promise(ok=>cv.toBlob(ok,'image/png'));if(!blob)throw Error('显示图生成失败');return new File([blob],name,{type:'image/png'})}finally{cv.width=cv.height=0}}

// Validate saved display provenance against the original assets, not filenames.
function fluorescenceRecipeValid(a,assets){
  const r=a.recipe;if(!r)return true;
  if(!['channel','merge'].includes(r.kind)||!Array.isArray(r.parents)||!Array.isArray(r.profiles)||r.parents.length!==r.profiles.length||new Set(r.parents).size!==r.parents.length||new Set(r.profiles.map(p=>p?.color)).size!==r.profiles.length||!(r.kind==='channel'?r.parents.length===1:r.parents.length>=2&&r.parents.length<=3))return false;
  return r.parents.every((id,i)=>{const p=r.profiles[i],source=assets.find(x=>x.id===id&&!x.recipe);return !!source&&source.w===a.w&&source.h===a.h&&p&&[0,1,2].includes(p.color)&&Array.isArray(p.range)&&p.range.length===2&&p.range.every(Number.isInteger)&&p.range[0]>=0&&p.range[1]<=65535&&p.range[1]>p.range[0]});
}
