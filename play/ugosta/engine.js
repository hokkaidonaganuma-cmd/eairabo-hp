/* ウゴスタ 動きのエンジン：切り抜き → ふち取り → 変形アニメ → 文字・効果 → APNG */
(()=>{
const W=320,H=270,S=3,N=20,TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,sin=t=>Math.sin(t*TAU),cos=t=>Math.cos(t*TAU);
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};

/* ---------- 切り抜き（緑・ピンク・白の背景に対応） ---------- */
function cutout(img){
 const w=img.width,h=img.height,c=mk(w,h),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);
 const im=x.getImageData(0,0,w,h),d=im.data,n=w*h;
 // 背景色＝ふちの画素の中央値
 const smp=[[],[],[]];const add=i=>{for(let k=0;k<3;k++)smp[k].push(d[i*4+k])};
 for(let X=0;X<w;X+=4){add(X);add((h-1)*w+X);add(3*w+X)}for(let Y=0;Y<h;Y+=4){add(Y*w);add(Y*w+w-1)}
 const bg=smp.map(a=>a.sort((p,q)=>p-q)[a.length>>1]);
 const gk=bg[1]-Math.max(bg[0],bg[2]),mkey=Math.min(bg[0],bg[2])-bg[1];
 const mode=gk>60?'g':mkey>60?'m':'w',kb=mode=='g'?gk:mkey;
 const a=new Float32Array(n);
 if(mode!='w'){
  for(let i=0;i<n;i++){const j=i*4,k=(mode=='g'?d[j+1]-Math.max(d[j],d[j+2]):Math.min(d[j],d[j+2])-d[j+1])/kb;a[i]=1-clamp((k-.06)/.8)}
 }else{
  for(let i=0;i<n;i++){const j=i*4,e=Math.max(Math.abs(d[j]-bg[0]),Math.abs(d[j+1]-bg[1]),Math.abs(d[j+2]-bg[2]));a[i]=clamp((e-10)/40)}
 }
 // 外側とつながった背景だけ半透明を許す。内側は「ほぼ背景色」のすき間だけ抜く
 const out=new Uint8Array(n),q=new Int32Array(n);let qh=0,qt=0;const push=i=>{if(!out[i]&&a[i]<.985){out[i]=1;q[qt++]=i}};
 const seed=i=>{if(a[i]<.4)push(i)};
 for(let X=0;X<w;X++){seed(X);seed((h-1)*w+X)}for(let Y=0;Y<h;Y++){seed(Y*w);seed(Y*w+w-1)}
 if(mode!='w')for(let i=0;i<n;i++)if(a[i]<.12)push(i);
 while(qh<qt){const i=q[qh++];if(a[i]>.6)continue;const X=i%w;if(X)push(i-1);if(X<w-1)push(i+1);if(i>=w)push(i-w);if(i<n-w)push(i+w)}
 for(let i=0;i<n;i++)if(!out[i])a[i]=1;
 // 小さい離れ島を消す
 const lab=new Int32Array(n).fill(-1),size=[];
 for(let s=0;s<n;s++){if(lab[s]>=0||a[s]<.3)continue;const id=size.length;qh=0;qt=0;q[qt++]=s;lab[s]=id;const p=j=>{if(lab[j]<0&&a[j]>=.3){lab[j]=id;q[qt++]=j}};
  while(qh<qt){const i=q[qh++],X=i%w;if(X)p(i-1);if(X<w-1)p(i+1);if(i>=w)p(i-w);if(i<n-w)p(i+w)}size.push(qt)}
 const big=Math.max(1,...size);
 let x0=w,y0=h,x1=0,y1=0;
 for(let i=0;i<n;i++){const j=i*4;if(lab[i]>=0&&size[lab[i]]<big*.012)a[i]=0;else if(lab[i]<0&&a[i]<.3&&a[i]>0){}
  const A=a[i];if(A>.02&&A<.999)for(let k=0;k<3;k++)d[j+k]=clamp((d[j+k]-(1-A)*bg[k])/A,0,255);
  if(A>.02){ // 色かぶり取り
   if(mode=='g'&&out[i]){const m=Math.max(d[j],d[j+2]);if(d[j+1]>m)d[j+1]=m}
   if(mode=='m'&&out[i]){const m=d[j+1]+20;if(d[j]>m&&d[j+2]>m){const t=Math.min(d[j],d[j+2])-m;d[j]-=t;d[j+2]-=t}}
  }
  d[j+3]=A*255;
  if(A>.5){const X=i%w,Y=i/w|0;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y}}
 x.putImageData(im,0,0);
 if(x1<=x0||y1<=y0)throw new Error('切り抜きに失敗');
 const cover=size.length?big/n:0;
 return{c,box:[x0,y0,x1-x0+1,y1-y0+1],touch:(x0<3||y0<3||x1>w-4||y1>h-4),cover};
}
/* ---------- ポーズをそろえて、白ふちつきの部品にする ---------- */
function sprite(cuts){
 // 足元と大きさを1枚目に合わせる
 const R=cuts.map(k=>{const[bx,by,bw,bh]=k.box,im=k.c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,k.c.width,k.c.height).data,w=k.c.width;let sx=0,n=0,ar=0;
  for(let Y=by;Y<by+bh;Y+=2)for(let X=bx;X<bx+bw;X+=2)if(im[(Y*w+X)*4+3]>128){ar++;if(Y>by+bh*.55){sx+=X;n++}}
  return{cx:n?sx/n:bx+bw/2,bot:by+bh,area:ar*4*(1024/w)**2,w}});
 const items=cuts.map((k,i)=>{const s0=1024/R[i].w,z=i?clamp(Math.sqrt(R[0].area/R[i].area),.88,1.14):1,s=s0*z;return{k,s,cx:R[i].cx,bot:R[i].bot}});
 let L=0,Rr=0,T=0;for(const t of items){const[bx,by,bw]=t.k.box;L=Math.max(L,(t.cx-bx)*t.s);Rr=Math.max(Rr,(bx+bw-t.cx)*t.s);T=Math.max(T,(t.bot-by)*t.s)}
 const ol=15,pad=ol+6,w=Math.ceil(L+Rr+pad*2),h=Math.ceil(T+pad*2),ax=L+pad,ay=T+pad;
 const tex=items.map(t=>{const m=mk(w,h),x=m.getContext('2d');x.imageSmoothingQuality='high';x.setTransform(t.s,0,0,t.s,ax-t.cx*t.s,ay-t.bot*t.s);x.drawImage(t.k.c,0,0);
  const sil=mk(w,h),y=sil.getContext('2d');y.drawImage(m,0,0);y.globalCompositeOperation='source-in';y.fillStyle='#fff';y.fillRect(0,0,w,h);
  const o=mk(w,h),z=o.getContext('2d');for(const r of[ol,ol*.6])for(let k=0;k<40;k++)z.drawImage(sil,Math.cos(k/40*TAU)*r,Math.sin(k/40*TAU)*r);z.drawImage(m,0,0);return o});
 return{tex,w,h,ax,ay,ch:T};
}

