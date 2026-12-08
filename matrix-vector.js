// Restricted, native SVG plot import. Unsupported constructs fail closed; never rasterize silently.
const plotTags=new Set('svg g defs clipPath path rect circle ellipse line polyline polygon text tspan title desc'.split(' '));
const plotAttrs=new Set('id viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points dx dy rotate transform clip-path clipPathUnits fill fill-rule clip-rule fill-opacity stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity font-family font-size font-weight font-style text-anchor dominant-baseline alignment-baseline baseline-shift textLength lengthAdjust letter-spacing word-spacing vector-effect shape-rendering text-rendering stroke-miterlimit'.split(' '));
const plotStyle=new Set('clip-path fill fill-rule fill-opacity stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity font-family font-size font-weight font-style text-anchor dominant-baseline alignment-baseline baseline-shift letter-spacing word-spacing vector-effect shape-rendering text-rendering'.split(' '));
function plotSize(s){const m=String(s||'').trim().match(/^(\d+(?:\.\d+)?)(px|pt|mm|cm|in)?$/);if(!m)return NaN;return Number(m[1])*({px:1,pt:96/72,mm:96/25.4,cm:96/2.54,in:96}[m[2]||'px'])}
function plotVectorParse(txt){
  if(txt.length>5000000||/<!DOCTYPE|<!ENTITY|<\?/i.test(txt.replace(/^\s*<\?xml[^?]*\?>/i,'')))throw Error('SVG文档过大或含不支持的文档声明');
  const d=new DOMParser().parseFromString(txt,'image/svg+xml'),r=d.documentElement,ns='http://www.w3.org/2000/svg';
  if(r.localName!=='svg'||r.namespaceURI!==ns||d.querySelector('parsererror'))throw Error('无效SVG');
  const nodes=[r,...r.querySelectorAll('*')];if(nodes.length>50000)throw Error('SVG对象过多');
  const vb=r.hasAttribute('viewBox')?r.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number):[0,0,plotSize(r.getAttribute('width')),plotSize(r.getAttribute('height'))];
  if(vb.length!==4||!vb.every(x=>Number.isFinite(x)&&Math.abs(x)<1e7)||!(vb[2]>0&&vb[3]>0))throw Error('SVG缺少有效尺寸');
  const ids=new Set();
  function value(n,v){if(/[\\@<>\u0000-\u001f]/.test(v)||/javascript:|expression\s*\(|https?:|data:|file:/i.test(v))throw Error('不支持的SVG属性值：'+n);if(/url\s*\(/i.test(v)&&!(n==='clip-path'&&/^url\(#[-\w.]+\)$/.test(v)))throw Error('仅支持本地裁剪引用');return v}
  for(const e of nodes){if(e.namespaceURI!==ns||!plotTags.has(e.localName)||(e!==r&&e.localName==='svg'))throw Error('不支持的SVG对象：'+e.localName);
    for(const a of [...e.attributes]){const n=a.name,v=a.value;if(a.namespaceURI==='http://www.w3.org/2000/xmlns/')continue;if(a.namespaceURI==='http://www.inkscape.org/namespaces/inkscape'&&['label','groupmode'].includes(a.localName)){e.removeAttributeNode(a);continue}if(a.namespaceURI==='http://www.w3.org/XML/1998/namespace'&&a.localName==='space'&&['default','preserve'].includes(v))continue;if(e===r&&['version','preserveAspectRatio'].includes(n)){e.removeAttribute(n);continue}if(n==='style'){for(const part of v.split(';').filter(x=>x.trim())){const at=part.indexOf(':'),k=part.slice(0,at).trim(),val=part.slice(at+1).trim();if(at<1||!plotStyle.has(k))throw Error('不支持的SVG样式：'+k);e.setAttribute(k,value(k,val))}e.removeAttribute(n);continue}if(a.namespaceURI||!plotAttrs.has(n))throw Error('不支持的SVG属性：'+n);value(n,v)}
    if(e.hasAttribute('id')){const id=e.getAttribute('id');if(!/^[-\w.]+$/.test(id)||ids.has(id))throw Error('无效或重复SVG ID');ids.add(id)}
  }
  for(const e of nodes){const v=e.getAttribute('clip-path');if(v&&v!=='none'){const id=v.match(/^url\(#([-\w.]+)\)$/)?.[1];if(!id||!ids.has(id)||!nodes.some(n=>n.localName==='clipPath'&&n.getAttribute('id')===id))throw Error('SVG裁剪引用无效')}}
  // No nested clip references in clip definitions (avoid recursive rendering).
  for(const e of r.querySelectorAll('clipPath'))if(e.hasAttribute('clip-path')||e.querySelector('[clip-path]'))throw Error('不支持嵌套裁剪');
  return {w:vb[2],h:vb[3],vb,root:r};
}
function plotVectorMarkup(plot,prefix,x,y,scale,source,style={}){
  const root=plot.root.cloneNode(true),nodes=[root,...root.querySelectorAll('*')];
  for(const e of nodes){if(e.hasAttribute('id'))e.setAttribute('id',prefix+e.getAttribute('id'));const c=e.getAttribute('clip-path');if(c&&c!=='none')e.setAttribute('clip-path',c.replace('url(#','url(#'+prefix))}
  // Work on the exported clone only. Never modify source data, labels or geometry.
  const family=['Arial','Helvetica','Times New Roman'].includes(style.font)?style.font:null;
  const size=Number.isFinite(style.pt)&&style.pt>=5&&style.pt<=16&&scale>0?style.pt*25.4/72/scale:null;
  for(const t of root.querySelectorAll('text')){
    if(t.closest('defs,clipPath'))continue;
    if(family){t.setAttribute('font-family',family);for(const span of t.querySelectorAll('tspan'))span.setAttribute('font-family',family)}
    let transformed=false;for(let p=t;p;p=p.parentElement){if(p.hasAttribute('transform')){transformed=true;break}}
    if(size!==null&&!transformed&&!t.querySelector('tspan')&&!t.hasAttribute('textLength')&&!t.hasAttribute('lengthAdjust')&&!t.hasAttribute('rotate')&&!t.hasAttribute('dx')&&!t.hasAttribute('dy'))t.setAttribute('font-size',String(size));
  }
  const ns='http://www.w3.org/2000/svg',outer=document.createElementNS(ns,'g'),g=document.createElementNS(ns,'g');outer.setAttribute('data-sci-source',source);outer.setAttribute('data-matrix-vector','true');outer.setAttribute('transform','translate('+x+' '+y+') scale('+scale+') translate('+(-plot.vb[0])+' '+(-plot.vb[1])+')');
  for(const a of [...root.attributes])if(plotAttrs.has(a.name)&&!['id','viewBox','width','height','x','y'].includes(a.name))g.setAttribute(a.name,a.value);
  const clip=document.createElementNS(ns,'clipPath'),rect=document.createElementNS(ns,'rect'),defs=document.createElementNS(ns,'defs');clip.setAttribute('id',prefix+'__boundary');if(nodes.some(e=>e.getAttribute('id')===prefix+'__boundary'))throw Error('SVG ID conflicts with reserved plot boundary');for(const [i,k] of ['x','y','width','height'].entries())rect.setAttribute(k,plot.vb[i]);clip.appendChild(rect);defs.appendChild(clip);outer.appendChild(defs);const boundary=document.createElementNS(ns,'g');boundary.setAttribute('clip-path','url(#'+prefix+'__boundary)');while(root.firstChild)g.appendChild(root.firstChild);boundary.appendChild(g);outer.appendChild(boundary);return new XMLSerializer().serializeToString(outer);
}
