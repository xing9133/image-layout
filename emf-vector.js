/* Bounded EMF -> editable SVG for GDI charts. Unsupported drawing records fail closed.
 * Coordinates, text and vector paths remain separate objects; no raster fallback in this converter.
 */
(function(global){
'use strict';
function emfToSvg(input){
 const bytes=Uint8Array.from(input),v=new DataView(bytes.buffer),D=new TextDecoder('utf-16le');
 const fail=s=>{throw Error('EMF 矢量转换：'+s)},check=(p,n)=>{if(p<0||n<0||p+n>bytes.length)fail('数据越界')};
 const u=p=>{check(p,4);return v.getUint32(p,true)},i=p=>{check(p,4);return v.getInt32(p,true)},f=p=>{check(p,4);const n=v.getFloat32(p,true);if(!Number.isFinite(n))fail('变换无效');return n};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const color=n=>'#'+[n&255,n>>>8&255,n>>>16&255].map(x=>x.toString(16).padStart(2,'0')).join('');
 const num=n=>{if(!Number.isFinite(n)||Math.abs(n)>1e10)fail('坐标无效');return +n.toFixed(6)};
 const identity=()=>[1,0,0,1,0,0],mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 if(bytes.length<88||bytes.length>16*1024*1024||u(0)!==1||u(40)!==0x464d4520||u(48)!==bytes.length)fail('文件头无效');
 const left=i(8),top=i(12),width=i(16)-left+1,height=i(20)-top+1;
 if(width<=0||height<=0||width>100000||height>100000)fail('画布尺寸无效');
 const mmW=(i(32)-i(24))/100,mmH=(i(36)-i(28))/100;
 let s={m:identity(),wo:[0,0],we:[1,1],vo:[0,0],ve:[1,1],pen:{color:'#000000',width:1,style:0},brush:{color:'#ffffff'},font:{size:12,face:'Arial',weight:400,angle:0},text:'#000000',align:0,bk:1,bg:'#ffffff',fill:'evenodd',clip:[],point:[0,0]},stack=[],objects=new Map(),defs=[],out=[],path=null,ended=false,records=0;
 const matrix=()=>mul([s.ve[0]/s.we[0],0,0,s.ve[1]/s.we[1],s.vo[0]-s.wo[0]*s.ve[0]/s.we[0],s.vo[1]-s.wo[1]*s.ve[1]/s.we[1]],s.m);
 const transform=()=>`matrix(${matrix().map(num).join(' ')})`;
 function emit(node){if(out.length>100000)fail('对象过多');for(const id of s.clip)node=`<g clip-path="url(#${id})">${node}</g>`;out.push(node)}
 function style(fill,stroke){const p=s.pen,kind=p.style&15;let a=`fill="${fill?s.brush.color:'none'}" fill-rule="${s.fill}" stroke="${stroke&&kind!==5?p.color:'none'}" stroke-width="${num(p.width||1)}" stroke-linecap="${(p.style&0xf00)===0x200?'butt':(p.style&0xf00)===0x100?'square':'round'}" stroke-linejoin="${(p.style&0xf000)===0x2000?'miter':(p.style&0xf000)===0x1000?'bevel':'round'}"`;
  const w=p.width||1,patterns={1:[3*w,w],2:[w,w],3:[3*w,w,w,w],4:[3*w,w,w,w,w,w]};const dash=kind===7?p.dash:patterns[kind];if(dash?.length)a+=` stroke-dasharray="${dash.map(num).join(' ')}"`;return a;
 }
 const draw=(d,fill,stroke)=>emit(`<path d="${d}" transform="${transform()}" ${style(fill,stroke)}/>`);
 function clipRect(x,y,w,h){const id='emfClip'+defs.length;defs.push(`<clipPath id="${id}" clipPathUnits="userSpaceOnUse"><rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" transform="${transform()}"/></clipPath>`);s.clip.push(id)}
 function select(id){if(id&0x80000000){const n=id&0x7fffffff;if(n<=5)s.brush={color:n===5?'none':['#ffffff','#c0c0c0','#808080','#404040','#000000'][n]};else if(n<=8)s.pen={color:n===6?'#ffffff':'#000000',width:1,style:n===8?5:0};else if([10,11,12,13,14,16,17].includes(n))s.font={size:12,face:'Arial',weight:400,angle:0};else fail('不支持的系统绘图对象 '+n)}else{const o=objects.get(id);if(!o)fail('绘图对象不存在');s[o.type]=o.value}}
 let pos=0;
 while(pos<bytes.length){
  const t=u(pos),len=u(pos+4),end=pos+len;if(len<8||len%4||end>bytes.length)fail('记录长度无效');if(++records>200000)fail('记录过多');
  const U=o=>{if(o+4>len)fail('记录截断');return u(pos+o)},I=o=>{U(o);return i(pos+o)},F=o=>{U(o);return f(pos+o)},xy=o=>[I(o),I(o+4)];
  function points(short,offset,count){const size=short?4:8;if(count>100000||offset+count*size>len)fail('点列表无效');return Array.from({length:count},(_,j)=>{const p=pos+offset+j*size;return short?[v.getInt16(p,true),v.getInt16(p+2,true)]:[i(p),i(p+4)]})}
  function poly(pts,bezier,to,closed){if(!pts.length)return;let d='';if(!to){d='M'+pts[0].join(' ');pts=pts.slice(1)}else if(path===null)d='M'+s.point.join(' ');
   if(bezier){if(pts.length%3)fail('贝塞尔点无效');for(let j=0;j<pts.length;j+=3)d+='C'+pts.slice(j,j+3).flat().join(' ')}else for(const p of pts)d+='L'+p.join(' ');
   if(pts.length)s.point=pts[pts.length-1];if(closed)d+='Z';if(path!==null)path+=d;else draw(d,closed,!closed||s.pen.style!==5);
  }
  switch(t){
   case 1:if(pos!==0)fail('重复文件头');break;
   case 14:ended=true;if(end!==bytes.length)fail('结束后仍有数据');break;
   case 9:s.we=xy(8);if(!s.we[0]||!s.we[1])fail('窗口尺寸为零');break;
   case 10:s.wo=xy(8);break;case 11:s.ve=xy(8);break;case 12:s.vo=xy(8);break;
   case 17:if(![1,7,8].includes(U(8)))fail('不支持的坐标映射模式');break;
   case 18:s.bk=U(8);break;case 19:s.fill=U(8)===1?'evenodd':'nonzero';break;
   case 20:if(U(8)!==13)fail('不支持的混合模式');break;
   case 21:case 58:case 98:break;
   case 22:s.align=U(8);break;case 24:s.text=color(U(8));break;case 25:s.bg=color(U(8));break;
   case 27:s.point=xy(8);if(path!==null)path+='M'+s.point.join(' ');break;
   case 30:clipRect(I(8),I(12),I(16)-I(8),I(20)-I(12));break;
   case 33:stack.push(structuredClone(s));break;
   case 34:{const n=I(8);if(n>=0||-n>stack.length)fail('无效的绘图状态恢复');s=stack[stack.length+n];stack.length+=n;break;}
   case 35:if(path)fail('暂不支持路径中的坐标变换');s.m=[8,12,16,20,24,28].map(F);break;
   case 36:{if(path)fail('暂不支持路径中的坐标变换');const m=[8,12,16,20,24,28].map(F),mode=U(32);if(mode===1)s.m=identity();else if(mode===2)s.m=mul(s.m,m);else if(mode===3)s.m=mul(m,s.m);else if(mode===4)s.m=m;else fail('不支持的变换模式');break;}
   case 37:select(U(8));break;
   case 38:objects.set(U(8),{type:'pen',value:{style:U(12),width:Math.abs(I(16))||1,color:color(U(24))}});break;
   case 39:if(![0,1].includes(U(12)))fail('不支持的填充图案');objects.set(U(8),{type:'brush',value:{color:U(12)===1?'none':color(U(16))}});break;
   case 40:objects.delete(U(8));break;
   case 42:case 43:{const x=I(8),y=I(12),w=I(16)-x,h=I(20)-y;emit(t===42?`<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${Math.abs(w/2)}" ry="${Math.abs(h/2)}" transform="${transform()}" ${style(true,true)}/>`:`<rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" transform="${transform()}" ${style(true,true)}/>`);break;}
   case 54:poly([xy(8)],false,true,false);break;
   case 59:path='';break;case 60:break;case 61:if(path===null)fail('缺少路径');path+='Z';break;
   case 62:case 63:case 64:if(path===null)fail('缺少路径');draw(path,t!==64,t!==62);path=null;break;
   case 68:path=null;break;
   case 70:{// EMF+ dual files contain their GDI rendering too. EMF+-only is not supported.
    const count=U(8);if(count+12>len)fail('注释长度无效');if(count>=16&&U(12)===0x2b464d45){const type=U(16)&65535;if(type===0x4001&&!(U(16)>>>16&1))fail('仅包含 EMF+，请从 Prism 复制为 EMF');}break;
   }
   case 75:{const bytesInRegion=U(8),mode=U(12);if(bytesInRegion!==0||mode!==5||len!==16)fail('不支持的复杂剪切区域');s.clip=[];break;} // Empty RGN_COPY resets the clip region.
   case 76:if(U(40)!==0x00aa0029||U(84)!==0||U(92)!==0)fail('包含不支持的位图/混合绘制');break; // DSTCOPY is a no-op.
   case 82:{if(len<104)fail('字体记录截断');const face=D.decode(bytes.subarray(pos+40,pos+104)).split('\0')[0];if(bytes[pos+35]===2)fail('Symbol 字符集尚不支持');objects.set(U(8),{type:'font',value:{size:Math.abs(I(12))||12,face,angle:-I(20)/10,weight:I(28),italic:!!bytes[pos+32],underline:!!bytes[pos+33],strike:!!bytes[pos+34]}});break;}
   case 84:{const n=U(44),offset=U(48),flags=U(52),dx=U(72);if(n>100000||offset+n*2>len||(dx&&dx+n*4>len))fail('文字范围无效');if(flags&~6||s.align&1)fail('不支持的文字索引或定位方式');const text=D.decode(bytes.subarray(pos+offset,pos+offset+n*2));const font=s.font;let x=I(36),y=I(40);let advances=[];if(dx)advances=Array.from({length:n},(_,j)=>I(dx+j*4));
    const total=advances.reduce((a,b)=>a+b,0),align=s.align&6,baseline=(s.align&24)===24?'alphabetic':(s.align&8)?'text-after-edge':'text-before-edge';
    let positions=[],at=align===6?-total/2:align===2?-total:0;for(let j=0;j<n;j++){positions.push(num(at));at+=advances[j]||0}
    const oldClip=s.clip.slice();if(flags&4)clipRect(I(56),I(60),I(64)-I(56),I(68)-I(60));
    if(flags&2)emit(`<rect x="${I(56)}" y="${I(60)}" width="${Math.max(0,I(64)-I(56))}" height="${Math.max(0,I(68)-I(60))}" fill="${s.bg}" transform="${transform()}"/>`);
    else if(s.bk!==1)fail('不支持的不透明文字背景');
    emit(`<text data-emf-positioned="1" transform="${transform()} translate(${num(x)} ${num(y)}) rotate(${num(font.angle)})" x="${dx?positions.join(' '):0}" y="0" ${dx?'':`text-anchor="${align===6?'middle':align===2?'end':'start'}"`} dominant-baseline="${baseline}" font-family="${esc(font.face)}" font-size="${num(font.size)}" font-weight="${font.weight}" font-style="${font.italic?'italic':'normal'}" text-decoration="${font.underline?'underline ':''}${font.strike?'line-through':'none'}" fill="${s.text}" xml:space="preserve">${esc(text)}</text>`);s.clip=oldClip;break;
   }
   case 2:case 3:case 4:case 5:case 6:case 85:case 86:case 87:case 88:case 89:{const short=t>=85,k=short?t-83:t;poly(points(short,28,U(24)),k===2||k===5,k===5||k===6,k===3);break;}
   case 7:case 8:case 90:case 91:{const short=t>=90,count=U(24),total=U(28);if(count>100000||32+count*4>len)fail('多路径范围无效');const pts=points(short,32+count*4,total);let offset=0;for(let j=0;j<count;j++){const n=U(32+j*4);if(offset+n>total)fail('多路径计数无效');poly(pts.slice(offset,offset+n),false,false,t===8||t===91);offset+=n}if(offset!==total)fail('多路径计数无效');break;}
   case 95:{const style=U(28),brush=U(36),count=U(48);if(brush!==0||count>1000||52+count*4>len||![0,1,2,3,4,5,7].includes(style&15))fail('不支持的画笔');objects.set(U(8),{type:'pen',value:{style,width:U(32)||1,color:color(U(40)),dash:Array.from({length:count},(_,j)=>U(52+j*4))}});break;}
   default:fail('暂不支持绘图记录 '+t+'，未导入不完整图形');
  }
  pos=end;
 }
 if(!ended||!out.length||records!==u(52))fail('图形不完整');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(mmW>0?mmW:width*25.4/96)}mm" height="${num(mmH>0?mmH:height*25.4/96)}mm" viewBox="${left} ${top} ${width} ${height}"><defs>${defs.join('')}</defs><g data-prism-vector="emf">${out.join('')}</g></svg>`;
}
global.emfToSvg=emfToSvg;
if(typeof module!=='undefined')module.exports={emfToSvg};
})(globalThis);