/* ---------- 動き。p=0〜1の1周。1コマ目(p=0)は決めポーズ ---------- */
const hop=(p,a=.12)=>{ // しゃがむ→跳ぶ→着地でつぶれる
 p=((p%1)+1)%1;const q=(p-.18)/.5;if(q>0&&q<1){const v=4*q*(1-q);return{y:v*a,sy:1+.09*Math.abs(1-2*q),up:1}}
 const land=p>=.68?Math.exp(-(p-.68)*9)*Math.cos((p-.68)*20)*.17:0,pre=p<.18?.13*Math.sin(p/.18*Math.PI):0;return{y:0,sy:1-land-pre,up:0}};
const M={
 bounce:{sec:1,f:p=>{const h=hop(p*2,.09);return{y:h.y,sy:h.sy,bend:.02*sin(p)}}},
 jump:{sec:1,f:p=>{const h=hop(p,.13);return{y:h.y,sy:h.sy,r:.05*h.y/.13}},pose:p=>p>.18&&p<.72?1:0},
 wave:{sec:1,f:p=>({sy:1+.025*sin(p*2),bend:.05*sin(p),head:.05*sin(p-.1)}),beats:4},
 sway:{sec:2,f:p=>({bend:.085*sin(p),head:.075*sin(p-.12),sy:1+.02*cos(p*2)})},
 nod:{sec:1,f:p=>{const k=Math.max(0,sin(p*2-.25));return{sy:1-.075*k,head:.05*k,bend:.015*k}}},
 bow:{sec:2,f:p=>{const k=smooth(.1,.3,p)*(1-smooth(.68,.85,p));return{sy:1-.12*k+.012*sin(p*3)*k,bend:.03*k,head:.05*k}},pose:p=>p>.18&&p<.77?1:0},
 shake:{sec:1,f:p=>({x:.022*sin(p*5),bend:.03*sin(p*5-.1),sy:1+.03*sin(p*2)})},
 tremble:{sec:1,f:p=>({x:.01*sin(p*7),sy:.97+.012*sin(p*4),bend:.012*sin(p*7)})},
 float:{sec:2,f:p=>({y:.035+.035*sin(p-.25),r:.04*sin(p),sy:1+.018*sin(p+.2)})},
 breathe:{sec:2,f:p=>({sy:1+.042*sin(p-.25)+.0,head:.03*sin(p),bend:.012*sin(p)}),beats:2},
 dance:{sec:1,f:p=>({x:.05*sin(p),bend:.09*sin(p-.08),sy:1-.07*Math.abs(cos(p)),y:.045*Math.abs(sin(p)),head:-.06*sin(p)}),beats:2},
 run:{sec:1,f:p=>({y:.05*Math.abs(sin(p*2)),r:-.07,sy:1+.055*cos(p*4),x:.02*sin(p)}),beats:4},
 pop:{sec:1,f:p=>{const e=Math.exp(-p*6)*Math.cos(p*26);return{sx:1+.11*e*smooth(0,.05,p),sy:1+.13*e*smooth(0,.05,p)-.01*sin(p)}}},
 spin:{sec:1,f:p=>{const k=smooth(.25,.75,p);return{flip:Math.cos(k*TAU),y:.09*Math.sin(k*Math.PI),sy:1+.05*Math.sin(k*Math.PI)}},pose:p=>p>.42&&p<.58?1:0},
 slump:{sec:2,f:p=>({sy:.95+.03*sin(p),head:.075+.03*sin(p-.1),bend:.045+.012*sin(p)}),beats:2},
 punch:{sec:1,f:p=>{const k=p<.3?smooth(.12,.3,p)*-.35:Math.exp(-(p-.3)*5.5)*Math.cos((p-.3)*14);return{sx:1+.1*k,sy:1+.12*k,x:.03*k}},pose:p=>p>.28&&p<.8?1:0}
};
const MOTIONS=Object.keys(M);
function poseAt(m,p,n){if(n<2)return 0;if(m.pose){const k=m.pose(p);return k?1+(n>2&&(p*4|0)%2):0}
 const b=m.beats||2;const i=Math.floor(p*b+1e-6)%(n>2&&b==4?4:2);return n>2&&b==4?[0,1,2,1][i]:i}
