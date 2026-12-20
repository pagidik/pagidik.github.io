/* Draftline · a hand-built coast, road projection and low-poly coupe. */
window.DraftArt=(()=>{
'use strict';
const tau=Math.PI*2, clamp=(n,l,h)=>Math.max(l,Math.min(h,n)), mix=(a,b,t)=>a+(b-a)*t;
function seeded(n){return()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296}}
function canvas(w,h){const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c}
function poly(ctx,points,fill){
  ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);ctx.closePath();ctx.fillStyle=fill;ctx.fill()
}
function line(ctx,points,color,l=1){
  ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);ctx.strokeStyle=color;ctx.lineWidth=l;ctx.stroke()
}
function gradient(ctx,x,y,w,h,keys){const g=ctx.createLinearGradient(x,y,w,h);for(const [v,c] of keys)g.addColorStop(v,c);return g}
function pool(ctx,x,y,w,h,stops){
  ctx.save();ctx.translate(x,y);ctx.scale(w,h);
  const g=ctx.createRadialGradient(0,0,0,0,0,1);
  for(const [v,c] of stops)g.addColorStop(v,c);
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
}
function disc(ctx,x,y,r,fill){ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=fill;ctx.fill()}
function range(rng,a,b){return a+rng()*(b-a)}
function hash(n){const x=Math.sin(n*773.77)*17379.137;return x-Math.floor(x)}
function noise(x,seed){
 const n=Math.floor(x),t=x-n;
 return mix(hash(n+seed),hash(n+seed+1),t)
}
function ridge(x,seed){
 return .58*noise(x*7,seed)+.22*noise(x*17,seed+7)+.1*noise(x*41,seed+9)+.06*noise(x*129,seed+11)+.04*noise(x*414,seed+20)
}
// Draw the distant layers once. Distances are measured in frame heights.
function landscape(w,h,horizon,sunX,{hero=false,portrait=false}={}){
 const c=canvas(w,h),ctx=c.getContext('2d'),rnd=seeded(18524),s=h/1000;
 const sky=gradient(ctx,0,0,0,horizon,[
  [0,'#060e1c'],[.32,'#112342'],[.57,'#324677'],[.71,'#77557f'],[.84,'#d46376'],[1,'#ffad67']
 ]);
 ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 const sunR=h*(hero?(portrait?.11:.145):.107),sunY=horizon-sunR*.98;
 pool(ctx,sunX,sunY,h*.86,h*.45,[[0,'#ffb77c'],[.28,'#ff7d6bdc'],[.62,'#ee565533'],[1,'#fd325900']]);
 for(let i=0;i<w*h/910;i++){
  const x=rnd()*w,y=rnd()*horizon*.78,q=rnd()**4;
  const a=(.3+q*.6)*(.95-y/horizon);
  disc(ctx,x,y,(.25+q*.9)*s,'rgba(211,229,255,'+a+')');
  if(q>.985){
   const r=range(rnd,2,5)*s;
   line(ctx,[[x-r*1.6,y],[x+r*1.6,y]],'rgba(209,222,255,'+a*.61+')',s*.5);
   line(ctx,[[x,y-r],[x,y+r]],'rgba(209,222,255,'+a*.6+')',s*.5)
  }
 }
 // Long, almost level bands of cloud sit behind the peaks.
 for(let i=0;i<230;i++){
  const x=rnd()*w,y=horizon*(.3+.61*rnd()**.48),l=h*(.015+.46*rnd()**3),r=s*(1+13*rnd()**4);
  const pts=[];
  for(let j=0;j<=22;j++){
   let t=j/22;
   pts.push([x+l*(t-.5),y-r*ridge(t,i+3)*Math.sin(t*Math.PI)-j*.15*s])
  }
  for(let j=22;j>=0;j--)pts.push([x+l*(j/22-.5),y+.3*r*Math.sin(j/22*Math.PI)-j*.15*s]);
  poly(ctx,pts,i%3?'#17234127':'#ffb2943d')
 }
 pool(ctx,sunX,sunY,sunR*2.3,sunR*2.3,[[0,'#fff9b9'],[.45,'#ffba76a6'],[1,'#ff773300']]);
 const light=gradient(ctx,0,sunY-sunR,0,sunY+sunR,[[0,'#fff1bd'],[.44,'#ffd78f'],[.82,'#ff8562'],[1,'#ff604e']]);
 disc(ctx,sunX,sunY,sunR,light);
 ctx.save();ctx.beginPath();ctx.arc(sunX,sunY,sunR,0,tau);ctx.clip();
 for(let i=0;i<7;i++) {
   let y=sunY+(-.03+.129*i)*sunR;
   ctx.fillStyle='#c7545c8c';ctx.fillRect(sunX-sunR,y,sunR*2,(.007+i*.004)*sunR);
 }
 ctx.restore();
 for(const side of [-1,1]){
  for(let i=0;i<15;i++){
   const x=sunX+side*sunR*range(rnd,.45,2.25),y=sunY+sunR*range(rnd,-.65,.9),r=rnd()*.87*sunR;
   poly(ctx,[[x-r,y],[x+.05*r,y-.03*r],[x+.39*r,y-.045*r],[x+.6*r,y-.04*r],[x+r,y-.012*r]], i%2?'#ffb57db9':'#ffd69695')
  }
 }
 // Four depth planes of receding volcanic rock.
 const palettes=[['#995679','#ce6878'],['#624671','#9f5275'],['#36365b','#58395d'],['#151e39','#2a2848']];
 for(let k=0;k<4;k++){
  const [top,base]=palettes[k];
  const pts=[[0,horizon]],amounts=[.185,.164,.199,.223];
  for(let x=0;x<=w+2*s;x+=1.5*s){
   const u=(x-sunX)/h;
   const valley=clamp(.12+Math.abs(u)*2.6,.08,1.3);
   const openness=hero?clamp(.4+Math.abs(u-.025*k)*3.4-.18*k,0,1):valley;
   const relief=ridge(u*(.75+.17*k)+.1*k,21+k*81);
   const peak=Math.max(0,h*(amounts[k]*(.16+.96*relief)*openness+.011*(3-k)-k*.011));
   const y=horizon-peak;
   pts.push([x,y])
  }
  pts.push([w,horizon]);
  poly(ctx,pts,gradient(ctx,0,horizon-.19*h,0,horizon,[[0,top],[1,base]]));
  if(k<3)line(ctx,pts.slice(1,-1),'#ffbaa65e',s*.7)
 }
 // Building silhouettes, stepped crowns, TV antennae and small lit windows.
 const towers=Math.floor(w/h*127);
 for(let layer=0;layer<3;layer++){
  for(let i=0;i<towers;i++){
   const x=range(rnd,-.01*w,w),u=(x-sunX)/h;
   const downtown=.16+.9*Math.exp(-(((u-.09)*5)**2))+.76*Math.exp(-(((u+.46)*7)**2));
   const bh=h*(.006+.078*(rnd()**2.5)*downtown)*(1+.28*layer),bw=Math.max(2*s,(7+19*rnd())*s);
   const y=horizon-bh;
   const dark=['#573653','#312745','#111d35'][layer];
   ctx.fillStyle=dark;ctx.fillRect(x,y,bw,bh+2*s);
   ctx.fillStyle=layer===2?'#25324c':'#70445d';
   ctx.fillRect(x+(x>sunX?0:bw*.78),y,bw*.22,bh);
   if(bh>52*s){
    ctx.fillStyle=dark;ctx.fillRect(x+bw*.14,y-5*s,bw*.7,6*s);
    if(rnd()<.4){
     ctx.fillRect(x+bw*.46,y-20*s,s,20*s);disc(ctx,x+bw*.46,y-20*s,1.5*s,'#fb5953');
     if(rnd()<.24)ctx.fillRect(x+bw*.17,y-12*s,s*.66,12*s)
    }
   }
   for(let row=4*s;row<bh-2*s;row+=4*s){
    for(let col=2*s;col<bw-1.2*s;col+=3.4*s){
     if(rnd()>.22)continue;
     ctx.fillStyle=['#ffc096cd','#89c1ff8c','#d8edff85','#ff8756bb'][Math.floor(rnd()*4)];
     ctx.fillRect(x+col,y+row,1.18*s,1.28*s)
    }
   }
   if(bh>34*s&&rnd()<.28){
    ctx.fillStyle=rnd()<.42?'#ff504c':'#b7d6f995';ctx.fillRect(x+bw*.08,y+2*s,bw*.8,s*1.5)
   }
  }
 }
 const water=gradient(ctx,0,horizon,0,horizon+h*.135,[[0,'#332b51'],[.25,'#192342'],[1,'#080e1e']]);
 ctx.fillStyle=water;ctx.fillRect(0,horizon,w,h);
 pool(ctx,sunX,horizon+.024*h,h*.29,h*.052,[[0,'#ffba763c'],[1,'#ff845500']]);
 for(let n=0;n<w/h*1020;n++){
  const pos=Math.pow(rnd(),2),x=rnd()*w,y=horizon+h*.13*pos;
  const sunColor=Math.abs(x-sunX)<h*.11*rnd();
  ctx.fillStyle=sunColor?'#ffaf6eab':rnd()<.52?'#6083b144':'#ff6b5e5e';
  ctx.fillRect(x,y,(1+rnd()*10)*s,.9*s)
 }
 // A sparse field of lights ties the water to the road.
 for(let i=0;i<w/h*81;i++){
  const x=rnd()*w,y=horizon+range(rnd,1,8)*s,r=range(rnd,.48,1.4)*s;
  const bright=rnd()<.5;
  pool(ctx,x,y,5*r,4*r,[[0,bright?'#ff6b367e':'#559aff63'],[1,'#ffffff00']]);
  disc(ctx,x,y,r,bright?'#ffc085':'#d9eeff')
 }
 return c
}

