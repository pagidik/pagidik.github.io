'use strict';
(() => {
  // The still image and both links also work without the renderer.
  const C=window.Curves,koi=window.studies?.koi;
  if(!C||!koi||!window.formStage)return;
  const root=document.querySelector('.spotlight'),get=s=>root.querySelector(s);
  const view=get('.sketch-view'),canvas=get('#koi'),range=get('input'),count=get('.scrub span');
  const play=get('.sketch-play'),turn=get('.sketch-turn'),controls=get('.sketch-controls');
  const strokes=koi.make(),points=strokes.flatMap(s=>C.copies(s).flat());
  const total=strokes.length,ground=C.bounds(strokes).low-.54;
  const render=formStage(canvas,get('canvas'),request);
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const openSketch=document.querySelector('[data-demo="loftbrush"]');
  let yaw=koi.yaw,pitch=koi.pitch,visible=total,drag=null,frame=0,started=null,move=null,turned=false;
  range.max=total;
  function request(){
    if(!frame)frame=requestAnimationFrame(draw);
  }
  function amount(n){
    visible=C.clamp(n,1,total);
    const shown=Math.ceil(visible);
    count.textContent=shown===1?'1 stroke':shown+' strokes';
    range.value=shown;
    range.setAttribute('aria-valuetext',shown+' of '+total+' strokes');
    range.style.setProperty('--part',100*(visible-1)/(total-1)+'%');
  }
  function playback(on){
    started=on?performance.now()-(visible===total?0:visible/total)*6800:null;
    const title=on?'Pause drawing':visible===total?'Replay the koi drawing':'Continue drawing';
    play.title=title;play.setAttribute('aria-label',title);
    play.querySelector('use').setAttribute('href',on?'#pause':'#play');
    request();
  }
  function turnLabel(reset){
    if(turned===reset)return;
    turned=reset;
    const title=reset?'Reset koi view':'Turn the koi';
    turn.title=title;turn.setAttribute('aria-label',title);
    turn.querySelector('span').textContent=reset?'Reset view':'Drag to turn';
    turn.querySelector('use').setAttribute('href',reset?'#reset':'#orbit');
  }
  function glide(x,y,ms){
    move={x,y,from:yaw,tilt:pitch,time:performance.now(),ms:reduced.matches?0:ms};
    request();
  }
  function camera(w,h){
    // Fit the complete drawing even while showing only its first few lines.
    const plane=C.camera(yaw,pitch,[0,0,0],1,0,0);
    let l=Infinity,r=-l,t=l,b=-l;
    for(const p of points){
      const [x,y]=plane.project(p);
      l=Math.min(l,x-p[3]);r=Math.max(r,x+p[3]);
      t=Math.min(t,y-p[3]);b=Math.max(b,y+p[3]);
    }
    const scale=Math.min(w*.985/(r-l),h*.88/(b-t));
    return C.camera(yaw,pitch,plane.delta((l+r)/2,(t+b)/2+.015*h/scale),scale,w,h);
  }
  function draw(now){
    frame=0;
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    if(move){
      const t=move.ms?C.clamp((now-move.time)/move.ms,0,1):1,f=1-(1-t)**3;
      yaw=move.from+(move.x-move.from)*f;pitch=move.tilt+(move.y-move.tilt)*f;
      if(t===1)move=null;
    }
    if(started!==null){
      amount((now-started)/6800*total);
      if(visible===total)playback(false);
    }
    let draft=null,lines=strokes;
    if(visible<total){
      const n=Math.floor(visible);
      lines=strokes.slice(0,n);
      if(visible>n){
        const s=strokes[n],end=Math.max(2,Math.ceil((visible-n)*s.points.length));
        draft={...s,points:s.points.slice(0,end)};
        lines.push(draft);
      }
    }
    render(camera(w,h),lines,ground,false,!!(move||drag||started!==null),draft);
    canvas.dataset.angle=yaw+','+pitch;
    if(!view.classList.contains('ready')){
      canvas.hidden=controls.hidden=false;
      canvas.tabIndex=0;view.classList.add('ready');
    }
    if(move||started!==null)request();
  }
  play.onclick=()=>playback(started===null);
  range.oninput=()=>{amount(+range.value);playback(false)};
  function reset(){
    glide(koi.yaw,koi.pitch,590);turnLabel(false);
  }
  turn.onclick=()=>{
    if(turned)reset();
    else {glide(koi.yaw-1.16,.54,680);turnLabel(true)}
  };
  canvas.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    move=null;canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
  };
  canvas.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return;
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
    drag.moved=true;
    const gain=5/view.clientWidth;
    yaw=drag.yaw-(e.clientX-drag.x)*gain;
    pitch=C.clamp(drag.pitch+(e.clientY-drag.y)*gain,-1.5,1.5);
    turnLabel(true);request();
  };
  canvas.onpointerup=e=>{
    if(e.pointerId===drag?.id&&!drag.moved)openSketch.click();
  };
  // Assistive technology can activate the sketch without a pointer gesture.
  canvas.onclick=e=>{if(e.detail===0)openSketch.click()};
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null;request()};
  canvas.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();openSketch.click();return}
    if(e.key==='Home'){e.preventDefault();reset();return}
    if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key))return;
    e.preventDefault();move=null;
    yaw+=e.key==='ArrowLeft'?.18:e.key==='ArrowRight'?-.18:0;
    pitch=C.clamp(pitch+(e.key==='ArrowUp'?.16:e.key==='ArrowDown'?-.16:0),-1.5,1.5);
    turnLabel(true);request();
  };
  function pause(){
    if(started!==null)playback(false);
    if(move){yaw=move.x;pitch=move.y;move=null;request()}
  }
  new ResizeObserver(request).observe(view);
  new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)pause()}).observe(root);
  new MutationObserver(()=>{if(document.querySelector('dialog[open]'))pause()})
    .observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  amount(total);
  if(!reduced.matches&&!document.querySelector('dialog[open]')){
    yaw-=.6;pitch+=.115;glide(koi.yaw,koi.pitch,2200);
  }else request();
})();