/* 部品の点(u,v)を動かす。u:左右 v:足元0〜頭1（どちらも身長基準） */
function deform(m,p,u,v,ex){
 const lag=.055*v+.05*Math.abs(u),g=m.f(((p-lag)%1+1)%1),b=m.f(p);
 const sy=lerp(b.sy||1,g.sy||1,.6),sx=(b.sx||1)*(1/Math.sqrt(b.sy||1))*(b.flip===undefined?1:(Math.abs(b.flip)<.08?.08*Math.sign(b.flip||1):b.flip));
 let x=u*sx,y=v*sy;
 x+=(g.bend||0)*v*v*1.5*ex; y-=Math.abs(g.bend||0)*u*v*Math.sign(g.bend||0)*.9*ex;
 const hd=(g.head||0)*ex*smooth(.38,.62,v);if(hd){const cx=0,cy=.45*sy,dx=x-cx,dy=y-cy,c=Math.cos(hd),s=Math.sin(hd);x=cx+dx*c+dy*s;y=cy+dy*c-dx*s}
 const r=(b.r||0)*ex;if(r){const c=Math.cos(r),s=Math.sin(r),cy=.35,dy=y-cy;const X=x*c+dy*s;y=cy+dy*c-x*s;x=X}
 return[x+(g.x||0)*ex*(.4+.6*v),y+(g.y||0)*1];
}
/* ---------- WebGLでなめらかに変形 ---------- */
let gl,glc,prog,loc;const GX=26,GY=30;
function initGL(){glc=mk(W*S,H*S);gl=glc.getContext('webgl',{premultipliedAlpha:true,alpha:true,antialias:true,preserveDrawingBuffer:true});if(!gl)throw new Error('このパソコンではWebGLが使えへん');
 const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o};prog=gl.createProgram();
 gl.attachShader(prog,sh(gl.VERTEX_SHADER,'attribute vec4 a;varying vec2 t;void main(){t=a.zw;gl_Position=vec4(a.xy,0.,1.);}'));
 gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,'precision mediump float;varying vec2 t;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,t);}'));gl.linkProgram(prog);gl.useProgram(prog);loc=gl.getAttribLocation(prog,'a');
 const ib=[];for(let j=0;j<GY;j++)for(let i=0;i<GX;i++){const a=j*(GX+1)+i;ib.push(a,a+1,a+GX+1,a+1,a+GX+2,a+GX+1)}gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(ib),gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,4,gl.FLOAT,false,0,0);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.viewport(0,0,W*S,H*S);gl.clearColor(0,0,0,0)}
function upload(sp){if(!gl||gl.isContextLost())initGL();return sp.tex.map(t=>{ // 半分ずつ縮めてから渡す（輪郭のギザギザ防止）
  const o=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,o);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,t);for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return o})}
