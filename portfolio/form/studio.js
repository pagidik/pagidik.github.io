'use strict';
(() => {
  const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s));
  const C=window.Curves,F=window.formFiles,studies=window.studies;
  const {add,mul,dot,clamp,between,mix,smooth,tau}=C;
  const {max,min,sin,cos,hypot,PI,abs}=Math;
  const stage=$('stage'),space=$('space'),hint=$('hint'),profile=$('profile');
  const guide=space.getContext('2d'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // Existing sketches stay in the same session across the rename.
  const draftKey='kp.formwork.space.1';
  const brush={ink:'flame',style:'ink',repeat:1,width:22,flow:true};
  const past=[],future=[],pointers=new Map();
  const sheet=(strokes=[],key='',preview=false,lesson=false)=>({strokes,key,preview,lesson});
  let doc=sheet(),active=-1,chosen=0,tool='draw',grid=true,view,box,w=0,h=0,low=-2.45;
  let yaw=0,pitch=.24,aim=[0,0,0],scale=1;
  let drag=null,hover=null,frame=0,turn=null,spin=false,replay=0,previous=0,notice=0;
  let transient=null,editor=null,changed=true,playing=false,saving=false,manualView=false;
  let pickingDepth=false;
  const drawScene=window.formStage($('geometry'),$('paper'),()=>invalidate());
  const isDialog=()=>document.querySelector('dialog[open]');
  const axisButtons=all('[data-axis]');
  const pressed=(el,state)=>el.setAttribute('aria-pressed',String(state));
  const select=(field,value)=>all('[data-'+field+']').forEach(b=>pressed(b,b.dataset[field]===String(value)));
  const current=()=>doc.strokes[active];
  const name=()=>studies[doc.key]?.name||'Your sketch';
  const renamer=()=>doc.key && !doc.preview ?name()+' · edit':name();
  const focusCanvas=()=>space.focus({preventScroll:true});
  function announce(text,ms=3000){
    clearTimeout(notice);$('keep').hidden=true;hint.textContent=text;
    notice=setTimeout(guideText,ms);
  }
  function guideText(){
    clearTimeout(notice);
    const preview=doc.preview&&tool==='draw'&&!spin&&!replay;
    $('keep').hidden=!preview;
    $('keep').textContent='Edit '+name();
    const touch=matchMedia('(pointer: coarse)').matches||(navigator.maxTouchPoints>0&&h<=455);
    const hints={
      draw:preview?'Draw anywhere to start fresh.':
        doc.strokes.length?(touch?'Two fingers to orbit. Pull to bend.':'Shift + drag to orbit. Pull to bend.'):'Try a loop or switch on Repeat.',
      coil:'Draw down either side of the axis. Move outward for wider turns.',
      pull:pickingDepth?'Tap the stroke you want to shape in depth.':'Drag a curve to bend it. Tap to select it.',
      orbit:touch?'Drag to turn. Pinch to zoom.':'Drag to turn. Scroll to zoom. Alt + drag to pan.',
      erase:'Tap or sweep across strokes to erase them.'
    };
    const lesson=doc.lesson&&tool==='draw';
    $('lesson').hidden=doc.lesson||!(preview||(!doc.strokes.length&&tool==='draw'));
    hint.textContent=replay?'Replaying the sketch. Tap to stop.':spin?'Tap the sketch to stop the spin.':
      lesson?'Trace the orange petal. Eight petals follow your pen.':hints[tool];
  }
  function useTool(next){
    pickingDepth=false;
    if(next==='coil'&&doc.preview)load(sheet());
    if(next==='coil')alignCoil();
    tool=next;select('tool',next);hover=null;
    space.dataset.cursor=next==='orbit'?'grab':next==='erase'?'erase':'crosshair';
    if(tool==='pull'&&current())chosen=0;
    $('blank').hidden=!!doc.strokes.length||doc.lesson||tool!=='draw';
    guideText();invalidate(false);
  }
  function refresh(){
    $('undo-btn').disabled=!past.length;$('redo-btn').disabled=!future.length;
    const count=doc.strokes.length;
    $('export').disabled=$('replay').disabled=$('spin').disabled=!count;
    $('count').textContent=count+(count===1?' stroke':' strokes');
    $('name').textContent=renamer();
    $('blank').hidden=!!count||doc.lesson||tool!=='draw';
    const repeat=tool==='pull'&&current()?current().repeat:brush.repeat;
    $('pattern').classList.toggle('on',repeat!==1);
    $('pattern').querySelector('span').textContent=repeat===8?'Radial':repeat===2?'Mirror':'Repeat';
    select('ink',tool==='pull'&&current()?current().ink:brush.ink);
    low=count?C.bounds(doc.strokes).low-.54:-2.45;
    guideText();invalidate();
  }
  function cameraState(){
    return {yaw,pitch,aim,span:min(w,h)/scale,aspect:w/h};
  }
  function adaptFrame(previousAspect){
    syncView();
    if(!doc.strokes.length||previousAspect===w/h)return;
    // A desktop file may be much wider than a phone. Reframe a complete
    // drawing only if the new window would crop it. Keep intentional crops.
    let dx=0,dy=0;
    for(const s of doc.strokes)for(const line of paths(s))for(const p of line){
      const [x,y]=view.project(p);
      dx=max(dx,abs(x-w/2)+scale*p[3]);dy=max(dy,abs(y-h/2)+scale*p[3]);
    }
    const half=min(w,h)/2;
    if(previousAspect&&(dx>half*max(1,previousAspect)||dy>half*max(1,1/previousAspect)))return;
    if(dx>w/2||dy>h/2){
      ({aim,scale}=framed(doc.strokes,yaw,pitch,.84));
      syncView();
    }
  }
  function restoreCamera(saved){
    const camera=F.readCamera(saved);
    if(!camera)return;
    ({yaw,pitch,aim}=camera);scale=min(w,h)/camera.span;
    manualView=true;adaptFrame(camera.aspect);invalidate();
  }
  function remember(){
    try{
      if(doc.preview){sessionStorage.removeItem(draftKey);return}
      sessionStorage.setItem(draftKey,JSON.stringify({...F.documentOf(doc.strokes),...cameraState()}));
    }catch{announce('Save a GLB to keep this sketch. Tab storage is unavailable.',4800)}
  }
  function valid(strokes){
    return F.withinBudget(strokes)&&strokes.every(s=>s.points.every(p=>p[3]>.000001&&p[3]<=4&&p.every(n=>Number.isFinite(n)&&abs(n)<=180)));
  }
  function checkpoint(){
    return {doc,active,chosen,yaw,pitch,aim,scale,manualView,pattern:brush.repeat};
  }
  function commit(next,index=-1,reframe=false){
    if(!valid(next.strokes)){
      transient=null;refresh();announce('This sketch reached its size limit. Export it or undo a change.');return false;
    }
    past.push(checkpoint());if(past.length>55)past.shift();
    future.length=0;doc=next;active=index;chosen=0;transient=null;
    if(reframe)fit(true);
    refresh();remember();return true;
  }
  function edit(index,s,keepCopy=0){
    const strokes=doc.strokes.slice();strokes[index]=s;
    if(commit(sheet(strokes,doc.key),index))chosen=keepCopy;
  }
  function travel(source,to){
    if(!source.length||drag||editor)return;
    pickingDepth=false;stopMotion();to.push(checkpoint());
    const target=source.pop(),same=target.doc.key===doc.key&&!!doc.strokes.length&&!!target.doc.strokes.length;
    doc=target.doc;active=target.active;chosen=target.chosen;
    if(!same){({yaw,pitch,aim,scale,manualView}=target);syncView()}
    brush.repeat=target.pattern;
    hover=null;transient=null;
    if(!doc.strokes.length||doc.preview)useTool('draw');
    refresh();remember();
  }
  function load(next){
    stopMotion();hover=null;useTool('draw');commit(next,-1,true);
    manualView=false;
  }
  function syncView(){
    view=C.camera(yaw,pitch,aim,scale,w,h);
  }
  function alignCoil(){
    const origin=view.project([0,0,0]);
    if(abs(pitch)>1.05||abs(origin[0]-w/2)>w*.31){
      pitch=.24;aim=[0,aim[1],0];syncView();invalidate();
    }
  }
  function framed(strokes,azimuth,tilt,margin=.83,area=null){
    if(!strokes.length)return {aim:[0,0,0],scale:min(w,h)/6.65};
    const plane=C.camera(azimuth,tilt,[0,0,0],1,0,0);
    let l=Infinity,r=-l,t=l,b=-l,near=-l,far=l;
    for(const s of strokes)for(const set of C.copies(s))for(const p of set){
      const [x,y,z]=plane.project(p),size=p[3];
      l=min(l,x-size);r=max(r,x+size);t=min(t,y-size);b=max(b,y+size);
      near=max(near,z+size);far=min(far,z-size);
    }
    const availW=area?area.w:w<=660?w*.92:w-2*max(74,w*.073);
    const availH=area?area.h:h-(w<=980?min(h*.19,90):38);
    const zoom=clamp(min(availW/max(.5,r-l),availH/max(.5,b-t))*margin,1,clamp(min(w,h)*.85,140,1000));
    const shiftX=area?(w-area.w)/2:0,shiftY=area?(h-area.h)/2:(w<=980&&h>=400?-16:0);
    return {aim:plane.delta((l+r)*.5+shiftX/zoom,(t+b)*.5+shiftY/zoom,(near+far)*.5),scale:zoom};
  }
  function fit(home=false){
    stopMotion();
    if(home){yaw=studies[doc.key]?.yaw??0;pitch=doc.lesson?PI/2:(studies[doc.key]?.pitch??.24)}
    ({aim,scale}=framed(doc.strokes,yaw,pitch,doc.key?(.88):.8));
    syncView();invalidate();
  }
  function resize(){
    const rect=stage.getBoundingClientRect(),old=min(w,h),aspect=w/h;
    box=rect;
    if(rect.width===w && rect.height===h)return;
    if(drag)cancelGesture();
    w=max(1,rect.width);h=max(1,rect.height);
    const dpr=min(window.devicePixelRatio||1,2);
    space.width=Math.round(w*dpr);space.height=Math.round(h*dpr);
    guide.setTransform(space.width/w,0,0,space.height/h,0,0);
    if(!old||doc.preview&&!manualView)fit(true);
    else {stopMotion();scale*=min(w,h)/old;adaptFrame(aspect);invalidate()}
    if(editor)depthView();
    guideText();
  }
  function zoom(factor,anchor){
    stopMotion();
    manualView=true;
    const maxScale=min(w,h)*2.3;
    const value=clamp(scale*factor,min(w,h)/62,maxScale);
    if(anchor){
      const before=view.world(anchor.x,anchor.y);scale=value;syncView();
      aim=add(aim,add(before,view.world(anchor.x,anchor.y),-1));
    }
    scale=value;syncView();invalidate();
  }
  function spinTo(y,x,ms=600,adjust=false){
    const turnBy=Math.atan2(sin(y-yaw),cos(y-yaw));
    const tgt=adjust?framed(doc.strokes,y,x):{aim,scale};
    turn={time:performance.now(),duration:reduced.matches?0:ms,startYaw:yaw,turnBy,startPitch:pitch,endPitch:x,start:aim,startScale:scale,tgt};
    invalidate();
  }
  function stopMotion(){
    const active=!!(turn||replay||spin);
    spin=false;turn=null;replay=0;pressed($('spin'),false);pressed($('replay'),false);
    $('replay').querySelector('use').setAttribute('href','#play');
    if(active){guideText();invalidate()}
  }
  function invalidate(scene=true){
    if(scene)changed=true;
    if(!frame)frame=requestAnimationFrame(tick);
  }
  function tick(now){
    frame=0;
    const dt=min(55,now-(previous||now));previous=now;
    if(turn){
      const t=turn.duration?clamp((now-turn.time)/turn.duration,0,1):1;
      const v=smooth(t);
      yaw=turn.startYaw+turn.turnBy*v;
      pitch=mix(turn.startPitch,turn.endPitch,v);
      aim=between(turn.start,turn.tgt.aim,v);scale=mix(turn.startScale,turn.tgt.scale,v);
      if(t===1)turn=null;
      syncView();changed=true;
    }
    if(spin){yaw+=dt*.00055;syncView();changed=true}
    let display=transient||doc.strokes,draft=drag?.draft;
    if(replay){
      const n=doc.strokes.length,part=clamp((now-replay)/clamp(1150+80*n,2400,7400),0,1)*n;
      if(part>=n)stopMotion();
      else{
        const count=Math.floor(part),s=doc.strokes[count];
        display=doc.strokes.slice(0,count);
        const pts=s.points.slice(0,max(2,Math.ceil((part-count)*s.points.length)));
        draft={...s,points:pts};display.push(draft);
      }
      changed=true;
    }
    const moving=!!(drag||turn||spin||replay||editor?.drawing);
    if(changed||playing!==moving){
      if(editor)drawScene(editor.view,[editor.result||editor.s],editor.low,false,moving,editor.result);
      else{drawScene(view,display,low,grid,moving,draft);orientation()}
      changed=false;
    }
    playing=moving;overlay();
    if(spin||turn||replay)invalidate();
  }
  function orientation(){
    const el=$('orientation'),axis=el.querySelector('canvas'),c=axis.getContext('2d');
    c.clearRect(0,0,180,180);
    const vectors=[[1,0,0],[0,1,0],[0,0,1]];
    const colors=['#c23c13','#147254','#175cb8'];
    // The facing axis may pass behind another one. Keep their tap targets
    // separate even if their projected centers coincide.
    const targets=vectors.map(a=>[50+31*dot(a,view.right),50-31*dot(a,view.up)]);
    const separation=(axisButtons[0].offsetWidth+2)*100/el.offsetWidth;
    for(let step=0;step<16;step++){
      let clear=true;
      for(let i=0;i<3;i++)for(let j=0;j<i;j++){
        const a=targets[i],b=targets[j];
        const dx=a[0]-b[0],dy=a[1]-b[1],len=max(abs(dx),abs(dy));
        if(len>=separation-.05)continue;
        clear=false;
        const push=(separation-len)/2;
        const x=(len>.01?dx/len:1)*push,y=(len>.01?dy/len:1)*push;
        a[0]=clamp(a[0]+x,12,88);a[1]=clamp(a[1]+y,12,88);
        b[0]=clamp(b[0]-x,12,88);b[1]=clamp(b[1]-y,12,88);
      }
      if(clear)break;
    }
    targets.forEach(([x,y],i)=>{
      const btn=axisButtons[i];
      btn.style.left=x+'%';btn.style.top=y+'%';
      c.strokeStyle=colors[i];c.globalAlpha=.25;c.lineWidth=3;
      c.beginPath();c.moveTo((100-x)*1.8,(100-y)*1.8);c.lineTo(90,90);c.stroke();
      c.globalAlpha=.9;c.beginPath();c.moveTo(90,90);c.lineTo(x*1.8,y*1.8);c.stroke();
    });
    c.fillStyle='#252937';c.beginPath();c.arc(90,90,6,0,tau);c.fill();
  }
  const cache=new WeakMap();
  function paths(s){
    if(!cache.has(s))cache.set(s,C.copies(s));
    return cache.get(s);
  }
  function nearest(at,slop=9,preferEnds=false){
    let best=null,tip=null;
    for(let id=doc.strokes.length-1;id>=0;id--){
      const orbit=paths(doc.strokes[id]);
      for(let copy=0;copy<orbit.length;copy++){
        const pts=orbit[copy];let last;
        for(let i=0;i<pts.length;i++){
          const p=pts[i],v=view.project(p);
          const start=last||v;last=v;
          if(preferEnds&&(i===0||i===pts.length-1)){
            const dist=hypot(at.x-v[0],at.y-v[1]);
            if(dist<=8&&(!tip||dist<tip.dist-.5||(abs(dist-tip.dist)<=.5&&v[2]>tip.depth)))
              tip={id,index:i,copy,dist,depth:v[2],pt:p};
          }
          const x=v[0]-start[0],y=v[1]-start[1],u=at.x-start[0],m=at.y-start[1];
          const t=clamp((x*u+y*m)/(x*x+y*y||1),0,1);
          const d=hypot(u-x*t,m-y*t),r=p[3]*scale;
          if(d>r+slop)continue;
          const dist=max(0,d-r),depth=mix(start[2],v[2],t)+p[3];
          if(!best||dist<best.dist-.5||(abs(dist-best.dist)<.5&&depth>best.depth)){
            const index=t<.5&&i>0?i-1:i;
            best={id,index,copy,dist,depth,pt:pts[index]};
          }
        }
      }
    }
    return tip||best;
  }

  // Show the otherwise hidden dimension while the artist is drawing.
  // Project the same points obliquely and drop a dotted trace on the plane
  // where the pen started. The inset never receives a pointer event.
  function sideView(points,tip,index=points.length-1){
    if(h<300||points.length<6)return;
    const small=w<=660;
    const W=small?108:clamp(w*.15,142,218),H=W*.79;
    const left=small?12:max(w*.028,20)+76,top=small?66:24;
    if(tip[0]<left+W+22&&tip[1]<top+H+22)return;
    const plane=view.project(points[0])[2];
    let l=Infinity,r=-l,t=l,b=-l;
    const coords=points.map(p=>{
      const [x,y,z]=view.project(p),d=(z-plane)*scale;
      // Turn by 67 degrees and look slightly down from above.
      const a=x*.39,c=y*.98+x*.184;
      const u=a-.921*d,v=c+.078*d;
      l=min(l,a,u);r=max(r,a,u);t=min(t,c,v);b=max(b,c,v);
      return [u,v,a,c];
    });
    const m=min((W-26)/max(1,r-l),(H-38)/max(1,b-t),.54);
    const x=(u)=>W/2+(u-(l+r)*.5)*m,y=(v)=>H/2+9+(v-(t+b)*.5)*m;
    const [u,v]=coords[index];
    guide.save();guide.translate(left,top);guide.beginPath();
    guide.roundRect(0,0,W,H,15);
    guide.fillStyle='#fffef9ed';guide.fill();
    guide.strokeStyle='#39281324';guide.lineWidth=1;guide.stroke();
    guide.font='650 '+(small?10:12)+'px Jakarta, sans-serif';
    guide.fillStyle='#505559';guide.fillText('Side view',12,small?16:20);
    const ink=C.inks[drag.draft.ink];
    guide.lineCap='round';guide.lineJoin='round';guide.setLineDash([3,4]);
    guide.strokeStyle='#64686981';guide.lineWidth=1.5;guide.beginPath();
    for(const p of coords)guide.lineTo(x(p[2]),y(p[3]));
    guide.moveTo(x(coords[index][2]),y(coords[index][3]));
    guide.lineTo(x(u),y(v));guide.stroke();guide.setLineDash([]);
    const tint=guide.createLinearGradient(0,H,W,0);
    ink.forEach((color,i)=>tint.addColorStop(i/(ink.length-1),color));
    guide.strokeStyle=tint;guide.lineWidth=small?3:4.5;guide.beginPath();
    for(const p of coords)guide.lineTo(x(p[0]),y(p[1]));
    guide.stroke();
    guide.fillStyle='#21232a';guide.strokeStyle='white';guide.lineWidth=1.5;
    guide.beginPath();guide.arc(x(u),y(v),4,0,tau);guide.fill();guide.stroke();guide.restore();
  }
  function overlay(){
    guide.clearRect(0,0,w,h);
    if(replay||spin||turn)return;
    const mark=(x,y,r,ink,fill=false)=>{
      guide.beginPath();guide.arc(x,y,r,0,tau);
      if(fill){guide.fillStyle=ink;guide.fill()}
      else {guide.strokeStyle=ink;guide.stroke()}
    };
    const helper=(point,color)=>{
      const [x,y]=view.project(point);
      guide.lineWidth=4;mark(x,y,7,'#ffffff');
      guide.lineWidth=2;mark(x,y,7,color);
    };
    if(editor){
      const d=editor,pts=paths(d.result||d.s)[chosen];
      let k=0;while(k<pts.length-1&&d.along[k]<d.at)k++;
      const [x,y]=d.view.project(pts[k]);
      guide.lineWidth=2;mark(x,y,5.5,'white',true);mark(x,y,5.5,'#222631');
      return;
    }
    const stroke=drag?.draft||current();
    if(doc.lesson&&tool==='draw'){
      const u=min(w,h)*.39;
      guide.save();guide.translate(w/2,h/2);
      for(let k=drag?0:7;k>=0;k--){
        guide.save();guide.rotate(tau*k/8);
        guide.beginPath();guide.moveTo(-u*.04,-u*.1);
        guide.bezierCurveTo(-u*.66,-u*1.24,u*.53,-u*1.18,u*.07,-u*.1);
        guide.lineCap='round';guide.lineWidth=k===0?3:1.5;
        guide.setLineDash(k===0?[4,7]:[2,4]);guide.strokeStyle=k===0?'#d64608':'#31383b47';
        guide.stroke();guide.restore();
      }
      if(!drag)mark(-u*.04,-u*.1,6,'#d64608',true);
      guide.restore();
      if(!drag)return;
    }
    if((brush.repeat!==1&&tool==='draw'&&!doc.preview&&!doc.lesson)||tool==='coil'){
      const a=view.project([0,-200,0]),b=view.project([0,200,0]);
      guide.save();guide.setLineDash([4,6]);guide.strokeStyle='#b6552677';
      guide.lineWidth=1.2;guide.beginPath();guide.moveTo(a[0],a[1]);guide.lineTo(b[0],b[1]);guide.stroke();guide.restore();
    }
    if(tool==='coil'&&!doc.strokes.length&&!drag){
      const origin=view.project([0,0,0]),u=min(w,h),start=origin[0]+u*.185;
      const samples=Array.from({length:65},(_,i)=>[start+.064*u*sin(i*PI/32),h*.5+u*.63*(i/64-.5),0,1]);
      const ghost=C.coil(samples,view,{...brush,radius:.02});
      guide.save();guide.strokeStyle='#3947524a';guide.lineWidth=2.4;
      guide.beginPath();for(const p of ghost.points){const [x,y]=view.project(p);guide.lineTo(x,y)}guide.stroke();
      guide.beginPath();guide.lineWidth=3;guide.setLineDash([5,6]);guide.strokeStyle='#c34513';
      for(const p of samples)guide.lineTo(p[0],p[1]);guide.stroke();guide.restore();
      mark(start,samples[0][1],5,'#e9500b',true);
    }
    if(stroke&&tool==='pull'&&!drag){
      const pts=paths(stroke)[chosen]||stroke.points;
      guide.lineWidth=2;
      for(let j=0;j<=6;j++){
        const [x,y]=view.project(pts[Math.round((pts.length-1)*j/6)]);
        mark(x,y,3.7,'white',true);mark(x,y,3.7,'#222631');
      }
    }
    if(drag?.kind==='draw'&&drag.draft){
      const tip=drag.draft.points.at(-1),q=view.project(tip);
      const top=view.project([tip[0],low,tip[2]]);
      guide.save();guide.setLineDash([2,4]);guide.strokeStyle='#2d344982';
      guide.lineWidth=1;guide.beginPath();guide.moveTo(q[0],q[1]);guide.lineTo(top[0],top[1]);guide.stroke();guide.restore();
      mark(...top.slice(0,2),3,'#363a44',true);
      helper(tip,drag.lock?'#0a7160':'#202631');
      if(!doc.lesson&&!drag.coil)sideView(drag.draft.points,q);
    }else if(drag?.kind==='pull'&&drag.draft){
      const hit=drag.hit,pts=paths(drag.draft)[hit.copy];helper(pts[hit.index],'#131825');
      if(drag.push)sideView(pts,view.project(pts[hit.index]),hit.index);
    }else if(hover&&!drag){
      if(hover.hit)helper(hover.hit.pt,tool==='erase'?'#bd3610':'#157160');
      else if(tool==='draw'||tool==='coil'){
        const {x,y}=hover;
        guide.lineWidth=3;mark(x,y,brush.width*.5,'#ffffff');guide.lineWidth=1.4;
        mark(x,y,brush.width*.5,C.inks[brush.ink][0]);mark(x,y,1.5,'#202125',true);
      }
    }
  }
  const local=e=>({x:e.clientX-box.left,y:e.clientY-box.top});
  function snap(at){
    if(!$('snap').checked||doc.preview||!doc.strokes.length)return null;
    const result=nearest(at,6,true);
    if(!result)return null;
    const [x,y]=view.project(result.pt);
    return hypot(x-at.x,y-at.y)<16?result.pt:null;
  }
  const pressure=e=>e.pointerType==='pen'&&e.pressure>.01?.32+e.pressure*1.2:1;
  function addSample(e,final=false){
    const d=drag,at=local(e),last=d.samples.at(-1);
    if(!last||hypot(last[0]-at.x,last[1]-at.y)>.75||abs(last[2]-d.depth)>.001){
      d.samples.push([at.x,at.y,d.depth,pressure(e)]);
    }
    if(d.samples.length>2400)d.samples=d.samples.filter((_,i)=>i%2===0||i===d.samples.length-1);
    if(!d.moved)return;
    const start=d.samples[0],close=d.samples.length>12&&hypot(at.x-start[0],at.y-start[1],(start[2]-d.depth)*scale)<10;
    const end=d.coil?null:close?view.world(start[0],start[1],start[2]):snap(at);
    d.lock=!!end;
    const key={...brush,cup:doc.lesson,radius:clamp(brush.width*.5/scale,.001,1.15),flow:brush.flow&&!d.steered};
    d.draft=d.coil?C.coil(d.samples,view,key):C.freehand(d.samples,view,key,final?end:null);
    if(!d.draft)return;
    transient=d.clean?[d.draft]:[...doc.strokes,d.draft];
    $('blank').hidden=true;
    if(d.clean)low=-min(w,h)/scale*.38;
    invalidate();
  }
  function steer(amount){
    const d=drag;
    if(d?.kind!=='draw'||d.coil)return;
    if(!d.steered&&brush.flow&&d.draft){
      const samples=d.samples,pts=d.draft.points;
      const travel=C.arc(samples),total=travel.at(-1)||1;
      for(let i=0;i<samples.length;i++)samples[i][2]=view.project(pts[Math.round(travel[i]*(pts.length-1)/total)])[2];
    }
    d.steered=true;
    const limit=min(h,w)/scale*1.75;
    d.depth=clamp(d.depth+amount/scale,-limit,limit);
    $('keep').hidden=true;
    hint.textContent='Manual depth  ·  '+(d.depth>=0?'near  +':'far  −')+Math.round(abs(d.depth)*scale)+' px';
    const last=d.samples.at(-1);
    if(last&&abs(last[2]-d.depth)>.001){
      d.samples.push([last[0],last[1],d.depth,last[3]]);
      d.moved=true;
      addSample({clientX:last[0]+box.left,clientY:last[1]+box.top});
    }
  }
  function transformPull(at){
    const d=drag;
    const shift=view.delta(at.x-d.start.x,at.y-d.start.y,d.push/scale);
    d.draft=C.bend(doc.strokes[d.hit.id],d.hit,shift,min(w,h)*.16/scale);
    transient=C.connected(doc.strokes,d.hit.id,d.draft,d.links);
    invalidate();
  }
  function erase(at){
    const hit=nearest(at,12);
    if(hit&&!drag.remove.has(hit.id)){
      drag.remove.add(hit.id);
      transient=doc.strokes.filter((_,i)=>!drag.remove.has(i));invalidate();
    }
  }
  function adjustDepth(pixels){
    if(drag.kind==='pull'){
      drag.push+=pixels;drag.moved=true;transformPull(drag.last);
    }else steer(pixels);
  }
  function pair(){
    const [a,b]=[...pointers.values()];
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,gap:max(1,hypot(a.x-b.x,a.y-b.y))};
  }
  function begin(e){
    if(e.button>2||isDialog()||saving)return;
    e.preventDefault();
    if(pointers.size>=2)return;
    box=stage.getBoundingClientRect();
    const at=local(e);
    if(!pointers.size&&(spin||replay)){
      stopMotion();return;
    }
    stopMotion();focusCanvas();hover=null;
    space.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,at);
    if(pointers.size===2){
      if(drag?.moved&&['draw','pull'].includes(drag.kind)&&
          (performance.now()-drag.time>250||drag.pen)){
        drag.steerId=e.pointerId;return;
      }
      transient=null;refresh();
      drag={kind:'pinch',start:pair(),yaw,pitch,scale};return;
    }
    const nav=e.shiftKey||e.button===2||e.buttons===2||e.code==='Space'||spaceHeld;
    const kind=e.altKey||e.button===1?'pan':nav?'orbit':tool;
    drag={kind,id:e.pointerId,start:at,last:at,moved:false,pen:e.pointerType==='pen',time:performance.now(),yaw,pitch,aim};
    if(kind==='draw'||kind==='coil'){
      drag.coil=kind==='coil';drag.kind='draw';
      if(drag.coil)alignCoil();
      const start=drag.coil?null:snap(at);
      drag.clean=doc.preview;
      drag.depth=start?view.project(start)[2]:0;
      const [x,y]=start?view.project(start):[at.x,at.y];
      drag.samples=[[x,y,drag.depth,pressure(e)]];
    }
    if(kind==='pull'){
      drag.hit=nearest(at,e.pointerType==='touch'?24:13,$('snap').checked);
      if(!drag.hit)drag.kind='orbit';
      else{
        drag.push=0;active=drag.hit.id;chosen=drag.hit.copy;
        drag.links=$('snap').checked?C.joins(doc.strokes,active):[];
      }
    }
    if(kind==='erase'){drag.remove=new Set();erase(at)}
    space.dataset.cursor=drag.kind==='orbit'?'grabbing':drag.kind==='pan'?'move':'crosshair';
    invalidate(false);
  }
  function move(e){
    const at=local(e);
    if(!drag){
      if(e.pointerType==='touch'||pointers.size||spin||replay||turn)return;
      const hit=tool==='pull'||tool==='erase'?nearest(at,11,tool==='pull'&&$('snap').checked):null;
      const locked=tool==='draw'?snap(at):null;
      hover={...at,hit:hit||locked&&{pt:locked}};
      space.dataset.cursor=spaceHeld||e.shiftKey||tool==='orbit'?'grab':
        tool==='pull'?hit?'move':'grab':tool==='erase'?'erase':'none';
      invalidate(false);return;
    }
    if(!pointers.has(e.pointerId))return;
    const prev=pointers.get(e.pointerId);pointers.set(e.pointerId,at);
    if(drag.steerId===e.pointerId){
      adjustDepth((prev.y-at.y)*1.65);return;
    }
    if(drag.kind==='pinch'){
      manualView=true;
      const cur=pair();
      yaw=drag.yaw-(cur.x-drag.start.x)*4.5/min(w,h);
      pitch=clamp(drag.pitch+(cur.y-drag.start.y)*4/min(w,h),-PI/2,PI/2);
      scale=clamp(drag.scale*cur.gap/drag.start.gap,min(w,h)/62,min(w,h)*2.3);
      syncView();invalidate();return;
    }
    if(e.pointerId!==drag.id)return;
    drag.last=at;
    const dx=at.x-drag.start.x,dy=at.y-drag.start.y;
    if(hypot(dx,dy)>2)drag.moved=true;
    if(!drag.moved)return;
    switch(drag.kind){
      case 'draw':{
        const events=e.getCoalescedEvents?.()||[];
        for(const ev of events.slice(0,-1)){
          const q=local(ev);
          drag.samples.push([q.x,q.y,drag.depth,pressure(ev)]);
        }
        addSample(e);
        if(!drag.steered&&!drag.coil){$('keep').hidden=$('lesson').hidden=true;hint.textContent=doc.lesson?'Lift to see it from the side.':e.pointerType==='touch'?'Slide a second finger up or down for depth.':'Scroll as you draw to guide the depth.'}
        break;
      }
      case 'pull':transformPull(at);break;
      case 'erase':erase(at);break;
      case 'orbit':
        manualView=true;
        yaw=drag.yaw-dx*4.6/min(w,h);
        pitch=clamp(drag.pitch+dy*4/min(w,h),-PI/2,PI/2);
        syncView();invalidate();break;
      case 'pan':
        manualView=true;
        aim=add(drag.aim,view.delta(dx,dy),-1);syncView();invalidate();break;
    }
  }
  function end(e){
    if(!pointers.has(e.pointerId))return;
    if(drag?.steerId===e.pointerId){pointers.delete(e.pointerId);drag.steerId=null;return}
    const d=drag;
    if(!d){pointers.delete(e.pointerId);return}
    if(d.kind==='draw'&&d.moved)addSample(e,true);
    drag=null;pointers.delete(e.pointerId);hover=null;
    space.dataset.cursor=tool==='orbit'?'grab':'crosshair';
    if(d.kind==='draw'&&d.draft){
      const first=d.clean||!doc.strokes.length;
      const lesson=doc.lesson&&tool==='draw';
      const next=sheet(transient,d.clean?'':doc.key);
      if(commit(next,next.strokes.length-1)){
        if(lesson&&!manualView)spinTo(yaw+1.68,.985,1750,true);
        else if(first&&d.coil&&!manualView)spinTo(yaw+.38,.29,650,true);
        else if(first&&(brush.flow||d.steered)&&!manualView&&!reduced.matches){
          const center=C.bounds(next.strokes).center;
          const [cx,cy]=view.project(center);
          const edge=abs(cx-w/2)>.33*w||abs(cy-h/2)>.33*h;
          spinTo(yaw+.82,clamp(pitch+.115,-1.28,1.28),1180,edge||brush.repeat!==1);
        }
        if(lesson)useTool('pull');
        announce(lesson?'Drag one petal to bend all eight.':d.coil?'Choose Pull to reshape the coil.':first?'Try Pull to bend the line, or Orbit to turn it.':d.lock?'Snapped to a stroke.':'Drag again to add a stroke. Try Depth to reshape it.',3600);
      }
    }else if(d.kind==='pull'&&d.hit){
      const depth=pickingDepth&&!d.moved;
      pickingDepth=false;
      if(d.moved&&d.draft){commit(sheet(transient,doc.key),d.hit.id);chosen=d.hit.copy}
      else{
        if(doc.preview){commit({...doc,preview:false},d.hit.id);chosen=d.hit.copy}
        else refresh();
        if(depth)startDepth();
        else announce('Stroke selected. Choose a color, Depth or Repeat.');
      }
    }else if(d.kind==='erase'&&d.remove.size){
      if(commit(sheet(transient,transient.length?doc.key:''))){
        if(!doc.strokes.length){brush.repeat=1;useTool('draw');manualView=false;fit(true);refresh()}
        announce('Erased '+d.remove.size+(d.remove.size===1?' stroke.':' strokes.'));
      }
    }else{
      transient=null;refresh();
      if(d.kind==='draw')announce('Drag across the canvas to draw a line.');
      if(d.kind==='orbit'&&tool==='pull'&&!d.moved&&!pickingDepth)announce('Start on a stroke to pull. Drag empty space to turn.');
    }
    invalidate();
  }
  function cancelGesture(){
    pointers.clear();drag=null;transient=null;hover=null;refresh();
  }
  space.addEventListener('pointerdown',begin);
  // Claim the gesture on the two drawing surfaces before the browser can
  // interpret the end of a quick stroke as a fling and swallow the next tap.
  for(const surface of [space,profile])surface.addEventListener('touchstart',e=>{
    if(e.cancelable)e.preventDefault();
  },{passive:false});
  space.addEventListener('pointermove',move);
  space.addEventListener('pointerup',end);
  space.addEventListener('pointercancel',cancelGesture);
  space.onlostpointercapture=e=>{if(pointers.has(e.pointerId))cancelGesture()};
  space.onpointerleave=()=>{hover=null;invalidate(false)};
  space.oncontextmenu=e=>e.preventDefault();
  space.addEventListener('wheel',e=>{
    e.preventDefault();
    const step=clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?220:1),-200,200);
    if(drag){
      if(drag.kind==='draw'||drag.kind==='pull')adjustDepth(-step*.56);
    }else zoom(Math.exp(-step*.00155),local(e));
  },{passive:false});

  function modal(id){
    stopMotion();
    const dlg=$(id);
    dlg.showModal();dlg.scrollTop=0;
    return dlg;
  }
  for(const panel of all('dialog')){
    const close=$('dismiss').content.firstElementChild.cloneNode(true);
    panel.prepend(close);close.onclick=()=>panel.close();
    let outside=false;
    const beyond=e=>{
      const r=panel.getBoundingClientRect();
      return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;
    };
    panel.addEventListener('pointerdown',e=>outside=e.target===panel&&beyond(e));
    panel.addEventListener('click',e=>{if(outside&&e.target===panel&&beyond(e))panel.close()});
  }
  $('new').onclick=()=>{load(sheet());focusCanvas()};
  $('start-flower').onclick=$('lesson').onclick=()=>{
    $('gallery-panel').close();
    load(sheet([],'',false,true));
    Object.assign(brush,{ink:'orchid',style:'ribbon',flow:true,repeat:8,width:clamp(Math.round(min(w,h)*.052),12,40)});
    $('flow').checked=true;$('width').value=brush.width;$('width').oninput();
    refresh();focusCanvas();
  };
  $('keep').onclick=()=>{
    stopMotion();commit({...doc,preview:false});
    useTool('pull');announce('Drag a stroke to bend it. Choose Draw to add your own.');
  };
  $('help-btn').onclick=()=>modal('help-panel');
  $('examples').onclick=()=>{$('file-error').hidden=true;modal('gallery-panel')};
  all('[data-sketch]').forEach(b=>b.onclick=()=>{
    $('gallery-panel').close();
    const key=b.dataset.sketch;
    load(sheet(studies[key].make(),key));
    useTool('pull');
    announce(key==='lotus'?'Drag a petal or replay all eight strokes.':'Pull a curve, or choose Draw to add a new one.');
  });
  $('undo-btn').onclick=()=>travel(past,future);
  $('redo-btn').onclick=()=>travel(future,past);
  $('reset').onclick=()=>{manualView=true;fit(true)};
  $('plus-btn').onclick=()=>zoom(1.22);
  $('minus-btn').onclick=()=>zoom(1/1.22);
  $('grid-btn').onclick=()=>{grid=!grid;pressed($('grid-btn'),grid);invalidate()};
  $('spin').onclick=()=>{
    const run=!spin;stopMotion();spin=run;pressed($('spin'),spin);guideText();invalidate();
  };
  $('replay').onclick=()=>{
    const run=!replay;stopMotion();
    if(run){
      replay=performance.now();pressed($('replay'),true);
      $('replay').querySelector('use').setAttribute('href','#stop');
      guideText();invalidate();
    }
  };
  axisButtons.forEach(btn=>btn.onclick=()=>{
    stopMotion();manualView=true;
    const [y,p]={x:[PI/2,0],y:[0,PI/2],z:[0,0]}[btn.dataset.axis];
    spinTo(y,p,470,true);
  });
  all('[data-tool]').forEach(b=>b.onclick=()=>{
    stopMotion();useTool(b.dataset.tool);refresh();
  });

  const names={flame:'Flame',tide:'Ocean',orchid:'Orchid',jade:'Jade',gold:'Golden',graphite:'Graphite',pearl:'Pearl'};
  for(const [ink,label] of Object.entries(names)){
    const b=document.createElement('button');
    b.type='button';b.title=label;b.dataset.ink=ink;b.setAttribute('aria-label',label+' ink');
    b.style.setProperty('--paint','linear-gradient(135deg,'+C.inks[ink].slice().reverse().join(',')+')');
    b.onclick=()=>{
      stopMotion();
      brush.ink=ink;
      if(tool==='pull'&&current()){
        if(current().ink!==ink)edit(active,{...current(),ink},chosen);
        announce('Stroke recolored. Choose Draw to use this ink.');
      }else{
        useTool(tool==='coil'?'coil':'draw');select('ink',ink);
      }
    };
    $('colors').append(b);
  }
  $('brush').onclick=()=>{
    select('style',brush.style);modal('brush-panel');
  };
  $('width').oninput=()=>{
    brush.width=Number($('width').value);
    $('width-value').value=brush.width+' px';
  };
  $('flow').onchange=()=>{brush.flow=$('flow').checked};
  all('[data-style]').forEach(b=>b.onclick=()=>{
    brush.style=b.dataset.style;select('style',brush.style);
  });
  $('brush-panel').onclose=()=>{useTool(tool==='coil'?'coil':'draw');refresh()};
  let scope='new';
  function repeatScope(next){
    scope=next;select('scope',next);
    document.querySelector('.scope').hidden=!current();
    $('repeat-target').hidden=!!current();
    select('repeat',next==='active'?current().repeat:brush.repeat);
  }
  $('pattern').onclick=()=>{
    repeatScope(tool==='pull'&&current()?'active':'new');
    modal('repeat-panel');
  };
  all('[data-scope]').forEach(b=>b.onclick=()=>repeatScope(b.dataset.scope));
  all('[data-repeat]').forEach(b=>b.onclick=()=>{
    $('repeat-panel').close();
    const count=Number(b.dataset.repeat);
    if(doc.lesson&&count!==8)doc={...doc,lesson:false};
    if(scope==='active'&&current()&&current().repeat!==count){
      edit(active,{...current(),repeat:count});
      if(!manualView)spinTo(yaw+.55,clamp(pitch+.12,-1.14,1.14),740,true);
    }else if(scope==='new'){
      brush.repeat=count;useTool(tool==='coil'?'coil':'draw');
    }
    refresh();
    if(!doc.preview&&scope==='new')announce(count===2?'Draw one side to mirror it.':count===8?'Draw to one side of the axis for eight copies.':'Draw one stroke at a time.');
  });

  // The profile is an orthogonal second drawing. Its x axis is distance
  // along the chosen curve, and y is distance toward the original camera.
  function depthView(){
    const panel=$('depth-panel').getBoundingClientRect();
    const area=panel.left>w*.3?{w:panel.left,h}:{w,h:max(50,min(h,panel.top-box.top))};
    const a=yaw+.92,b=pitch*.48;
    const target=framed([editor.s],a,b,.69,area);
    // Reserve enough space for the full range of manual depth motion.
    const minSpan=editor.extent*2.4;
    const s=min(target.scale,area.w/minSpan,area.h/minSpan);
    const center=framed([editor.s],a,b,.69,{w,h}).aim;
    const offset=C.camera(a,b,center,s,w,h).delta((w-area.w)*.5,(h-area.h)*.5);
    editor.view=C.camera(a,b,add(center,offset),s,w,h);
    editor.low=C.bounds([editor.s]).low-.5;
    invalidate();
  }
  function startDepth(){
    if(!doc.strokes.length){
      announce('Draw a stroke first, then shape its depth.',4700);
      return;
    }
    stopMotion();
    if(!current()){useTool('pull');pickingDepth=true;guideText();return}
    const s=current(),base=paths(s)[chosen],depths=base.map(p=>view.project(p)[2]);
    const middle=(max(...depths)+min(...depths))*.5;
    const extent=max((max(...depths)-min(...depths))*.65,min(w,h)*.22/scale);
    const lengths=C.arc(base);
    editor={s,base,depths,middle,extent,axis:view.front,values:depths.slice(),at:.5,
      along:lengths.map(t=>t/(lengths.at(-1)||1)),drawing:false,dirty:false};
    document.body.classList.add('profiling');
    modal('depth-panel');depthView();paintGraph();
  }
  function paintGraph(){
    const g=profile.getContext('2d'),W=profile.width,H=profile.height;
    const {values,along,at,middle,extent}=editor;
    const y=t=>H*.5*(1-(t-middle)/extent);
    g.clearRect(0,0,W,H);
    g.strokeStyle='#b8b9af';g.lineWidth=1;
    g.beginPath();
    for(let i=1;i<8;i++){
      const x=i*W/8;g.moveTo(x,0);g.lineTo(x,H);
      if(i%2===0){g.moveTo(0,i*H/8);g.lineTo(W,i*H/8)}
    }
    g.stroke();g.strokeStyle='#db4204';g.lineWidth=7;g.lineJoin='round';
    g.beginPath();values.forEach((v,i)=>g.lineTo(W*along[i],y(v)));g.stroke();
    let k=0;while(k<values.length-1&&along[k]<at)k++;
    g.fillStyle='#20242b';g.beginPath();g.arc(W*along[k],y(values[k]),10,0,tau);g.fill();
  }
  function redrawDepth(){
    const d=editor;
    const axis=C.copyPoint(d.axis,d.s.repeat,-chosen);
    const points=d.s.points.map((p,i)=>[...add(p,axis,d.values[i]-d.depths[i]),p[3]]);
    d.dirty=true;d.result={...d.s,points};
    paintGraph();invalidate();
  }
  function strokeDepth(e){
    const d=editor,r=profile.getBoundingClientRect();
    // A finger tracing right up to the edge should set the end point too.
    const dx=e.clientX-r.left,edge=e.pointerType==='touch'?9:5;
    const x=dx<=edge?0:dx>=r.width-edge?1:dx/r.width;
    const y=d.middle+d.extent*clamp(1-2*(e.clientY-r.top)/r.height,-.97,.97);
    const [x0,y0]=d.prev||[x,y];
    const radius=max(.055,1.4/d.values.length);
    d.raw=d.raw.map((v,i)=>{
      const u=d.along[i],a=clamp(u,min(x,x0),max(x,x0));
      const target=x===x0?y:mix(y0,y,(a-x0)/(x-x0));
      // Interpolate the segment itself exactly. Feather only untouched
      // samples, so a sparse stream of touch events can't scallop a line.
      const weight=1-smooth(min(1,abs(a-u)/radius));
      if(weight<d.weights[i]||weight<=0)return v;
      d.weights[i]=weight;
      return mix(d.original[i],target,weight);
    });
    d.values=d.raw.map((v,i,p)=>i&&i<p.length-1?(p[i-1]+2*v+p[i+1])*.25:v);
    d.at=x;d.prev=[x,y];redrawDepth();
  }
  $('lift').onclick=startDepth;
  profile.onpointerdown=e=>{
    e.preventDefault();profile.setPointerCapture(e.pointerId);editor.drawing=true;editor.prev=null;
    editor.raw=editor.values.slice();editor.original=editor.values;editor.weights=new Float64Array(editor.values.length);
    strokeDepth(e);
  };
  profile.onpointermove=e=>{if(editor?.drawing&&profile.hasPointerCapture(e.pointerId))strokeDepth(e)};
  profile.onpointerup=e=>{if(editor?.drawing&&profile.hasPointerCapture(e.pointerId))strokeDepth(e)};
  profile.onlostpointercapture=()=>{if(editor){editor.drawing=false;invalidate()}};
  profile.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();const d=editor;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      d.at=clamp(d.at+(e.key==='ArrowLeft'?-.05:.05),0,1);paintGraph();invalidate(false);
    }else{
      d.values=d.values.map((v,i)=>clamp(v+(e.key==='ArrowUp'?.1:-.1)*d.extent*
        (1-smooth(min(1,abs(d.along[i]-d.at)/.16))),d.middle-d.extent,d.middle+d.extent));
      redrawDepth();
    }
  };
  $('flatten').onclick=()=>{editor.values.fill(editor.middle);redrawDepth()};
  $('wave').onclick=()=>{
    const d=editor;
    d.values=d.along.map(t=>d.middle+d.extent*.78*sin(t*tau));redrawDepth();
  };
  $('commit').onclick=()=>{
    if(editor.dirty){
      const links=$('snap').checked?C.joins(doc.strokes,active):[];
      const copy=chosen;
      commit(sheet(C.connected(doc.strokes,active,editor.result,links),doc.key),active);
      chosen=copy;
    }
    $('depth-panel').close();
  };
  $('depth-panel').onclose=()=>{
    document.body.classList.remove('profiling');editor=null;transient=null;invalidate();
  };

  $('export').onclick=()=>modal('export-panel');
  function save(blob,ext){
    if(!blob)throw new Error('File could not be created.');
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.download='Loftbrush-'+(doc.key||'sketch')+'.'+ext;a.href=url;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function download(ext){
    if(saving||!doc.strokes.length)return;
    saving=true;
    const b=$(ext);
    b.disabled=true;b.setAttribute('aria-busy','true');
    try{
      if(ext==='glb')save(F.glb(doc.strokes,cameraState()),ext);
      else{
        const out=drawScene(view,doc.strokes,low,false,false,null,true);
        invalidate();save(await new Promise(done=>out.toBlob(done)),ext);
      }
      $('export-panel').close();announce(ext.toUpperCase()+' ready. Check your downloads.');
    }catch{
      $('export-panel').close();announce('Could not save the file. Try a smaller sketch.');
    }finally{b.disabled=false;b.removeAttribute('aria-busy');saving=false}
  }
  $('png').onclick=()=>download('png');
  $('glb').onclick=()=>download('glb');
  $('open-file').onclick=()=>$('import').click();
  $('import').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    e.target.value='';$('open-file').disabled=true;
    try{
      const {strokes,camera}=await F.read(file);
      if(!$('gallery-panel').open)return;
      $('gallery-panel').close();load(sheet(strokes));restoreCamera(camera);remember();useTool('orbit');
      announce('Opened your sketch. Use Pull to select and reshape any stroke.');
    }catch{
      $('file-error').hidden=false;$('file-error').textContent='Choose a GLB exported by Loftbrush. Your sketch is unchanged.';
    }finally{$('open-file').disabled=false}
  };

  let spaceHeld=false;
  document.addEventListener('keydown',e=>{
    if(isDialog()||e.defaultPrevented||e.altKey)return;
    const k=e.key.toLowerCase(),cmd=e.metaKey||e.ctrlKey;
    if(k==='escape'){
      if(drag||spin||replay||turn){e.preventDefault();stopMotion();if(drag)cancelGesture()}
      else if(pickingDepth){e.preventDefault();pickingDepth=false;guideText()}
      return;
    }
    if(drag){
      if(['arrowup','arrowdown'].includes(k)&&['draw','pull'].includes(drag.kind)){
        e.preventDefault();adjustDepth(k==='arrowup'?20:-20);
      }
      return;
    }
    if(cmd){
      if(k==='z'||k==='y'){
        e.preventDefault();$(k==='y'||e.shiftKey?'redo-btn':'undo-btn').click();
      }else if(k==='s'){e.preventDefault();$('export').click()}
      return;
    }
    if(k===' '&&e.target.tagName!=='BUTTON'&&e.target.tagName!=='A'){spaceHeld=true;e.preventDefault();return}
    const action={d:'draw',c:'coil',r:'orbit',p:'pull',e:'erase'}[k];
    const btn={home:'reset','-':'minus-btn','+':'plus-btn','=':'plus-btn','?':'help-btn',b:'brush',g:'grid-btn'}[k];
    if(action)document.querySelector('[data-tool='+action+']').click();
    else if(btn)$(btn).click();
    else if(['1','2','3'].includes(k))axisButtons[3-Number(k)].click();
    else if(['arrowleft','arrowright','arrowup','arrowdown'].includes(k)){
      stopMotion();manualView=true;
      yaw+=k==='arrowleft'?.13:k==='arrowright'?-.13:0;
      pitch=clamp(pitch+(k==='arrowup'?.13:k==='arrowdown'?-.13:0),-PI/2,PI/2);
      syncView();invalidate();
    }else return;
    e.preventDefault();
  });
  window.addEventListener('keyup',e=>{if(e.key===' ')spaceHeld=false});
  window.addEventListener('blur',()=>{spaceHeld=false;if(drag)cancelGesture()});
  window.addEventListener('pagehide',remember);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopMotion();remember()}});
  let restored=null;
  try{
    const data=JSON.parse(sessionStorage.getItem(draftKey));
    if(data){doc=sheet(F.parse(data));restored=data}
  }catch{}
  if(!restored)doc=sheet(studies.koi.make(),'koi',true);
  resize();
  if(restored)restoreCamera(restored);
  // A visitor who already turned the koi should see the same side here.
  const angle=new URLSearchParams(location.hash.slice(1)).get('angle')?.split(',').map(Number);
  const fromPreview=angle?.length===2&&angle.every(Number.isFinite)&&abs(angle[1])<=PI/2;
  if(!restored&&fromPreview){
    [yaw,pitch]=angle;manualView=true;fit();
  }
  new ResizeObserver(resize).observe(stage);
  useTool('draw');refresh();
  // Embedded projects must be ready to draw or close with the first key.
  if(window.parent===window&&!restored&&!fromPreview&&!reduced.matches){
    const startYaw=yaw; yaw-=.45;pitch+=.105;
    ({aim,scale}=framed(doc.strokes,yaw,pitch,.81));syncView();
    spinTo(startYaw,studies.koi.pitch,2100,true);
  }
})();
