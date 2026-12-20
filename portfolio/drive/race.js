/* Draftline | One-lap coastal edition. Based on Kishore Pagidi's Draftline.
   Each race is local. One personal best per route is retained in this browser. */
(()=>{
'use strict';
const art=window.DraftArt;
const {clamp,mix,project,poly}=art;
const $=selector=>document.querySelector(selector), by=id=>document.getElementById(id);
const ui={};
for(const name of ['stage','cars','road','light','map','hud','pos','timer','progress','pause','hint','velocity','fuel','charge','gauge','panel','title','brief','start','restart','auto','home','eyebrow','status','best','route','corner','bend','advice','gear','gap','reverse'])ui[name]=by(name);

const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)');
let race=new DraftCircuit.Race(),{cars,you,track}=race;
const {mod,dmax}=DraftCircuit;
const point=s=>track.point(s),direction=s=>track.direction(s);
const tapUntil=new Map();
const held=new Set(),touches=new Map(),actions={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowDown:'brake',KeyS:'brake',ArrowUp:'boost',KeyW:'boost',Space:'boost'};
let phase='grid',frame=0,clock=0,drag=null;
const recordKey=()=>'kp.draftline.coastal.best.2.'+(track.reverse?'reverse':'forward');
function record(){
 try{
   const t=Number(localStorage.getItem(recordKey()));
   if(Number.isFinite(t)&&t>0)return t;
 }catch{}
 return 0;
}
function setText(node,txt){if(node.textContent!==String(txt))node.textContent=String(txt)}
function format(t){
 const cs=Math.floor(t*100+.000001),pad=x=>String(x).padStart(2,'0');
 return Math.floor(cs/6000)+':'+pad(Math.floor(cs/100)%60)+'.'+pad(cs%100)
}
const soundButtons=[...document.querySelectorAll('.sound')];
const AudioEngine=window.AudioContext||window.webkitAudioContext;
function noAudio(){
 for(const button of soundButtons)button.hidden=true;
 document.querySelector('#keyboard span:last-child').hidden=true;
}
if(!AudioEngine)noAudio();
let audio=null,sound=null,audible=false,sleepTimer=0;
function silence(){
 if(!sound)return;
 sound.silence();
 clearTimeout(sleepTimer);
 sleepTimer=setTimeout(()=>audio.suspend().catch(()=>{}),180);
}
function reflectSound(){
 for(const button of soundButtons){
   button.setAttribute('aria-pressed',String(audible));
   button.title=(audible?'Mute':'Enable')+' engine sound (M)';
   button.querySelector('use').setAttribute('href',audible?'#speaker':'#muted');
   const label=button.querySelector('span');
   if(label)setText(label,audible?'Sound on':'Sound off');
 }
}
function resumeSound(){
 if(!audible)return;
 clearTimeout(sleepTimer);
 audio.resume().catch(()=>{audible=false;reflectSound()});
}
function toggleSound(){
 if(!AudioEngine)return;
 try{
   if(!audio){
     audio=new AudioEngine();
     sound=DriveSound.build(audio);
   }
   audible=!audible;
   if(audible&&phase==='running')resumeSound();else silence();
   reflectSound();
 }catch{
   audible=false;
   if(audio&&!sound){audio.close().catch(()=>{});audio=null}
   noAudio();
   setText(ui.status,'Audio unavailable. Racing in silence.');
 }
}
for(const button of soundButtons)button.onclick=event=>{toggleSound();if(event.detail)button.blur()};
reflectSound();
function pushDown(action){
 if(!action)return false;
 if((tapUntil.get(action)||0)>race.time)return true;
 for(const code of held)if(actions[code]===action)return true;
 for(const item of touches.values())if(item.dataset.action===action)return true;
 return false
}
function clearInput(){
 held.clear();tapUntil.clear();for(const node of touches.values())node.removeAttribute('data-down');
 touches.clear();drag=null
}
// Static sky and shoreline, a perspective ribbon of tarmac and a transparent
// Three.js pass for all cars. The map and lighting use the same projection.
const ctx=ui.road.getContext('2d',{alpha:false}),glow=ui.light.getContext('2d'),mini=ui.map.getContext('2d');
let stage=null,loaded=false,sky=null,lens=null,mapBase=null,density=1,small=false,waiting=false;
const sprites=new Image();
sprites.onload=()=>{if(loaded&&!stage&&lens&&!waiting)draw()};
if(!window.T)sprites.src='portfolio/drive/cars.webp';
const cameraDistance=10.25;
function prepare(){
 if(loaded)return;
 loaded=true;
 try{
  if(!window.T||!ui.cars.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'}))throw new Error('2D');
  stage=art.modelStage(ui.cars);
  for(const car of cars){car.mesh=art.coupe(car.color,car===you);stage.scene.add(car.mesh)}
 } catch { useAtlas() }
 makeMap();
}
function useAtlas(){
 stage=null;ui.cars.hidden=true;
 for(const car of cars)car.mesh=null;
 if(!sprites.src)sprites.src='portfolio/drive/cars.webp'
}
ui.cars.addEventListener('webglcontextlost',evt=>{
 evt.preventDefault();useAtlas();
 if(phase==='running')pause();else if(loaded)draw()
});
function measure(){
 if(!loaded||waiting)return;
 const width=ui.stage.clientWidth||innerWidth,height=ui.stage.clientHeight||innerHeight;
 const ratio=Math.min(devicePixelRatio||1,1.8,Math.sqrt(1580000/(width*height)))*density;
 const w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(w<=0||h<=0)return;
 small=w/h<.94;
 const f=Math.min(h*.96,w*1.11),cy=h*(small?.397:.371);
 // Reserve the actual space taken up by the touch controls and safe area.
 const top=ui.velocity.getBoundingClientRect().top;
 const available=top?(top-12)*ratio:h*.81;
 const lift=small?clamp((available-cy)*(cameraDistance-2.55)/cameraDistance,h*.235,h*.309):h*.355;
 lens={w,h,f,cy,cx:w*.5,alt:lift*cameraDistance/f};
 ui.road.width=ui.light.width=w;
 ui.road.height=ui.light.height=h;
 sky=art.landscape(Math.ceil(w*1.32),h,cy,w*.8);
 if(stage)stage.resize(lens);
 draw()
}
const mapPoint=s=>{const p=point(s);return [184+p.x/track.unit*1.76,92+p.z/track.unit*1.76]};
function makeMap(){
 mapBase=art.canvas(356,192);
 const c=mapBase.getContext('2d');
 const curve=Array.from({length:track.length/3+1},(_,i)=>mapPoint(i*3));
 c.lineJoin='round';c.lineCap='round';
 art.line(c,curve,'#0c1326ba',16);
 art.line(c,curve,'#ffe2ccca',5);
 const [x,y]=mapPoint(0);
 c.fillStyle='#fff5db';c.fillRect(x-2,y-11,4,22);
 for(const bend of track.corners){
   const [a,b]=mapPoint(bend.apex);
   c.fillStyle=bend.speed<=120?'#ff7656':'#ffca79';c.fillRect(a-4,b-4,8,8);
 }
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
 art.road(ctx,lens,rows,false,track.curvature);
 // Outside boards point toward the exit. Put them in road space so their
 // separation and apparent speed change naturally as the driver approaches.
 for(let i=track.corners.length-1;i>=0;i--){
   const bend=track.corners[i],z=bend.apex-origin;
   for(const offset of [19,3,-13,-50,-100]){
     const d=z+offset;
     if(d<7||d>156)continue;
     const side=bend.side,arrow=offset>-50,k=lens.f/d;
     const [x,y]=project(lens,center(d)-side*7.98,d,1.92);
     if(x<-k*2||x>lens.w+2*k)continue;
     const a=arrow?.82:1.05;
     ctx.save();ctx.translate(x,y);ctx.scale(k,k);
     ctx.globalAlpha=clamp((156-d)/40,0,1);
     ctx.fillStyle='#15172a';ctx.fillRect(-.07,.45,.14,.82);
     ctx.fillStyle=arrow?'#ffb357':'#eee8d8';ctx.fillRect(-a,-.59,a*2,1.18);
     if(arrow){
       poly(ctx,[[-.61*side,-.59],[.08*side,-.59],[.68*side,0],[.08*side,.59],[-.61*side,.59],[-.01*side,0]],'#151625');
     }else{
       ctx.font='700 .89px Arial';ctx.textAlign='center';ctx.fillStyle='#151625';
       ctx.fillText(-offset,0,.316);
     }
     ctx.restore();
   }
 }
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
 const {wind}=race;
 const follow=small?.84:.71;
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
   c.mesh.rotation.z=prefersReduced.matches?0:-c.delta*.004+track.curvature(c.s)*.57;
   c.mesh.rotation.x=prefersReduced.matches?0:c.braking?-.014:c===you?wind*.009:0
  }
  visible.push(c)
 }
 visible.sort((a,b)=>b.z-a.z);
 for(const c of visible){
  if(c.z<98)art.shadow(ctx,lens,c.x,c.z,c.yaw,c===you?wind:0);
  if(!stage)drawFallback(c)
 }
 if(stage)stage.render();
 for(const c of visible)if(c.z<86)art.lights(glow,lens,c.x,c.z,c.yaw,c===you?wind:0,c===you,c.braking);
 if(wind>.035&&!prefersReduced.matches){
  glow.save();glow.globalAlpha=wind*.53;
  for(let i=0;i<16;i++){
   const t=mod(i*.27656+s*.014,1),side=i%2?1:-1;
   const x=w*.5+side*w*(.27+t*.3),y=h*(.43+t*.46+(i%3)*.042);
   art.line(glow,[[x,y],[x+side*w*.085,y+h*.064]],'rgba(176,230,255,'+t+')',.8*h/660)
  }
  glow.restore()
 }
 drawMap();instruments();
}
function instruments(){
 const {position,time,charge,draft,firing,lock,bump,scrape,skid}=race;
 const s=you.s;
 setText(ui.pos,position);setText(ui.velocity,Math.round(you.speed*3.6));
 setText(ui.gear,'D'+DriveSound.gear(you.speed));
 setText(ui.timer,format(time));setText(ui.fuel,Math.round(charge*100)+'%');
 ui.progress.style.transform='scaleX('+Math.min(1,s/track.length)+')';
 ui.charge.style.transform='scaleX('+charge+')';ui.gauge.classList.toggle('hot',draft||firing);
 const nearest=race.nearest();
 if(nearest){
   const metres=Math.round(Math.abs(nearest.s-s));
   setText(ui.gap,!metres?'Alongside':position===1?'Lead '+metres+' m':nearest.name+' · '+metres+' m');
 }
 const cue=race.cue();
 ui.corner.hidden=!cue;
 if(cue){
   const distance=Math.ceil(cue.distance/5)*5;
   const danger=cue.slow&&cue.distance>1;
   ui.corner.classList.toggle('left',cue.side<0);
   ui.corner.classList.toggle('slow',danger);
   setText(ui.bend,cue.name+(distance?' · '+distance+' m':''));
   setText(ui.advice,(danger?'Brake · ':'')+cue.speed+' km/h');
 }
 let note='';
 if(bump>0)note='Pull out to pass';
 else if(scrape>0)note='Move off the rail';
 else if(skid>.52)note='Sliding wide';
 else if(cue?.slow)note=firing?'Release boost':'';
 else if(lock)note='Release boost';
 else if(firing)note='Boost';
 else if(race.notice>0)note=race.announcement;
 else if(s>track.length-95&&!cue?.slow)note='Final stretch';
 else if(draft)note=charge>.992?(cue?'':'Boost ready'):'Drafting  +';
 else if(time<1.25)note='Go!';
 setText(ui.hint,note);
 if(audible&&phase==='running')sound.update(race);
}