// A 3D ribbon, projected with the same shifted perspective lens as the cars.
function project(lens,x,z,y=0){return [lens.cx+x*lens.f/z,lens.cy+(lens.alt-y)*lens.f/z]}
function road(ctx,lens,rows,hero=false,curvature=null){
 const {w,h,cy,cx,f,alt}=lens,s=h/1000;
 const strip=(a,b,fill,high=0,low=high)=>{
  const pts=[];
  for(const r of rows)pts.push(r.xy(a,high));
  for(let i=rows.length-1;i>=0;i--)pts.push(rows[i].xy(b,low));
  poly(ctx,pts,fill)
 };
 const segment=(r,t,a,b,fill,y=0)=>poly(ctx,[r.xy(a,y),r.xy(b,y),t.xy(b,y),t.xy(a,y)],fill);
 strip(-8.6,8.6,'#0b1123');
 strip(-7.6,7.6,gradient(ctx,0,cy,0,h,[[0,'#675066'],[.15,'#333044'],[.48,'#172235'],[1,'#0c1121']]));
 strip(-7.65,-7.2,'#2f3b55');strip(7.2,7.65,'#2e3446');
 const mid=rows[Math.min(rows.length-1,Math.floor(rows.length*.45))].xy(0,0);
 ctx.save();
 const clip=[...rows.map(r=>r.xy(-7.2,0)),...rows.slice().reverse().map(r=>r.xy(7.2,0))];
 ctx.beginPath();for(const p of clip)ctx.lineTo(...p);ctx.closePath();ctx.clip();
 pool(ctx,cx,cy+h*.075,h*.21,h*.49,[[0,'#ff966443'],[.33,'#fb725125'],[1,'#ff784400']]);
 for(let n=0;n<(hero?52:11);n++){
  const x=(hash(n+84)-.5)*14.4;
  const tint=n%4?'#11162c21':'#6576a621';
  strip(x,x+.018+.18*hash(n),tint)
 }
 for(const lane of [-5.62,-.68,4.74]){
  for(let i=0;i<3;i++){
   const x=lane+i*.26;
   strip(x,x+.34,'#060b1811')
  }
 }
 ctx.restore();
 for(const side of [-1,1]){
  strip(7.03*side,7.18*side,'#b5b5c0');
  strip(6.83*side,6.88*side,'#e7816b');
  strip(7.5*side,7.68*side,'#141b2e',0,.43);
  strip(7.5*side,7.68*side,'#68759c',.43,.51);
  for(let i=1;i<rows.length;i++){
   const r=rows[i-1],t=rows[i],u=(t.arc+r.arc)/2;
   if((u%8+8)%8<4)segment(r,t,7.2*side,7.5*side,'#d5664e');
   if(curvature&&side*curvature(u)>.010)
     segment(r,t,6.49*side,7.04*side,(u%8+8)%8<4?'#f25a42':'#f4decb');
   if((u%11+11)%11<4.4)segment(r,t,2.32*side,2.45*side,side>0?'#f5d4b6':'#aaa7ae');
   if(Math.floor(r.arc/5.6)!==Math.floor(t.arc/5.6)){
    const [x,y]=t.xy(side*7.61,.91),k=f/t.z;
    if(x<0||x>w||k<=0)continue;
    ctx.fillStyle='#0a1020';ctx.fillRect(x-.06*k,y,.12*k,.52*k);
    ctx.fillStyle=side>0?'#ffc789':'#a3caff';ctx.fillRect(x-.053*k,y,.106*k,.136*k);
    pool(ctx,x,y+.05*k,.24*k,.24*k,[[0,side>0?'#ff744584':'#75aaff83'],[1,'#55233500']])
   }
  }
  strip(7.5*side,7.65*side,'#273451',.615,.735);
  strip(7.51*side,7.52*side,side>0?'#ff9c65':'#85b9ef',.7,.742);
  strip(7.5*side,7.52*side,side>0?'#ff6848':'#8fa2cc',.14,.182)
 }
 if(hero){
  const rnd=seeded(263);
  ctx.save();ctx.beginPath();for(const p of clip)ctx.lineTo(...p);ctx.closePath();ctx.clip();
  for(let i=0;i<1350;i++){
    const a=rnd()**1.9,z=alt*f/(h-cy)+a*30;
    const r=rows.reduce((u,v)=>Math.abs(u.z-z)<Math.abs(v.z-z)?u:v,rows[0]);
    const offset=range(rnd,-7.25,7.25);
    const [x,y]=r.xy(offset,0);
    if(y>=h||x<=0||x>=w)continue;
    const len=range(rnd,2,54)*s,bright=i%6===1;
    line(ctx,[[x,y],[x+(mid[0]-x)*len/w,y+(cy-y)*len/w]],bright?'#dba79e26':'#060b172a',s*.5+rnd()*s)
  }
  ctx.restore()
 }
}
function coupe(color=0xff6042,full=true){
 const T=window.T,group=new T.Group(),coords=[],colors=[],normals=[],emits=[],glows=[];
 const rgb=hex=>new T.Color(hex);
 function face(hex,pts,hot=false){
  const tint=rgb(hex),v=pts.map(p=>new T.Vector3(...p));
  const normal=new T.Vector3().subVectors(v[1],v[0]).cross(new T.Vector3().subVectors(v[2],v[0])).normalize();
  for(let n=2;n<pts.length;n++){
   for(const i of [0,n-1,n]){
    (hot?emits:coords).push(...pts[i]);(hot?glows:colors).push(tint.r,tint.g,tint.b);
    if(!hot)normals.push(normal.x,normal.y,normal.z)
   }
  }
 }
 function box(x,y,z,w,h,l,col,hot=false){
  const points=[];
  for(let i=0;i<8;i++)points.push([x+w*((i&1)-.5),y+h*(((i>>1)&1)-.5),z+l*((i>>2)-.5)]);
  for(const poly of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])face(col,poly.map(i=>points[i]),hot)
 }
 const steel=0xb9d0e5,ink=0x0c1020,black=0x030713,trim=0x242b44;
 // Sections run front to back. Each rail has a height and offset.
 const rails=[
  [-2.62, .92,.34,.49,.54],[-2.4,1.065,.38,.61,.63],[-1.72,1.15,.43,.77,.73],[-1.04,1.115,.44,.76,.79],
  [-.34,1.06,.42,.72,.765],[.33,1.065,.42,.74,.77],[1.08,1.18,.44,.82,.855],[1.7,1.2,.43,.88,.884],[2.39,1.15,.44,.80,.853]
 ];
 const rings=rails.map(([z,x,belt,shoulder,deck])=>[[-x*.9,.178,z],[-x,.3,z],[-x,belt,z],[-x*.957,shoulder,z],[-x*.8,deck,z],[0,deck+.018,z],[x*.8,deck,z],[x*.957,shoulder,z],[x,belt,z],[x,.3,z],[x*.9,.178,z]]);
 for(let i=1;i<rings.length;i++){
  const [a,b]=[rings[i-1],rings[i]];
  for(let j=0;j<a.length-1;j++){
   face((j===0||j===9)?trim:color,[a[j],b[j],b[j+1],a[j+1]]);
  }
 }
 face(color,rings[0]);face(color,rings.at(-1).slice().reverse());
 // Cabin includes an inclined windshield, a wrapped roof rail and blind quarter panels.
 const cabin=[[-1.29,.89,.757],[-.35,.72,1.245],[-.192,.695,1.29],[.65,.702,1.308],[.76,.748,1.266],[1.66,.956,.87]];
 for(let i=1;i<cabin.length;i++){
  const [z,x,y]=cabin[i-1],[Z,X,Y]=cabin[i];
  face(i===1?0x516687:i===5?0x243452:color,[[-x,y,z],[-X,Y,Z],[X,Y,Z],[x,y,z]]);
  for(const sign of [-1,1]){
   const a=sign*x,b=sign*X,e=sign*.045;
   face(i===5?0x101629:0x243657,[[a,y,z],[b,Y,Z],[sign*.978,.744,Z],[sign*.978,.744,z]]);
   face(color,[[a,y+.005,z],[b,Y+.005,Z],[b-e,Y+.013,Z],[a-e,y+.013,z]]);
   face(color,[[a,y+.005,z],[b,Y+.005,Z],[b+e,Y-.043,Z],[a+e,y-.043,z]]);
  }
 }
 for(const sign of [-1,1]){
  face(color,[[sign*.704,1.311,.56],[sign*.98,.789,.838],[sign*1.038,.872,1.77],[sign*.755,1.266,.765]]);
  face(ink,[[sign*.718,1.285,.416],[sign*.986,.756,.534],[sign*.971,.756,.618],[sign*.727,1.286,.503]]);
  face(0x86a7d8,[[sign*.77,1.182,-.245],[sign*.992,.81,.12],[sign*.992,.81,.228],[sign*.77,1.185,-.17]]);
  face(0xf8bc84,[[sign*.774,1.157,-.25],[sign*.979,.832,-.84],[sign*1.002,.79,-.96],[sign*.744,1.193,-.32]]);
  // Wide side skirts, intake and aerodynamic kick.
  box(sign*1.075,.223,0,.11,.13,2.44,ink);
  box(sign*1.134,.24,0,.023,.035,2.3,0xfbb589,true);
  face(ink,[[sign*1.084,.352,.44],[sign*1.18,.39,1.15],[sign*1.15,.771,1.17],[sign*1.065,.665,.36]]);
  face(color,[[sign*1.115,.365,.42],[sign*1.182,.403,1.163],[sign*1.184,.447,1.156],[sign*1.095,.493,.48]]);
  box(sign*1.082,.89,-.713,.21,.049,.08,ink);
  box(sign*1.182,.93,-.739,.23,.115,.19,color);
  box(sign*1.182,.918,-.636,.194,.09,.016,0x1c3045);
  if(full){
   box(sign*.729,.94,2.122,.075,.24,.23,black);
   box(sign*1.159,1.056,2.14,.034,.162,.367,ink);
   box(sign*1.164,1.116,2.13,.038,.04,.344,color);
   box(sign*1.067,.568,-.075,.024,.045,.248,ink)
  }
 }
 // Tail, heat extractors, lower valance, exhaust tips and diffuser.
 box(0,.34,2.4,2.26,.19,.102,ink);
 box(0,.179,2.431,2.27,.096,.23,black);
 box(0,.667,2.407,2.22,.287,.088,black);
 box(0,.442,2.466,2.29,.07,.1,color);
 box(0,.413,2.521,2.14,.02,.014,0x87483d,true);
 box(0,.747,2.47,2.167,.044,.014,0xff1e1f,true);
 box(0,.754,2.479,2.146,.011,.01,0xffcd83,true);
 for(const sign of [-1,1]){
  box(sign*.731,.649,2.468,.69,.101,.028,0xff2123,true);
  box(sign*.731,.67,2.484,.66,.037,.014,0xffaa80,true);
  for(let i=0;i<4;i++)box(sign*(.51+i*.145),.639,2.493,.016,.138,.014,0x4c121b,true);
  box(sign*.858,.279,2.433,.424,.166,.12,black);
  for(let n=0;n<2;n++){
   const X=sign*(.8+n*.161);
   box(X,.291,2.503,.138,.101,.063,0x8d8a98);
   box(X,.291,2.538,.108,.073,.024,black);
  }
 }
 for(let i=-3;i<=3;i++)box(i*.167,.188,2.435,.018,.112,.217,0x12192b);
 if(full){
  box(0,1.04,2.11,2.319,.058,.276,black);
  box(0,1.075,2.105,2.296,.018,.25,color);
  for(const [cx,width] of [[-.335,.159],[-.177,.033]]){
   const l=cx-width/2,r=cx+width/2;
   const ivory=0xffe1b2;
   box(cx,1.087,2.109,width,.006,.237,ivory,true);
   face(ivory,[[l,1.297,-.192],[r,1.297,-.192],[r,1.318,.65],[l,1.318,.65]],true);
   face(ivory,[[l,.91,1.70],[r,.91,1.70],[r,.883,2.389],[l,.883,2.389]],true);
   face(ivory,[[l,.88,2.393],[r,.88,2.393],[r,.806,2.393],[l,.806,2.393]],true);
  }
  for(let i=0;i<3;i++)face(0xfedeae,[[1.08,.311,-.93+.118*i],[1.067,.69,-.748+.118*i],[1.065,.69,-.673+.118*i],[1.08,.311,-.855+.118*i]],true);
  for(let i=0;i<6;i++){
   const z=.885+i*.142;
   box(0,1.237-(z-.885)*.428,z,1.5+.39*(z-.885),.031,.082,0x08132c)
  }
  box(0,.584,2.465,.484,.18,.036,0x1e283c);
  const tag=canvas(256,88),ctx=tag.getContext('2d');ctx.fillStyle='#fcdb9c';ctx.fillRect(0,0,256,88);
  ctx.fillStyle='#16192f';ctx.font='900 54px Arial';ctx.textAlign='center';ctx.fillText('KP • 01',128,64);
  const decal=new T.CanvasTexture(tag);decal.colorSpace=T.SRGBColorSpace;
  const plaque=new T.Mesh(new T.PlaneGeometry(.439,.15),new T.MeshBasicMaterial({map:decal}));
  plaque.position.set(0,.58,2.492);group.add(plaque)
 }
 // The wheels are faceted rings with a recessed, machined face.
 for(const sign of [-1,1])for(const z of [-1.66,1.57]){
  const X=z>0?1.211:1.167,rad=.435,N=full?32:14;
  function circle(i,r,offset){const u=i*tau/N;return [sign*(X+offset),.445+r*Math.cos(u),z+r*Math.sin(u)]}
  for(let i=0;i<N;i++){
   const quad=(a,b,c,d,col,hot=false)=>face(col,[circle(i,a,b),circle(i,c,d),circle(i+1,c,d),circle(i+1,a,b)],hot);
   quad(.46,-.138,.461,-.014,ink);
   quad(.461,-.014,.424,-.012,ink);
   quad(rad,-.256,rad,-.031,0x090d17);
   quad(rad,-.031,.405,.008,0x212338);
   quad(.405,.008,.288,.008,0x090b14);
   quad(.288,.008,.262,.01,0x99aac6);
   quad(.262,.01,.04,.012,i%2?trim:ink);
   if(full){
    quad(.347,.009,.34,.009,0xb17767,true);
    if(i%4===0)face(steel,[circle(i,.254,.026),circle(i+1,.254,.026),circle(i+4,.076,.023),circle(i+2,.074,.023)]);
    quad(.08,.027,0,.027,0xff7556,true)
   }
  }
 }
 function addMesh(positions,tints,normal){
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  if(normal)geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  const Material=normal?T.MeshLambertMaterial:T.MeshBasicMaterial;
  group.add(new T.Mesh(geometry,new Material({side:T.DoubleSide,vertexColors:true})))
 }
 addMesh(coords,colors,normals);addMesh(emits,glows);
 return group
}