function warp(tex,sp,m,p,ex,fit){
 const a=new Float32Array((GX+1)*(GY+1)*4);let k=0;
 for(let j=0;j<=GY;j++)for(let i=0;i<=GX;i++){const tx=i/GX,ty=j/GY,[x,y]=deform(m,p,(tx*sp.w-sp.ax)/sp.ch,(sp.ay-ty*sp.h)/sp.ch,ex);a[k++]=(fit.x+x*fit.s)/W*2-1;a[k++]=1-(fit.y-y*fit.s)/H*2;a[k++]=tx;a[k++]=ty}
 gl.clear(gl.COLOR_BUFFER_BIT);gl.bindTexture(gl.TEXTURE_2D,tex);gl.bufferData(gl.ARRAY_BUFFER,a,gl.DYNAMIC_DRAW);gl.drawElements(gl.TRIANGLES,GX*GY*6,gl.UNSIGNED_SHORT,0);
}
/* 全コマで画面からはみ出さへん大きさと位置を決める */
function fitChar(sp,m,ex,area){
 let x0=9,x1=-9,y0=9,y1=-9;for(let f=0;f<N;f++)for(let j=0;j<=6;j++)for(let i=0;i<=6;i++){const[x,y]=deform(m,f/N,(i/6*sp.w-sp.ax)/sp.ch,(sp.ay-j/6*sp.h)/sp.ch,ex);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
 const s=Math.min(area.w/(x1-x0),area.h/(y1-y0));return{s,x:area.x+area.w/2-(x0+x1)/2*s,y:area.y+area.h+y0*s};
}

/* ---------- 文字 ---------- */
const FONT={pop:"'Mochiy'",impact:"'Dela'",round:"'MPR'",hand:"'Hachi'"};
const COL={red:['#ff7a5c','#e8283c','#7d0d1f'],pink:['#ff9cc4','#f2478a','#8a1650'],orange:['#ffc04a','#fb7a10','#8a3200'],yellow:['#ffe45c','#ffb400','#7a4200'],green:['#8fe36b','#22a85a','#0b4c2c'],blue:['#6cc8ff','#1f7be8','#0b2f78'],purple:['#c59bff','#7d47e0','#371376'],brown:['#c98a5a','#7d4524','#3a1a08'],black:['#5a6072','#22263a','#0b0d18']};
const TANIM={
 wave:(p,i,n)=>({y:-7*Math.max(0,sin(p-i/n*.6))}),
 hop:(p,i,n)=>{const q=((p*1.0-i/n*.55)%1+1)%1;const k=q>.05&&q<.4?Math.sin((q-.05)/.35*Math.PI):0;return{y:-15*k,s:1+.08*k}},
 shake:(p,i)=>({x:1.7*sin(p*6+i*.37),y:1.6*sin(p*5+i*.61),r:.035*sin(p*4+i*.3)}),
 pulse:(p)=>({g:1+.075*Math.pow(Math.max(0,sin(p*2)),1.5)}),
 swing:(p,i)=>({r:.11*sin(p+i*.13),y:1.5*sin(p*2+i*.2)}),
 stamp:(p)=>{const q=p<.12?0:p;const k=q&&q<.34?1-smooth(.12,.34,q):0;const j=q>=.34?Math.exp(-(q-.34)*12)*Math.cos((q-.34)*45)*.1:0;return{g:1+(q?k*.28:0)+j,r:k*.12}},
 type:(p,i,n)=>{const q=(p-.1)/.55;if(q<0)return{};const k=clamp((q*n-i)*1.6);return{s:k<=0?0.001:k<1?.5+.7*k:1,a:k>0?1:0}},
 float:(p,i)=>({y:3*sin(p+i*.09),x:1*cos(p+i*.09)})
};
function layoutText(x,t,style,maxW,maxH){
 const ls=t.split('\n').map(s=>s.trim()).filter(Boolean),fam=FONT[style.font]||FONT.pop;let size=56;const hard=ls.length>1?46:58;size=hard;
 const set=()=>x.font=`${style.font=='round'?900:400} ${size}px ${fam}`;set();
 const ww=()=>Math.max(...ls.map(l=>[...l].reduce((a,c)=>a+x.measureText(c).width*.97,0)));
 let need=ww()+size*.4;if(need>maxW){size*=maxW/need}const lh=1.08;if(ls.length*size*lh+size*.2>maxH)size=maxH/(ls.length*lh+.2);set();
 return{ls,size,h:ls.length*size*lh+size*.2,lh,w:ww()+size*.4,font:x.font};
}
function drawText(x,L,style,p,cx,top,rot){
 const an=TANIM[style.anim]||TANIM.wave,[c1,c2,c3]=COL[style.color]||COL.orange,chars=[];x.font=L.font;x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';
 const n=L.ls.reduce((a,l)=>a+[...l].length,0);let i=0;
 L.ls.forEach((l,li)=>{const cs=[...l],ws=cs.map(c=>x.measureText(c).width*.97);let X=-ws.reduce((a,b)=>a+b,0)/2;const Y=L.size*.1+(li+.5)*L.size*L.lh-L.h/2;cs.forEach((c,k)=>{const o=an(p,i,n);const g=o.g||1;chars.push({c,x:(X+ws[k]/2)*g+(o.x||0),y:Y*g+(o.y||0),s:(o.s||1)*g,r:o.r||0,a:o.a===undefined?1:o.a});X+=ws[k];i++})});
 x.save();x.translate(cx,top+L.h/2);x.rotate(rot||0);
 const pass=(fn)=>{for(const c of chars){if(c.a<=0)continue;x.save();x.globalAlpha=c.a;x.translate(c.x,c.y);x.rotate(c.r);x.scale(c.s,c.s);fn(c);x.restore()}};
 const z=L.size;
 pass(c=>{x.strokeStyle='#fff';x.lineWidth=z*.36;x.strokeText(c.c,0,0)});
 pass(c=>{x.strokeStyle=c3;x.lineWidth=z*.17;x.strokeText(c.c,0,0);x.strokeText(c.c,0,z*.035)});
 pass(c=>{const g=x.createLinearGradient(0,-z*.5,0,z*.5);g.addColorStop(0,c1);g.addColorStop(.55,c2);g.addColorStop(1,c2);x.fillStyle=g;x.fillText(c.c,0,0)});
 x.restore();
}

/* ---------- 効果（すべて自前で描く） ---------- */
const P2=s=>new Path2D(s);
const SHAPE={
 heart:P2('M0 9C-14 -1 -10 -11 -4.5 -11C-1.5 -11 0 -8.5 0 -7C0 -8.5 1.5 -11 4.5 -11C10 -11 14 -1 0 9Z'),
 spark:P2('M0 -12Q1.6 -1.6 12 0Q1.6 1.6 0 12Q-1.6 1.6 -12 0Q-1.6 -1.6 0 -12Z'),
 star:P2('M0 -11L3.2 -3.8L11 -3.2L5 2L7 10L0 5.8L-7 10L-5 2L-11 -3.2L-3.2 -3.8Z'),
 drop:P2('M0 -11C4 -4 7 0 7 4.5A7 7 0 0 1 -7 4.5C-7 0 -4 -4 0 -11Z'),
 note:P2('M-1 -11L9 -14L9 5A4.5 3.6 0 1 1 6 1.8L6 -7L2 -5.8L2 8A4.5 3.6 0 1 1 -1 4.8Z'),
 petal:P2('M0 -9C6 -7 7 1 0 9C-7 1 -6 -7 0 -9Z')};
function shp(x,k,X,Y,s,r,fill,a=1,line){if(a<.12)return;s*=.35+.65*a;x.save();x.translate(X,Y);x.rotate(r||0);x.scale(s,s);const q=SHAPE[k];x.lineJoin='round';x.strokeStyle='#fff';x.lineWidth=6;x.stroke(q);if(line){x.strokeStyle=line;x.lineWidth=2.6;x.stroke(q)}x.fillStyle=fill;x.fill(q);if(k=='heart'||k=='drop'){x.fillStyle='rgba(255,255,255,.75)';x.beginPath();x.ellipse(k=='heart'?-5:-2.6,k=='heart'?-6:3,1.7,2.6,k=='heart'?.6:.2,0,TAU);x.fill()}x.restore()}
const glyph=(x,t,X,Y,z,r,f,l,a=1,font="'Dela'")=>{if(a<.12)return;z*=.35+.65*a;x.save();x.translate(X,Y);x.rotate(r);x.font=`400 ${z}px ${font}`;x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';x.strokeStyle='#fff';x.lineWidth=z*.34;x.strokeText(t,0,0);x.strokeStyle=l;x.lineWidth=z*.14;x.strokeText(t,0,0);x.fillStyle=f;x.fillText(t,0,0);x.restore()};
/* side: 0=左 1=右 交互。cb=キャラの箱 */
const slots=(cb,n)=>Array.from({length:n},(_,i)=>{const s=i%2?1:-1,k=(i>>1);return{s,x:clamp(cb.cx+s*(cb.w*.5+12+k*9),16,W-16),y:cb.y+cb.h*(.12+.3*k+(i%2)*.1),i}});
const life=(p,o)=>((p+o)%1+1)%1,fade=q=>Math.min(1,q*7,(1-q)*5);
const FX={
 none(){},
 hearts(x,p,cb){for(const s of slots(cb,6)){const q=life(p,.35+s.i*.37);shp(x,'heart',s.x+4*sin(q+s.i*.3),s.y+cb.h*.25-q*cb.h*.42,(.62+.28*(s.i%3))*(.6+.4*Math.min(1,q*4)),.25*s.s,s.i%3?'#ff5c8f':'#ff8fb4',fade(q),'#a8174f')}},
 sparkle(x,p,cb){for(const s of slots(cb,6)){const q=life(p*2,s.i*.31),k=Math.sin(q*Math.PI);if(k>.05)shp(x,'spark',s.x,s.y,(.45+.6*k)*(s.i%2?1:.8),q*.5,s.i%3==1?'#fff3a0':'#ffd23c',Math.min(1,k*2),'#b56a00')}},
 flowers(x,p,cb){const C=['#ff9ac0','#ffd34d','#8fd0ff'];for(const s of slots(cb,6)){const z=(.75+.12*sin(p+s.i*.2));x.save();x.translate(s.x,s.y+2*sin(p+s.i*.2));x.rotate(.35*sin(p+s.i*.17));x.scale(z,z);for(const[w,c]of[[5,'#fff'],[2.4,'#8a3a5a']]){x.strokeStyle=c;x.lineWidth=w;for(let k=0;k<5;k++){x.beginPath();x.ellipse(Math.cos(k/5*TAU)*6.2,Math.sin(k/5*TAU)*6.2,5,5,0,0,TAU);x.stroke()}}x.fillStyle=C[s.i%3];for(let k=0;k<5;k++){x.beginPath();x.ellipse(Math.cos(k/5*TAU)*6.2,Math.sin(k/5*TAU)*6.2,5,5,0,0,TAU);x.fill()}x.fillStyle=s.i%3==1?'#ff8a3c':'#fff6c2';x.beginPath();x.arc(0,0,4,0,TAU);x.fill();x.restore()}},
 confetti(x,p){const C=['#ff5b6e','#ffc62e','#3fb6ff','#5ad27a','#b07cff'];for(let i=0;i<22;i++){const q=life(p,i*.381),X=12+(i*73%296)+7*sin(q*2+i*.2),Y=-12+q*294;x.save();x.translate(X,Y);x.rotate(i+q*7);x.scale(1,Math.max(.25,Math.abs(cos(q*2+i*.1))));x.fillStyle=C[i%5];x.strokeStyle='#fff';x.lineWidth=2;const r=i%3;if(r){x.beginPath();x.rect(-4,-3,8,6)}else{x.beginPath();x.arc(0,0,4,0,TAU)}x.stroke();x.fill();x.restore()}},
 notes(x,p,cb){const C=['#ff7a3c','#2f8df0','#e8478f'];for(const s of slots(cb,4)){const q=life(p,.3+s.i*.27);shp(x,'note',s.x+5*sin(q*1.5),s.y+cb.h*.2-q*cb.h*.35,.95,.25*sin(q*2),C[s.i%3],fade(q),'#3a1a40')}},
 zzz(x,p,cb){for(let i=0;i<3;i++){const q=life(p,i/3+.1),X=cb.cx+cb.w*.3+q*46+5*sin(q*2),Y=cb.y+cb.h*.24-q*52;glyph(x,'Z',clamp(X,14,W-14),Math.max(16,Y),14+q*20,-.2+.25*sin(q),'#7fb4ff','#24408f',fade(q))}},
 sweat(x,p,cb){for(let i=0;i<3;i++){const q=life(p*2,i*.33);shp(x,'drop',Math.min(W-14,cb.cx+cb.w*(.36+.09*i)+q*12),cb.y+cb.h*(.12+.05*i)+q*q*34,.72+.1*i,-.35,'#7fd0ff',fade(q),'#1f5fae')}},
 tears(x,p,cb){for(let i=0;i<6;i++){const s=i%2?1:-1,q=life(p*2,i*.19);shp(x,'drop',clamp(cb.cx+s*(cb.w*.22+q*cb.w*.34),12,W-12),cb.y+cb.h*.4-Math.sin(q*2.6)*22+q*q*70,.6+.2*(i%3)/2,s*-.5,'#79c9ff',fade(q),'#1f5fae')}},
 anger(x,p,cb){const z=1+.18*sin(p*3),X=Math.min(W-26,cb.cx+cb.w*.4),Y=Math.max(24,cb.y+cb.h*.1);x.save();x.translate(X,Y);x.scale(z,z);x.lineCap='round';for(const[w,c]of[[11,'#fff'],[5.4,'#e0202e']]){x.strokeStyle=c;x.lineWidth=w;for(let k=0;k<4;k++){x.save();x.rotate(k*Math.PI/2);x.beginPath();x.moveTo(4,-14);x.quadraticCurveTo(4,-4,14,-4);x.stroke();x.restore()}}x.restore();FX.steam(x,p,cb)},
 steam(x,p,cb){for(let i=0;i<4;i++){const s=i%2?1:-1,q=life(p*2,i*.25);x.save();x.fillStyle='#fff';x.strokeStyle='#8c93a8';x.lineWidth=2.4;x.beginPath();const X=clamp(cb.cx+s*(cb.w*.42+q*26),14,W-14),Y=cb.y+cb.h*.2-q*14,r=(5+7*q)*fade(q);x.arc(X,Y,r,0,TAU);x.arc(X+s*r*.9,Y-r*.4,r*.75,0,TAU);x.stroke();x.fill();x.restore()}},
 burst(x,p,cb){const cx=cb.cx,cy=cb.y+cb.h*.5;for(let i=0;i<18;i++){const a=(i+.5)/18*TAU,k=.5+.5*sin(p*2+i*.5),r0=Math.max(cb.w,cb.h)*.56+6*k,r1=r0+18+14*k;x.save();x.translate(cx,cy);x.rotate(a);x.lineJoin='round';x.beginPath();x.moveTo(r0,0);x.lineTo(r1,-4.6);x.lineTo(r1,4.6);x.closePath();x.strokeStyle='#fff';x.lineWidth=4;x.stroke();x.fillStyle=i%2?'#ffb700':'#ff6a2b';x.fill();x.restore()}},
 speed(x,p,cb){for(let i=0;i<9;i++){const q=life(p*2,i*.37),Y=cb.y+cb.h*(.08+.1*i),X=W-10-q*W*.9;x.save();x.lineCap='round';x.beginPath();x.moveTo(X,Y);x.lineTo(X+(34+12*(i%3))*fade(q),Y);x.strokeStyle='#fff';x.lineWidth=8;x.stroke();x.strokeStyle='#4aa8ff';x.lineWidth=3.6;x.stroke();x.restore()}},
 question(x,p,cb){for(let i=0;i<3;i++){const s=i%2?-1:1;glyph(x,'？',clamp(cb.cx+s*(cb.w*.44+8+6*i),20,W-20),Math.max(22,cb.y+cb.h*(.12+.14*i)-6*Math.max(0,sin(p*2-i*.2))),30-4*i,.22*s+.1*sin(p+i*.2),['#ffb52e','#3fa4ff','#ff6f9c'][i],'#3a2440')}},
 exclaim(x,p,cb){for(const s of[-1,1]){const k=Math.max(0,sin(p*2+(s>0?0:.12)));glyph(x,'！',clamp(cb.cx+s*(cb.w*.5+12),18,W-18),Math.max(26,cb.y+cb.h*.2-7*k),34+6*k,.2*s,'#ff4a3d','#6b0d14')}},
 bubbles(x,p){for(let i=0;i<9;i++){const q=life(p,i*.381),X=16+(i*97%288)+5*sin(q*2),Y=276-q*280,r=(6+(i%4)*2.4)*fade(q);x.save();x.beginPath();x.arc(X,Y,r,0,TAU);x.fillStyle='rgba(190,232,255,.75)';x.fill();x.strokeStyle='#5fb4e8';x.lineWidth=2;x.stroke();x.fillStyle='#fff';x.beginPath();x.arc(X-r*.35,Y-r*.35,r*.28,0,TAU);x.fill();x.restore()}},
 petals(x,p){for(let i=0;i<12;i++){const q=life(p,i*.381);shp(x,'petal',14+(i*83%292)+16*sin(q+i*.13),-10+q*292,.62+.1*(i%3),q*6+i,i%2?'#ffc0d6':'#ffa3c4',1,'#d96a96')}},
 snow(x,p){for(let i=0;i<14;i++){const q=life(p,i*.381),r=2.6+(i%4)*1.1;x.beginPath();x.arc(10+(i*83%300)+7*sin(q+i*.2),-8+q*286,r,0,TAU);x.fillStyle='#fff';x.strokeStyle='#8fc3ee';x.lineWidth=2.4;x.stroke();x.fill()}},
 fire(x,p,cb){for(let i=0;i<9;i++){const X=cb.cx+(i/8-.5)*cb.w*1.25,k=.75+.35*Math.abs(sin(p*2+i*.31)),h=(48-Math.abs(i-4)*5)*k,b=cb.y+cb.h+3;for(const[z,c]of[[1.18,'#fff'],[1,'#ff5a1f'],[.58,'#ffcb2e']]){x.beginPath();x.moveTo(X-13*z,b);x.quadraticCurveTo(X-15*z,b-h*.5*z,X+4*sin(p*2+i*.2),b-h*z);x.quadraticCurveTo(X+15*z,b-h*.5*z,X+13*z,b);x.closePath();x.fillStyle=c;x.fill()}}},
 gloom(x,p,cb){for(let i=0;i<6;i++){const X=cb.cx+cb.w*(-.02+.085*i),Y=Math.max(4,cb.y-2),h=26+14*Math.abs(sin(p*1+i*.23));x.lineCap='round';x.beginPath();x.moveTo(X,Y);x.lineTo(X,Y+h);x.strokeStyle='#fff';x.lineWidth=6;x.stroke();x.strokeStyle='#5b62a8';x.lineWidth=2.8;x.stroke()}}
};
const BACK=new Set(['burst','fire','speed']);const EFFECTS=Object.keys(FX);

/* ---------- 1つのスタンプの全コマ ---------- */
function down(src,w,h){const m=mk(w,h),x=m.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);return m}
function frames(sp,st,opt={}){
 const w=W,h=H,m=M[st.motion]||M.bounce,style={font:st.font||'pop',color:st.color||'orange',anim:st.textAnim||'wave'},ex=opt.power||1;
 const big=mk(w*S,h*S),x=big.getContext('2d');x.scale(S,S);
 const txt=opt.noText?'':(st.t||'').trim(),pos=st.pos||'bottom';let L=null;
 if(txt)L=layoutText(x,txt,style,w-22,txt.includes('\n')?92:70);
 const lift=style.anim=='hop'?12:style.anim=='wave'?6:4,th=L?L.h:0;
 const ov=L?th*.2:0,area={x:26,w:w-52,y:pos=='top'&&L?th+4-ov:4,h:0};area.h=h-area.y-(pos=='bottom'&&L?th+4-ov:4);
 if(opt.square){area.x=30;area.w=w-60}
 const fit=fitChar(sp,m,ex,area),cb={w:Math.min(w,(sp.w/sp.ch)*fit.s),h:fit.s,cx:fit.x+((sp.w/2-sp.ax)/sp.ch)*fit.s,y:fit.y-fit.s};
 const top=pos=='top'?5+(L&&style.anim!='stamp'?lift*.5:0):h-th-4,rot=opt.rot===undefined?((st.t||'').length%2?-.025:.02):0;
 const tex=upload(sp),out=[],fx=FX[st.fx]||FX.none;
 for(let f=0;f<N;f++){const p=f/N;x.clearRect(0,0,w,h);
  if(BACK.has(st.fx))fx(x,p,cb);
  warp(tex[poseAt(m,p,tex.length)],sp,m,p,ex,fit);x.drawImage(glc,0,0,w,h);
  if(!BACK.has(st.fx))fx(x,p,cb);
  if(L)drawText(x,L,style,p,w/2,top,rot);
  out.push(down(big,w,h))}
 tex.forEach(t=>gl.deleteTexture(t));
 return{frames:out,sec:m.sec};
}
/* メイン画像 240×240 */
function mainFrames(sp,st){const r=frames(sp,{...st,t:''},{noText:true}),k=[];for(const f of r.frames){const c=mk(240,240),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(f,25,0,270,270,0,0,240,240);k.push(c)}return{frames:k,sec:r.sec}}
function tabImage(sp){const t=sp.tex[0],c=mk(96,74),x=c.getContext('2d');x.imageSmoothingQuality='high';
 // 顔がわかるように上のほうを大きく
 const s0=Math.min(96/t.width,74/(t.height*.72));let src=t;while(src.width*.5>t.width*s0){src=down(src,src.width>>1,src.height>>1)}
 const w=t.width*s0,h=t.height*s0;x.drawImage(src,(96-w)/2,1,w,h);return c}

/* ---------- APNG書き出し ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c}return t})();
const crc=b=>{let c=~0;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return~c>>>0};
const u32=(b,o,v)=>{b[o]=v>>>24;b[o+1]=v>>>16;b[o+2]=v>>>8;b[o+3]=v};
function chunk(type,data){const b=new Uint8Array(12+data.length);u32(b,0,data.length);for(let i=0;i<4;i++)b[4+i]=type.charCodeAt(i);b.set(data,8);u32(b,8+data.length,crc(b.subarray(4,8+data.length)));return b}
const zlib=async u=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
function filt(px,w,h,bpp){const L=w*bpp,o=new Uint8Array((L+1)*h),t=[0,1,2,3,4].map(()=>new Uint8Array(L));
 for(let y=0;y<h;y++){let best=0,bs=1e12;for(let k=0;k<5;k++){let s=0;const T=t[k];for(let i=0;i<L;i++){const c=px[y*L+i],a=i>=bpp?px[y*L+i-bpp]:0,b=y?px[(y-1)*L+i]:0,d=y&&i>=bpp?px[(y-1)*L+i-bpp]:0;let v;
   if(k==0)v=c;else if(k==1)v=c-a;else if(k==2)v=c-b;else if(k==3)v=c-((a+b)>>1);else{const q=a+b-d,pa=Math.abs(q-a),pb=Math.abs(q-b),pc=Math.abs(q-d);v=c-(pa<=pb&&pa<=pc?a:pb<=pc?b:d)}v&=255;T[i]=v;s+=v<128?v:256-v}if(s<bs){bs=s;best=k}}o[y*(L+1)]=best;o.set(t[best],y*(L+1)+1)}return o}
/* 256色パレット（中央値分割→近い色）。全コマ共通 */
function palette(list){const hist=new Map();for(const d of list)for(let i=0;i<d.length;i+=4){const a=d[i+3];const k=a<8?0:((d[i]>>2)<<18|(d[i+1]>>2)<<12|(d[i+2]>>2)<<6|(a>>2))+1;hist.set(k,(hist.get(k)||0)+1)}
 const pts=[];for(const[k,n]of hist)if(k){const v=k-1;pts.push([(v>>>18&63)*4.05,(v>>12&63)*4.05,(v>>6&63)*4.05,(v&63)*4.05,Math.sqrt(n)])}
 let bx=[pts];const rng=b=>{let r=0,ax=0;for(let k=0;k<4;k++){let a=1e9,z=-1;for(const p of b){if(p[k]<a)a=p[k];if(p[k]>z)z=p[k]}if((z-a)*(k==1?1.2:1)>r){r=(z-a)*(k==1?1.2:1);ax=k}}return[r,ax]};
 let sc=bx.map(b=>[b,...rng(b)]);while(sc.length<255){let bi=-1,bv=0;sc.forEach((s,i)=>{const v=s[1]*Math.cbrt(s[0].reduce((q,p)=>q+p[4],0));if(s[0].length>1&&v>bv){bv=v;bi=i}});if(bi<0)break;const[b,,ax]=sc[bi];b.sort((p,q)=>p[ax]-q[ax]);const tot=b.reduce((q,p)=>q+p[4],0);let a=0,c=0;while(c<b.length-1&&a+b[c][4]<=tot/2){a+=b[c][4];c++}c=Math.max(1,c);const l=b.slice(0,c),r=b.slice(c);sc.splice(bi,1,[l,...rng(l)],[r,...rng(r)])}
 const pal=[[0,0,0,0]];for(const[b]of sc){const t=[0,0,0,0];let n=0;for(const p of b){n+=p[4];for(let k=0;k<4;k++)t[k]+=p[k]*p[4]}pal.push(t.map(v=>Math.min(255,Math.round(v/n))))}
 const cache=new Map();const near=(r,g,b,a)=>{const k=(r>>2)*262144+(g>>2)*4096+(b>>2)*64+(a>>2);let c=cache.get(k);if(c!==undefined)return c;let bd=1e9;for(let i=1;i<pal.length;i++){const q=pal[i],e=(r-q[0])**2*.8+(g-q[1])**2*1.3+(b-q[2])**2*.6+(a-q[3])**2*1.6;if(e<bd){bd=e;c=i}}cache.set(k,c);return c};
 return{pal,near}}
async function apng(cs,sec,loops,limit=960000){
 const w=cs[0].width,h=cs[0].height,D=cs.map(c=>c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data);
 // 同じ絵が続くと1コマにまとめられて弾かれるので数えておく
 let distinct=1;for(let i=1;i<D.length;i++){let s=0;const a=D[i],b=D[i-1];for(let k=0;k<a.length;k+=4)if(a[k]!=b[k]||a[k+1]!=b[k+1]||a[k+3]!=b[k+3]){s=1;break}distinct+=s}
 const make=async(pp,st=0)=>{const ihdr=new Uint8Array(13);u32(ihdr,0,w);u32(ihdr,4,h);ihdr[8]=8;ihdr[9]=pp?3:6;const parts=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr)];
  const ac=new Uint8Array(8);u32(ac,0,D.length);u32(ac,4,loops);parts.push(chunk('acTL',ac));
  if(pp){const P=new Uint8Array(pp.pal.length*3),T=new Uint8Array(pp.pal.length);pp.pal.forEach((c,i)=>{P.set(c.slice(0,3),i*3);T[i]=c[3]});parts.push(chunk('PLTE',P),chunk('tRNS',T))}
  let seq=0;for(let i=0;i<D.length;i++){const fc=new Uint8Array(26);u32(fc,0,seq++);u32(fc,4,w);u32(fc,8,h);const ms=Math.round(sec*1000/D.length);fc[20]=ms>>8;fc[21]=ms;fc[22]=1000>>8;fc[23]=1000&255;fc[24]=0;fc[25]=0;parts.push(chunk('fcTL',fc));
   let z;if(pp){const d=D[i],ix=new Uint8Array(w*h);for(let k=0,j=0;k<d.length;k+=4,j++)ix[j]=d[k+3]<8?0:pp.near(d[k],d[k+1],d[k+2],d[k+3]);const o=new Uint8Array((w+1)*h);for(let y=0;y<h;y++)o.set(ix.subarray(y*w,y*w+w),y*(w+1)+1);z=await zlib(o)}
   else{const d=new Uint8Array(D[i]);for(let k=0;k<d.length;k+=4){const a=d[k+3];if(a<4){d[k]=d[k+1]=d[k+2]=d[k+3]=0;continue}if(st){for(let q=0;q<3;q++){const L=k%(w*4)?Math.abs(d[k+q]-d[k-4+q]):99;d[k+q]=L<=st?d[k-4+q]:Math.min(255,Math.round(d[k+q]/st)*st)}if(a<252)d[k+3]=Math.min(255,Math.round(a/st/2)*st*2);else d[k+3]=255}}z=await zlib(filt(d,w,h,4))}
   if(i){const f=new Uint8Array(z.length+4);u32(f,0,seq++);f.set(z,4);parts.push(chunk('fdAT',f))}else parts.push(chunk('IDAT',z))}
  parts.push(chunk('IEND',new Uint8Array(0)));return new Blob(parts,{type:'image/png'})};
 let b=await make(null),mode='フルカラー';const f0=b.size;for(const q of[4,7,10]){if(b.size<=limit)break;if(q==4&&b.size>limit*1.9)continue;if(q==7&&f0>limit*2.4)continue;b=await make(null,q);mode='高画質圧縮'+q}
 if(b.size>limit){b=await make(palette(D));mode='256色'}
 return{blob:b,mode,f0,distinct,bytes:b.size,sec,loops,w,h,n:D.length};
}
const loopsFor=sec=>sec==1?4:sec==2?2:1;
window.UGO={W,H,N,cutout,sprite,frames,mainFrames,tabImage,apng,loopsFor,MOTIONS,EFFECTS,TANIMS:Object.keys(TANIM),FONTS:Object.keys(FONT),COLORS:Object.keys(COL),COL};
})();
