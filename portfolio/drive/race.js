/* Draftline | One-lap coastal edition. Based on Kishore Pagidi's Draftline.
   Each race is local. Only a personal best in seconds is retained in this browser. */
(()=>{
'use strict';
const T=window.T, art=window.DraftArt;
const {clamp,mix,project,poly}=art;
const $=selector=>document.querySelector(selector), by=id=>document.getElementById(id);
const ui={};
for(const name of ['stage','cars','road','light','map','hud','pos','timer','progress','pause','hint','velocity','fuel','charge','gauge','panel','title','brief','start','restart','auto','home','eyebrow','status','best'])ui[name]=by(name);

const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)');
const colors=[0xf95634,0xffde59,0x33a8ff,0x39e58f,0xb46cff,0xff8b3d,0xf7f4e8,0xff5f9a,0x5ee0d8,0xa3e635,0xffc857,0x9ca3af];
const names=['You','Rook','Vega','Knox','Mako','Bolt','Jett','Sable','Rex','Dash','Nyx','Ace'];
const track={width:15,length:1320,curve:createCircuitCurve()};
const dmax=track.width*.4, samples=[],startOffset=track.length*.005;

// The same nine sections as the original game. Distances are measured along
// the racing line, so view projection and the circuit locator agree on turns.
function createCircuitCurve() {
 const curve=new T.CurvePath();
 const v=(x,z)=>new T.Vector3(x,0,z);
 curve.add(new T.LineCurve3(v(-68,-38),v(56,-38)));
 curve.add(new T.QuadraticBezierCurve3(v(56,-38),v(86,-34),v(86,-8)));
 curve.add(new T.LineCurve3(v(86,-8),v(75,20)));
 curve.add(new T.QuadraticBezierCurve3(v(75,20),v(58,45),v(20,42)));
 curve.add(new T.LineCurve3(v(20,42),v(-18,26)));
 curve.add(new T.QuadraticBezierCurve3(v(-18,26),v(-4,6),v(-36,2)));
 curve.add(new T.QuadraticBezierCurve3(v(-36,2),v(-72,0),v(-78,24)));
 curve.add(new T.LineCurve3(v(-78,24),v(-92,4)));
 curve.add(new T.QuadraticBezierCurve3(v(-92,4),v(-94,-28),v(-68,-38)));
 return curve
}
const mod=(x,m=track.length)=>(x%m+m)%m;
const unit=track.length/track.curve.getLength();
const raw=Array.from({length:track.length},(_,i)=>track.curve.getPointAt(mod(i+startOffset)/track.length));
for(let i=0;i<track.length;i++){
 let x=0,z=0,n=0;
 for(let k=-18;k<=18;k++){
  const p=raw[mod(i+k)],weight=19-Math.abs(k);
  x+=p.x*weight;z+=p.z*weight;n+=weight
 }
 samples.push({x:x/n*unit,z:z/n*unit})
}
function point(s){
 const u=mod(s),a=Math.floor(u),p=samples[a],q=samples[mod(a+1)];
 return {x:mix(p.x,q.x,u-a),z:mix(p.z,q.z,u-a)}
}
function direction(s){
 const a=point(s-5),b=point(s+5);
 return Math.atan2(b.z-a.z,b.x-a.x)
}
function turn(s){
 const a=direction(s+14)-direction(s-9);
 return clamp(Math.atan2(Math.sin(a),Math.cos(a))*2.65,-1,1)
}

const cars=colors.map((color,i)=>({i,color,name:names[i],mesh:null}));
const tapUntil=new Map();
const you=cars[0], held=new Set(),touches=new Map(),actions={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowDown:'brake',KeyS:'brake',ArrowUp:'boost',KeyW:'boost',Space:'boost'};
let phase='grid',time=0,charge=.65,draft=false,firing=false,lock=false,bump=0,position=12,best=0,wind=0,frame=0,clock=0,drag=null;
try{best=Number(localStorage.getItem('kp.draftline.coastal.best.1'))||0}catch{}
function setText(node,txt){if(node.textContent!==String(txt))node.textContent=String(txt)}
function format(t){
 const cs=Math.floor(t*100+.000001),pad=x=>String(x).padStart(2,'0');
 return Math.floor(cs/6000)+':'+pad(Math.floor(cs/100)%60)+'.'+pad(cs%100)
}
function field(){
 const lines=[0,0,-4.7,4.5,.2,-4.2,4.6,-.2,4.3,-4.6,.4,-4.5];
 for(const car of cars){
  const i=car.i;
  car.lane=car.line=lines[i];car.delta=0;car.speed=29;
  car.s=i===0?0:13+(i-1)*7.65;car.end=0;
  car.pace=41.1+i*.32+.56*Math.sin(i*3.48)
 }
 charge=.65;draft=firing=lock=false;time=bump=wind=0;position=12
}
function pushDown(action){
 if(!action)return false;
 if((tapUntil.get(action)||0)>time)return true;
 for(const code of held)if(actions[code]===action)return true;
 for(const item of touches.values())if(item.dataset.action===action)return true;
 return false
}
function clearInput(){
 held.clear();tapUntil.clear();for(const node of touches.values())node.removeAttribute('data-down');
 touches.clear();drag=null
}
function slide(car,amount){
 let next=clamp(car.lane+amount,-dmax,dmax);
 for(const other of cars){
  if(other===car||Math.abs(other.s-car.s)>=5.28)continue;
  if(other.lane>car.lane)next=Math.min(next,other.lane-2.56);
  else next=Math.max(next,other.lane+2.56)
 }
 return clamp(next,-dmax,dmax)
}
function simulate(dt){
 time+=dt;bump=Math.max(0,bump-dt);
 const bend=turn(you.s),edge=Math.abs(you.lane)>5.78;
 const steering=Number(pushDown('right'))-Number(pushDown('left'));
 const brake=pushDown('brake'),needle=pushDown('boost')&&!brake;
 let target=steering*9.8;
 if(drag)target=clamp((drag.target-you.lane)*8,-11,11);
 // Auto throttle leaves both thumbs free to steer, brake and overtake.
 you.delta=mix(you.delta,target,Math.min(dt*16,1));
 const laneShift=you.delta-bend*(.66+Math.max(0,you.speed-45)*.015);
 const lane=slide(you,laneShift*dt);
 if(Math.abs(lane-you.lane)<.0001&&Math.abs(laneShift)>1)you.delta*=.7;
 you.lane=lane;
 draft=cars.some(c=>c!==you&&c.s-you.s>5&&c.s-you.s<31&&Math.abs(c.lane-you.lane)<1.53);
 if(!needle)lock=false;
 firing=needle&&charge>.002&&!lock;
 charge=clamp(charge+dt*(firing?-.25:draft?.224:.018),0,1);
 if(firing&&charge<.002)lock=true;
 wind=mix(wind,Number(firing),Math.min(1,dt*8));
 const pace=brake?17:45.9+(draft?2.8:0)+(firing?23.8:0)-(edge?9.5:0)-Math.abs(bend)*3;
 you.speed=mix(you.speed,pace,Math.min(dt*(brake?4.5:firing?2:1.48),1));
 for(let i=1;i<cars.length;i++){
  const c=cars[i],curve=turn(c.s);
  let line=c.line+Math.sin(time*.78+i*4.4)*.78-curve*.56;
  const leader=cars.find(o=>o!==c&&o.s>c.s&&o.s-c.s<12&&Math.abs(o.lane-c.lane)<2.62);
  if(leader)line+=c.lane>0?-3.6:3.6;
  const from=c.lane;
  c.lane=slide(c,clamp((line-from)*1.6,-4.1,4.1)*dt);
  c.delta=(c.lane-from)/dt;
  c.speed=mix(c.speed,c.pace-3.95*Math.abs(curve)+Math.cos(i*1.95+time*.61)*1.6,dt*1.34)
 }
 // Resolve front to back. A car can tuck in or pass on either side, but
 // cannot drive through the car ahead or force two side-by-side cars to overlap.
 const order=[...cars].sort((a,b)=>b.s-a.s);
 for(let i=0;i<order.length;i++){
  const c=order[i];let next=c.s+c.speed*dt;
  for(let k=0;k<i;k++){
   const front=order[k];
   if(Math.abs(front.lane-c.lane)>=2.54||front.s-next>5.28)continue;
   if(c===you&&c.speed>front.speed+2.4)bump=.75;
   c.speed=Math.min(c.speed,front.speed);next=front.s-5.28
  }
  if(next>=track.length&&!c.end)c.end=time-dt+(track.length-c.s)/Math.max(next-c.s,1e-9)*dt;
  c.s=next
 }
 position=1+cars.filter(c=>c!==you&&(you.end?c.end&&c.end<you.end:c.s>you.s)).length;
 if(you.end)time=you.end
}


// Static sky and shoreline, a perspective ribbon of tarmac and a transparent
// Three.js pass for all cars. The map and lighting use the same projection.
const ctx=ui.road.getContext('2d',{alpha:false}),glow=ui.light.getContext('2d'),mini=ui.map.getContext('2d');
let stage=null,loaded=false,sky=null,lens=null,mapBase=null,density=1,small=false;
const sprites=new Image();sprites.src='portfolio/drive/cars.webp';
const cameraDistance=10.25;
function prepare(){
 if(loaded)return;
 loaded=true;
 try{
  if(!ui.cars.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'}))throw new Error('2D');
  stage=art.modelStage(ui.cars);
  for(const car of cars){car.mesh=art.coupe(car.color,car===you);stage.scene.add(car.mesh)}
 } catch { useAtlas() }
 makeMap();
 measure()
}
function useAtlas(){
 stage=null;ui.cars.hidden=true
}
ui.cars.addEventListener('webglcontextlost',evt=>{
 evt.preventDefault();useAtlas();
 if(phase==='running')pause();else if(loaded)draw()
});
function measure(){
 if(!loaded)return;
 const width=ui.stage.clientWidth||innerWidth,height=ui.stage.clientHeight||innerHeight;
 const ratio=Math.min(devicePixelRatio||1,1.8,Math.sqrt(1580000/(width*height)))*density;
 const w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(w<=0||h<=0)return;
 small=w/h<.94;
 const f=Math.min(h*.96,w*1.11),cy=h*(small?.397:.371);
 lens={w,h,f,cy,cx:w*.5,alt:h*(small?.309:.355)*cameraDistance/f};
 ui.road.width=ui.light.width=w;
 ui.road.height=ui.light.height=h;
 sky=art.landscape(Math.ceil(w*1.32),h,cy,w*.8);
 if(stage)stage.resize(lens);
 draw()
}
const mapPoint=s=>{const p=point(s);return [184+p.x/unit*1.76,92+p.z/unit*1.76]};
function makeMap(){
 mapBase=art.canvas(356,192);
 const c=mapBase.getContext('2d');
 const curve=Array.from({length:track.length/3+1},(_,i)=>mapPoint(i*3));
 c.lineJoin='round';c.lineCap='round';
 art.line(c,curve,'#0c1326ba',16);
 art.line(c,curve,'#ffe2ccca',5);
 const [x,y]=mapPoint(0);
 c.fillStyle='#fff5db';c.fillRect(x-2,y-11,4,22)
}
function drawMap(){
 mini.clearRect(0,0,356,192);mini.drawImage(mapBase,0,0);
 for(let i=11;i>=0;i--){
  const c=cars[i],s=Math.min(c.s,track.length),[x,y]=mapPoint(s);
  mini.beginPath();mini.arc(x,y,i?5.6:11,0,Math.PI*2);
  mini.fillStyle=i?'#ffdcba':'#ff6546';mini.fill();
  mini.strokeStyle=i?'#4b3752':'#fff1d5';mini.lineWidth=i?2:4;mini.stroke()
 }
}
function markings(start,end,step,breaks,add){
 for(let x=Math.floor(start/step)*step;x<end;x+=step){
  for(const d of breaks)if(x+d>=start&&x+d<end)add(x+d)
 }
}
function ribbon(center,s){
 const origin=s-cameraDistance,near=origin+3.6,far=origin+189;
 const distances=[near,far];
 // Snap the sample points to paint boundaries, keeping lines and reflectors
 // stable even when the camera moves a full metre between frames.
 const add=x=>distances.push(x);
 markings(near,far,11,[0,4.4],add);
 markings(near,far,8,[0,4],add);
 markings(near,far,5.6,[.000001],add);
 for(let i=0;i<24;i++)distances.push(near+i*.86);
 distances.sort((a,b)=>a-b);
 const rows=[];
 for(const arc of distances){
  if(rows.length&&arc-rows[rows.length-1].arc<.0001)continue;
  const z=arc-origin,c=center(z),k=lens.f/z;
  const px=lens.cx+c*k,py=lens.cy+lens.alt*k;
  rows.push({arc,z,xy:(u,y=0)=>[px+u*k,py-y*k]})
 }
 art.road(ctx,lens,rows);
 const finish=track.length-origin;
 if(finish>3.55&&finish<165){
  const lineAt=(u,d)=>project(lens,center(d)+u,d);
  for(let i=0;i<20;i++)for(let j=0;j<2;j++){
   const left=-7+i*.7,right=left+.7,z=finish+j*.7;
   poly(ctx,[lineAt(left,z),lineAt(right,z),lineAt(right,z+.7),lineAt(left,z+.7)],(i+j)%2?'#191f34':'#f2e6d5')
  }
 }
}
function drawFallback(c){
 if(!sprites.complete||!sprites.naturalWidth)return;
 const [px,py]=project(lens,c.x,c.z);
 const zoom=(lens.f/c.z)/100;
 ctx.drawImage(sprites,(c.i%4)*380,Math.floor(c.i/4)*320,380,320,px-190*zoom,py-155*zoom,380*zoom,320*zoom)
}
function draw(){
 if(!lens)return;
 const {w,h}=lens,s=you.s,base=point(s),angle=direction(s),cs=Math.cos(angle),sn=Math.sin(angle);
 const follow=small?.83:.67;
 const center=z=>{
  const p=point(s+z-cameraDistance),cross=(p.z-base.z)*cs-(p.x-base.x)*sn;
  return cross*.91/(1+Math.abs(cross)*.008)-follow*you.lane
 };
 ctx.drawImage(sky,Math.round(-w*(.16+Math.sin(angle)*.134)),0);
 glow.clearRect(0,0,w,h);
 ribbon(center,s);
 const visible=[];
 for(const c of cars){
  const z=cameraDistance+c.s-s;
  if(c.mesh)c.mesh.visible=z>=3.1&&z<=180;
  if(z<3.1||z>180)continue;
  c.z=z;c.x=center(z)+c.lane;
  c.yaw=-Math.atan((center(z+1)-center(z-1))*.5+clamp(c.delta*.017,-.18,.18));
  if(c.mesh){
   c.mesh.position.set(c.x,0,-z);c.mesh.rotation.y=c.yaw;
   c.mesh.rotation.z=prefersReduced.matches?0:-c.delta*.004
  }
  visible.push(c)
 }
 visible.sort((a,b)=>b.z-a.z);
 for(const c of visible){
  if(c.z<98)art.shadow(ctx,lens,c.x,c.z,c.yaw,c===you?wind:0);
  if(!stage)drawFallback(c)
 }
 if(stage)stage.render();
 for(const c of visible)if(c.z<86)art.lights(glow,lens,c.x,c.z,c.yaw,c===you?wind:0,c===you);
 if(wind>.035&&!prefersReduced.matches){
  glow.save();glow.globalAlpha=wind*.53;
  for(let i=0;i<16;i++){
   const t=mod(i*.27656+s*.014,1),side=i%2?1:-1;
   const x=w*.5+side*w*(.27+t*.3),y=h*(.43+t*.46+(i%3)*.042);
   art.line(glow,[[x,y],[x+side*w*.085,y+h*.064]],'rgba(176,230,255,'+t+')',.8*h/660)
  }
  glow.restore()
 }
 drawMap();
 setText(ui.pos,position);setText(ui.velocity,Math.round(you.speed*3.6));
 setText(ui.timer,format(time));setText(ui.fuel,Math.round(charge*100)+'%');
 ui.progress.style.transform='scaleX('+Math.min(1,s/track.length)+')';
 ui.charge.style.transform='scaleX('+charge+')';ui.gauge.classList.toggle('hot',draft||firing);
 let note='';
 if(bump>0)note='Steer around the car';
 else if(Math.abs(you.lane)>5.8)note='Move in from the rail';
 else if(lock)note='Release boost';
 else if(firing)note='Boost';
 else if(draft)note=charge>.992?'Boost ready':'Slipstream  +';
 else if(time<1.25)note='Go!';
 else if(you.s>track.length-130)note='Final stretch';
 setText(ui.hint,note)
}

// Race lifecycle. Freeze simulation on focus loss so changing tabs never
// forfeits a race. Physics uses bounded substeps independent of display speed.
let slow=0,deltaSmooth=.016;
function tick(now){
 if(phase!=='running')return;
 const elapsed=Math.max(0,(now-clock)/1000);clock=now;
 const dt=Math.min(elapsed,.115),steps=Math.ceil(dt*100);
 for(let i=0;i<steps&&!you.end;i++)simulate(dt/steps);
 draw();
 if(you.end){finish();return}
 deltaSmooth=mix(deltaSmooth,elapsed,.08);
 if(deltaSmooth>.036)slow++;else slow=Math.max(slow-1,0);
 if(slow>=35&&density>.52){
  density=Math.max(.52,density*.78);slow=0;deltaSmooth=.016;
  measure()
 }
 frame=requestAnimationFrame(tick)
}
function run(reset=true){
 clearInput();
 if(reset)field();
 phase='running';document.body.dataset.state=phase;
 ui.hud.hidden=false;ui.panel.hidden=true;
 ui.title.textContent='Draftline';
 prepare();draw();clock=performance.now();
 setText(ui.status,reset?'Race started. Last of twelve cars.':'Race resumed.');
 cancelAnimationFrame(frame);frame=requestAnimationFrame(tick)
}
function showPanel(state,heading,eyebrow,brief,button){
 phase=state;document.body.dataset.state=phase;
 cancelAnimationFrame(frame);clearInput();
 ui.panel.hidden=false;ui.panel.scrollTop=0;ui.hud.hidden=true;
 setText(ui.title,heading);setText(ui.eyebrow,eyebrow);setText(ui.brief,brief);
 setText(ui.start.querySelector('span'),button);
 ui.restart.hidden=phase!=='paused';ui.auto.hidden=phase==='paused';
 ui.best.hidden=phase!=='done';
 setText(ui.status,heading+'. '+eyebrow);
 ui.start.focus({preventScroll:true})
}
function pause(){
 if(phase!=='running')return;
 showPanel('paused','Paused','Position '+position+' / 12  ·  '+format(time),'Stay close behind another car to charge your boost. Steer into an open lane before you use it.','Resume')
}
function finish(){
 const record=best===0||best>time;
 if(record){
  best=time;
  try{localStorage.setItem('kp.draftline.coastal.best.1',String(best))}catch{}
 }
 setText(ui.best,(record?'New best   ':'Personal best   ')+format(best));
 const last=position===12,won=position===1;
 const place=position+(['th','st','nd','rd'][position>10?0:position]||'th');
 const next=won?'You passed all eleven rivals. Can you beat your time?':last?'Build up boost behind the yellow car, then steer into an open lane.':'You passed '+(12-position)+' of 11 rivals. Get close behind the next car to recharge.';
 showPanel('done',won?'You win':place+' place','Finished  ·  '+format(time),next,'Race again')
}
ui.start.addEventListener('click',()=>run(phase!=='paused'));
ui.restart.addEventListener('click',()=>run(true));
ui.pause.addEventListener('click',pause);
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',pause);
window.addEventListener('resize',measure);
document.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.code==='KeyP'||e.code==='Escape'){
  if(!e.repeat){if(phase==='running')pause();else if(phase==='paused')run(false)}
  e.preventDefault();return
 }
 if(phase!=='running'){
  if(e.code==='Enter'&&!e.repeat&&!e.target.closest('button,a')){e.preventDefault();run(phase!=='paused')}
  if(e.code==='Space'&&e.repeat)e.preventDefault();
  return
 }
 if(e.code==='KeyR'&&!e.repeat){e.preventDefault();run(true);return}
 if(actions[e.code]){
  if(e.code==='Space'&&e.target===ui.pause)return;
  e.preventDefault();held.add(e.code)
 }
});
document.addEventListener('keyup',e=>held.delete(e.code));
for(const node of document.querySelectorAll('[data-action]')){
 const release=e=>{
  touches.delete(e.pointerId);
  if(![...touches.values()].includes(node))node.removeAttribute('data-down')
 };
 node.addEventListener('pointerdown',e=>{
  if(phase!=='running'||e.button!==0)return;
  e.preventDefault();node.setPointerCapture(e.pointerId);touches.set(e.pointerId,node);
  // A fast tap can begin and end between animation frames.
  tapUntil.set(node.dataset.action,time+.115);
  node.setAttribute('data-down','')
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(event,release);
 node.addEventListener('contextmenu',e=>e.preventDefault())
}
const control=$('main');
control.addEventListener('pointerdown',e=>{
 if(phase!=='running'||drag||e.target.closest('button,a')||e.button!==0)return;
 e.preventDefault();control.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,anchor:e.clientX,start:you.lane,target:you.lane}
});
control.addEventListener('pointermove',e=>{
 if(drag&&drag.id===e.pointerId)drag.target=clamp(drag.start+(e.clientX-drag.anchor)*16/innerWidth,-dmax,dmax)
});
for(const name of ['pointerup','pointercancel','lostpointercapture'])control.addEventListener(name,e=>{if(drag&&drag.id===e.pointerId)drag=null});
field();
})();