// Race lifecycle. Freeze simulation on focus loss so changing tabs never
// forfeits a race. Physics uses bounded substeps independent of display speed.
let slow=0,deltaSmooth=.016,accumulator=0;
const step=.01;
function tick(now){
 if(phase!=='running')return;
 const elapsed=Math.max(0,(now-clock)/1000);clock=now;
 accumulator+=Math.min(elapsed,.14);
 const input={steer:Number(pushDown('right'))-Number(pushDown('left')),
   boost:pushDown('boost'),brake:pushDown('brake'),target:drag?.target};
 while(accumulator>=step&&!you.end){race.step(step,input);accumulator-=step}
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
function startRoute(reverse){
 if(waiting)return;
 if(reverse!==track.reverse){
   // Keep the GPU meshes, change only the course and race state.
   track=DraftCircuit.track(reverse);
   race.track=track;
   if(loaded)makeMap();
 }
 setText(ui.route,reverse?'Reverse':'Lap 1 / 1');
 setText(ui.reverse.querySelector('span'),reverse?'Race forward':'Race in reverse');
 run(true);
}
async function run(reset=true){
 if(waiting)return;
 clearInput();
 if(reset)race.reset();
 const first=!loaded;
 if(first)prepare();
 // Early taps on slow connections must not start an invisible race.
 if(!stage&&!sprites.naturalWidth){
   waiting=true;
   ui.start.disabled=ui.reverse.disabled=ui.restart.disabled=true;
   const label=ui.start.querySelector('span'),old=label.textContent;
   setText(label,'Loading cars…');
   try{
     if(sprites.complete)sprites.src='portfolio/drive/cars.webp';
     await sprites.decode();
   }catch{
     setText(ui.brief,'The cars couldn’t load. Check your connection and try again.');
     return;
   }finally{
     waiting=false;
     ui.start.disabled=ui.reverse.disabled=ui.restart.disabled=false;
     setText(label,old);
   }
 }
 if(first&&document.hidden)return;
 phase='running';document.body.dataset.state=phase;
 ui.hud.hidden=false;ui.panel.hidden=true;
 ui.title.textContent='Draftline';
 resumeSound();
 if(!lens||first||(small&&!reset))measure();else draw();
 clock=performance.now();accumulator=0;
 setText(ui.status,reset?'Race started. Last of twelve cars.':'Race resumed.');
 cancelAnimationFrame(frame);frame=requestAnimationFrame(tick)
}
function showPanel(state,heading,eyebrow,brief,button){
 phase=state;document.body.dataset.state=phase;
 cancelAnimationFrame(frame);clearInput();silence();
 ui.panel.hidden=false;ui.panel.scrollTop=0;ui.hud.hidden=true;
 setText(ui.title,heading);setText(ui.eyebrow,eyebrow);setText(ui.brief,brief);
 setText(ui.start.querySelector('span'),button);
 ui.restart.hidden=phase!=='paused';ui.reverse.hidden=phase==='paused';
 ui.best.hidden=phase!=='done';
 setText(ui.status,heading+'. '+eyebrow);
 ui.start.focus({preventScroll:true})
}
function pause(){
 if(phase!=='running')return;
 showPanel('paused','Paused','Position '+race.position+' / 12  ·  '+format(race.time),
   'Watch for the amber turn signs. Brake when they turn red. Accelerate out with boost once the road opens up.','Resume')
}
function finish(){
 const {time,position,contacts,topSpeed,towTime,wide,boostTime}=race;
 const best=record(),improved=!best||time<best;
 if(improved)try{localStorage.setItem(recordKey(),String(time))}catch{}
 const won=position===1;
 const place=position+(['th','st','nd','rd'][position>10?0:position]||'th');
 const leader=cars.filter(c=>c!==you&&c.end).sort((a,b)=>a.end-b.end)[0];
 const recap=won?(contacts===0?'Clean win. ':'All eleven passed. '):
   (leader?'You finished '+(time-leader.end).toFixed(2)+'s behind '+leader.name+'. ':'');
 const tip=won?'Race the other direction or beat your time.':
   boostTime<1.1?'Pull out of the slipstream and boost down the straight.':
   wide>=2?'Brake when the turn sign goes red to hold your line.':
   contacts>2?'Pass before you reach the bumper. Contact costs speed.':
   towTime<3?'Stay in a rival’s wake to refill your boost.':
   'Save a burst of boost for the last corner exit.';
 setText(ui.best,(improved?'New best ':'Best ')+format(improved?time:best)+'   /   '+Math.round(topSpeed*3.6)+' km/h   /   '+(contacts?contacts+' contact'+(contacts>1?'s':''):'Clean lap'));
 showPanel('done',won?'You win':place+' place',(track.reverse?'Reverse':'Coastal circuit')+'  ·  '+format(time),recap+tip,'Race again')
}
ui.reverse.addEventListener('click',()=>startRoute(!track.reverse));
ui.start.addEventListener('click',()=>run(phase!=='paused'));
ui.restart.addEventListener('click',()=>run(true));
ui.pause.addEventListener('click',pause);
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',pause);
window.addEventListener('resize',measure);
document.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.code==='KeyM'){if(!e.repeat)toggleSound();e.preventDefault();return}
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
  if(e.code==='Space'&&e.target.closest('button'))return;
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
  tapUntil.set(node.dataset.action,race.time+.115);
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
})();