function modelStage(target){
 const T=window.T;
 const renderer=new T.WebGLRenderer({canvas:target,alpha:true,antialias:true,powerPreference:'high-performance'});
 renderer.setClearColor(0x000000,0);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.07,280);
 const sunset=new T.DirectionalLight(0xffaa66,2.84);sunset.position.set(-2,2,-4);
 const fills=new T.DirectionalLight(0x77aeff,1.7);fills.position.set(3,2,0);
 const rim=new T.DirectionalLight(0xff5c3c,1.5);rim.position.set(-1,1.3,.04);
 scene.add(new T.HemisphereLight(0xfdd6cc,0x596eaf,1.4),sunset,fills,rim);
 let initialized=false;
 function resize(lens){
  const {w,h,cx,cy,f,alt}=lens;
  // Resizing a composited WebGL canvas can leave WebKit showing a blank
  // layer. Keep its drawing buffer stable and adjust only the projection.
  // The road and effects layers still scale with the device's frame rate.
  if(!initialized){
   renderer.setSize(w,h,false);
   initialized=true;
  }
  camera.fov=Math.atan(h/(2*f))*360/Math.PI;
  camera.position.set(0,alt,0);camera.aspect=w/h;camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]=1-2*cx/w;
  camera.projectionMatrix.elements[9]=2*cy/h-1
 }
 return {scene,camera,resize,render:()=>renderer.render(scene,camera)}
}
function lights(ctx,lens,x,z,yaw,boost=0,isPlayer=true,braking=false){
 for(const side of [-1,1]){
  const pw=.727*side,pz=2.47;
  const carX=x+pw*Math.cos(yaw)+pz*Math.sin(yaw),carZ=z+pz*-Math.cos(yaw)+pw*Math.sin(yaw);
  const [hx,hy]=project(lens,carX,carZ,.68);
  const k=lens.f/carZ;
  if(braking){
   pool(ctx,hx,hy,k*1.11,k*.58,[[0,'#ffdcc9e6'],[.28,'#ff231dbc'],[1,'#ff1d1200']]);
   pool(ctx,hx,hy+k*.63,k*.63,k*.34,[[0,'#ff352075'],[1,'#e1161b00']]);
   line(ctx,[[hx-k*.26,hy],[hx+k*.26,hy]],'#ffedc3',Math.max(1,k*.044))
  }
  if(!isPlayer){pool(ctx,hx,hy,k*.7,k*.39,[[0,'#ff261665'],[1,'#ff302400']]);continue}
  pool(ctx,hx,hy,k*.69,k*.476,[[0,'#ff432181'],[.22,'#ff361c66'],[1,'#ff282200']]);
  pool(ctx,hx,hy,k*1.26,k*.033,[[0,'#ffcdc16e'],[.35,'#ff3b3368'],[1,'#ff223300']]);
  if(boost>0){
   const [tx,ty]=project(lens,x+side*.85,z-2.52,.283);
   ctx.save();ctx.globalAlpha=boost;pool(ctx,tx,ty,k*.59,k*.5,[[0,'#fffffe'],[.16,'#fcffef'],[.25,'#88f8ff'],[.61,'#2777ff66'],[1,'#1676ff00']]);ctx.restore()
  }
 }
}
function shadow(ctx,lens,x,z,yaw,boost=0,hero=false){
 const [X,Y]=project(lens,x,z);
 const k=lens.f/z;
 pool(ctx,X,Y,k*2.9,k*1.05,[[0,'#06040dde'],[.48,'#03040eaf'],[1,'#02030800']]);
 const corners=[[-1.19,-2.46],[1.19,-2.46],[1.19,2.46],[-1.19,2.46]];
 poly(ctx,corners.map(([u,v])=>project(lens,x+u*Math.cos(yaw)+v*Math.sin(yaw),z-v*Math.cos(yaw)+u*Math.sin(yaw))),'#070911');
 for(let side of [-1,1]){
  const [xx,yy]=project(lens,x+side*.727*Math.cos(yaw)+2.43*Math.sin(yaw),z-2.43*Math.cos(yaw)+side*.727*Math.sin(yaw));
  ctx.save();ctx.translate(xx,yy);ctx.rotate(hero?-.19:0);
  pool(ctx,-.13*k,0,k*1.15,k*.29,[[0,'#ff1a0c8f'],[.25,'#ff261371'],[1,'#ff333300']]);
  pool(ctx,.01*k,0,k*.58,k*.09,[[0,'#ff796065'],[1,'#ff362600']]);
  ctx.restore();
  if(hero){
   const rnd=seeded(82);
   for(let i=0;i<62;i++){
    const a=range(rnd,-.4,.48)*k,b=range(rnd,0,.38)*k,len=.6*k*rnd();
    line(ctx,[[xx+a-b*1.3,yy+b],[xx+a-b*1.3-len,yy+b+.14*len]],'rgba(255,72,29,'+rnd()*.27+')',rnd()*1.8)
   }
  }
 }
}
function poster(track,vehicles,light,mode='wide'){
 const w=track.width,h=track.height,portrait=mode==='portrait'||mode==='tablet',square=mode==='square',s=h/1000;
 const lens={w,h,cx:w*(portrait?.57:square?.7:.755),cy:h*(portrait?.66:square?.50:.478),alt:portrait?2.12:2.14,f:h*(portrait?.82:1.32)};
 const x=0,z=portrait?9.94:square?10:9.14,yaw=portrait?-.57:-.663;
 const lensX=lens.cx;
 const ctx=track.getContext('2d');
 ctx.drawImage(landscape(w,h,lens.cy,lensX+(portrait?.046:.015)*w,{hero:true,portrait}),0,0);
 const rows=[];
 for(let d=1.7;d<206;d+=Math.max(.081,d*.015)){
  const t=d-z,progress=t*.65*Math.exp(-Math.max(0,t)/24);
  const X=progress+.16*t-2.5*Math.sin(t*.06);
  let slopeX=(.65-.65*t/24)*Math.exp(-Math.max(0,t)/24)+.16-.15*Math.cos(t*.06);
  const offset=Math.hypot(1,slopeX);
  rows.push({arc:d+4.5,z:d,xy:(u,v)=>project(lens,X+u*.88*offset,d,v)})
 }
 road(ctx,lens,rows,true);
 shadow(ctx,lens,x,z,yaw,0,true);
 const stage=modelStage(vehicles);stage.resize(lens);
 const rider=coupe(0xf95634);rider.position.set(x,0,-z);rider.rotation.y=yaw;stage.scene.add(rider);stage.render();
 const glow=light.getContext('2d');lights(glow,lens,x,z,yaw);
 // A fine, deterministic grain unifies the optical layers.
 const tex=canvas(384,384),tc=tex.getContext('2d'),dust=tc.createImageData(384,384),rng=seeded(7241);
 for(let i=0;i<dust.data.length;i+=4){
  let b=rng()>.5?255:0;
  dust.data[i]=dust.data[i+1]=dust.data[i+2]=b;dust.data[i+3]=rng()*9
 }
 tc.putImageData(dust,0,0);glow.fillStyle=glow.createPattern(tex,'repeat');glow.fillRect(0,0,w,h);
 window.stage=stage
}
return {landscape,road,modelStage,coupe,shadow,lights,poster,project,poly,line,pool,canvas,gradient,seeded,clamp,mix}
})();
