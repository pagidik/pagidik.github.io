/* Guided drawing uses the same renderer, strokes and file format as free
   drawing. Each completed move keeps its own pen and hand-drawn profile. */
'use strict';
(() => {
  const C=window.Curves,models=window.formDesigns,P=window.guidePens;
  if(!models||!P)return;
  const {clamp,mix,tau}=C;
  const {abs,hypot,min,max,PI}=Math;
  const $=id=>document.getElementById(id);
  const tuning={
    lamp:['Reach',6,'dx'],flower:['Petal lift',0,'dy'],butterfly:['Wingspan',1,'dx'],
    chair:['Arm height',2,'dy'],vase:['Vase width',0,'dx'],koi:['Tail lift',2,'dy']
  };
  const key='kp.loftbrush.guides.2';
  const distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
  const boot=new URL(location.href).searchParams.get('guide');
  const isDesign=id=>Object.hasOwn(models,id)&&!!models[id].name;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');

  // Frame the whole object, including parts yet to be drawn. Tubes have
  // radius across their axis, not along it (especially the lamp's base).
  function frame(strokes,yaw,pitch,w,h,pad){
    const plane=C.camera(yaw,pitch,[0,0,0],1,0,0);
    let l=Infinity,t=l,r=-l,b=r,n=r,f=l;
    for(const s of strokes)for(const pts of C.copies(s))for(let i=0;i<pts.length;i++){
      const p=pts[i],[x,y,z]=plane.project(p);
      let rx=p[3],ry=p[3];
      if(rx>.2){
        const tangent=C.unit(C.add(pts[i+1]||p,pts[i-1]||p,-1));
        rx*=Math.sqrt(max(0,1-C.dot(tangent,plane.right)**2));
        ry*=Math.sqrt(max(0,1-C.dot(tangent,plane.up)**2));
      }
      l=min(l,x-rx);r=max(r,x+rx);t=min(t,y-ry);b=max(b,y+ry);
      n=max(n,z);f=min(f,z);
    }
    const zoom=min((w-2*pad)/(r-l),(h-2*pad)/(b-t));
    return C.camera(yaw,pitch,plane.delta((l+r)/2,(t+b)/2,(n+f)/2),max(1,zoom),w,h);
  }

  function closeUp(part,w,h){
    const {yaw,pitch,aim,span}=part.view;
    const plane=C.camera(yaw,pitch,aim,1,0,0);
    const pad=clamp(min(w,h)*.09,24,48);
    let scale=min(w,h)/span;
    for(const point of part.line){
      const [x,y]=plane.project(point);
      scale=min(scale,max(1,w/2-pad)/max(.01,abs(x)),max(1,h/2-pad)/max(.01,abs(y)));
    }
    return C.camera(yaw,pitch,aim,scale,w,h);
  }
  function glide(from,to,t){
    const angle=c=>Math.atan2(c.front[0],c.front[2]);
    const pitch=c=>Math.asin(clamp(c.front[1],-1,1));
    const aim=C.between(from.center,to.center,t);
    // Pull back a little when crossing the lamp so the eye can follow.
    const distance=C.distance(from.center,to.center);
    const span=mix(1/from.scale,1/to.scale,t)+distance*Math.sin(PI*t)*.7/min(to.width,to.height);
    return C.camera(mix(angle(from),angle(to),t),mix(pitch(from),pitch(to),t),aim,1/span,to.width,to.height);
  }

  // Sample at equal screen distances so the guide tracks a finger around
  // tight bends just as easily as along a straight line.
  function route(line,view){
    const points=line.map(p=>{const [x,y]=view.project(p);return [x,y,0]});
    const length=C.arc(points).at(-1);
    return C.resample(points,length/112,112);
  }
  const grounded=id=>['lamp','chair','vase'].includes(id);
  function ground(strokes,id){
    // Keep the rigid objects resting on their bases even when the foot is a
    // wide, shallow tube. The organic designs float a little above the paper.
    if(!grounded(id))return C.bounds(strokes).low-.46;
    let y=Infinity;
    for(const s of strokes)for(const p of s.points)y=min(y,p[1]-min(p[3],.09));
    return y-.035;
  }
  // Reuse a stroke's mesh while a different part changes. Check every
  // coordinate, including the radius, before sharing a renderer cache entry.
  function identical(a,b){
    if(!b||a.ink!==b.ink||a.style!==b.style||a.repeat!==b.repeat||a.points.length!==b.points.length)return false;
    for(let i=0;i<a.points.length;i++){
      const p=a.points[i],q=b.points[i];
      if(p[0]!==q[0]||p[1]!==q[1]||p[2]!==q[2]||p[3]!==q[3])return false;
    }
    return true;
  }
  function fresh(){
    return {at:0,dx:0,dy:0,weight:0,reversed:false,trail:[[0,0,1]]};
  }
  function follow(samples,progress,from,to,tolerance){
    // Fill gaps between events on a slow device. Search forward locally so
    // the return side of a petal cannot be mistaken for the first side.
    const gap=distance(from,to);
    if(gap<.001)return;
    const count=clamp(Math.ceil(gap/4),1,128),end=samples.length-1;
    const windowSize=Math.ceil(10/max(.2,distance(samples[0],samples[1])))+2;
    for(let j=1;j<=count;j++){
      const point=[mix(from[0],to[0],j/count),mix(from[1],to[1],j/count)];
      let best=progress.at,score=distance(point,samples[best]);
      for(let k=progress.at+1;k<=min(end,progress.at+windowSize);k++){
        const d=distance(point,samples[k]);
        if(d<score){score=d;best=k}
      }
      if(score>tolerance||best===progress.at)continue;
      const weight=best-progress.at;
      // Keep the local departure from the ideal path, including stylus
      // pressure. Fill missed samples in path order on slow touch screens.
      const last=progress.trail.at(-1);
      const next=[(point[0]-samples[best][0])/tolerance,(point[1]-samples[best][1])/tolerance,
        mix(from[2],to[2],j/count)];
      for(let k=1;k<=weight;k++)progress.trail.push(C.between(last,next,k/weight));
      progress.dx+=weight*(point[0]-samples[best][0]);
      progress.dy+=weight*(samples[best][1]-point[1]);
      progress.weight+=weight;progress.at=best;
    }
  }

  function setup({drawScene,brush,prepare,restore,exportFile}){
    const board=$('trace'),pen=board.getContext('2d');
    const ghost=$('template-model'),canvas=$('geometry'),incoming=$('incoming'),picker=$('design-panel');
    const cards=new Map(),saved=new Map();
    let id='',moves=[],redo=[],color=0,steps=[],strokes=[],angle,view,low;
    let w=0,h=0,box,samples,progress=fresh(),finger=null;
    let bars=[],placed=[],lastGrowth=-1,preview;
    let tool,goal,changed=false,edit=null;
    const demoPen=()=>changed||progress.at?tool:goal;
    const livePen=()=>movie?.kind==='add'||movie?.kind==='watch'?demoPen():tool;
    const hint=missing=>missing?'Tap '+missing+', then trace from the dot.':current().hint;
    const sync=P.controls((next,fromGoal)=>{
      stopDemo();
      tool=next;
      if(edit){
        moves[edit.index]={...moves[edit.index],brush:tool,paintedOn:color};
        sync(tool,goal);dirty=true;requestFrame();return;
      }
      changed=true;
      const missing=sync(tool,goal);
      say(progress.at?'Continue from the dot.':fromGoal?hint(missing):current().hint);
      render();remember();
    },()=>!!id&&(!done()||!!edit)&&!finger&&movie?.kind!=='add');
    let movie=null,raf=0,notice=0,dirty=false,labelBox;
    const done=()=>moves.length===steps.length;
    const current=()=>steps[moves.length];
    const focus=()=>board.focus({preventScroll:true});
    const say=text=>{$('step-note').textContent=text};
    const canFinish=()=>progress.at>=(samples.length-1)*.86;
    const tolerance=()=>clamp(min(w,h)*.073,20,38);
    function remember(){
      if(!id||edit)return;
      const partial=!done()&&progress.at?{...progress}:null;
      saved.set(id,{moves:moves.slice(),color,partial,tool,changed,angle:done()?angle.slice():null});
      try{sessionStorage.setItem(key,JSON.stringify(Object.fromEntries(saved)))}catch{}
    }
    try{
      // Start the new lamp lesson at its foot, even for someone who has
      // already tried the former three gestures. Keep the other projects.
      const savedHere=sessionStorage.getItem(key);
      const data=JSON.parse(savedHere||sessionStorage.getItem('kp.loftbrush.guides.1'))||{};
      if(!savedHere)delete data.lamp;
      for(const k of Object.keys(models)){
        const s=data[k];
        if(!s||!Array.isArray(s.moves)||s.moves.length>models[k].count||
          !s.moves.every(p=>p&&[p.dx,p.dy].every(v=>Number.isFinite(v)&&abs(v)<=1)))continue;
        if(!Number.isInteger(s.color)||!models[k].choices[s.color])continue;
        if(!Array.isArray(s.angle)||s.angle.length!==2||!s.angle.every(Number.isFinite)||abs(s.angle[1])>PI/2)s.angle=null;
        for(const move of s.moves){
          if(!P.valid(move.brush))delete move.brush;
          if(!Number.isInteger(move.paintedOn)||!models[k].choices[move.paintedOn])delete move.paintedOn;
          if(!P.validTrail(move.trail))delete move.trail;
        }
        if(!P.valid(s.tool))s.tool=null;
        const p=s.partial;
        if(!p||!Number.isInteger(p.at)||p.at<1||p.at>112||p.weight!==p.at||
           ![p.dx,p.dy].every(v=>Number.isFinite(v)&&abs(v)<=p.weight*40))s.partial=null;
        if(s.partial&&!P.validTrail(p.trail,p.at))p.trail=Array.from({length:p.at+1},()=>[0,0,1]);
        saved.set(k,s);
      }
    }catch{}
    function address(value){
      if(window.parent!==window)return;
      const url=new URL(location.href);
      if(value)url.searchParams.set('guide',value);
      else url.searchParams.delete('guide');
      if(url.href!==location.href)history.replaceState(history.state,'',url);
    }
    const illustration=k=>'../portfolio/form/guide-'+k+'.webp'+(k==='lamp'?'?v=2':'');
    function choose(){
      if(id){stopDemo();remember()}
      for(const [k,model] of Object.entries(models)){
        if(!isDesign(k))continue;
        const entry=saved.get(k),count=entry?.moves.length||0;
        if(!cards.has(k)){
          const card=document.createElement('button');
          card.dataset.guide=k;
          if(k==='flower')card.id='start-flower';
          const photo=document.createElement('img');
          photo.src=illustration(k);
          photo.alt='';photo.width=480;photo.height=324;photo.draggable=false;
          const title=document.createElement('b'),label=document.createElement('small');
          title.textContent=model.name;
          const icon=$('lesson').lastElementChild.cloneNode(true);
          card.append(photo,title,label,icon);
          card.onclick=()=>{picker.close();start(k)};
          $('design-list').append(card);
          cards.set(k,{card,label,total:model.count});
        }
        const {card,label,total}=cards.get(k);
        card.toggleAttribute('data-resume',!!(count||entry?.partial));
        label.textContent=count===total?'View your design':count||entry?.partial?'Resume step '+(count+1)+' of '+total:total+(total===1?' step':k==='lamp'?' short strokes':' steps');
      }
      picker.showModal();picker.scrollTop=0;
    }
    function start(next){
      if(!isDesign(next))return;
      if(id===next){focus();return}
      if(id){finishPaint(false);remember();clear()}else prepare();
      id=next;const s=saved.get(id);
      moves=s?.moves.slice()||[];color=s?.color||0;angle=s?.angle?.slice();
      tool=P.pick(s?.tool||brush);changed=!!s?.changed;
      redo=[];progress=fresh();
      $('workshop').hidden=board.hidden=false;
      board.setAttribute('data-touch','');
      $('edit-part').replaceChildren(new Option('Choose part',''),...P.labels[id].map((label,i)=>new Option((i+1)+'. '+label,i)));
      $('design-name').textContent=models[id].name;
      if(id==='lamp')$('part-map').querySelector('img').src=illustration(id);
      createFinishes();address(id);build(false,s?.partial);focus();
    }
    function clear(){
      clearTimeout(notice);cancelAnimationFrame(raf);raf=0;movie=null;
      dirty=false;finger=null;resetWatch();board.removeAttribute('aria-busy');
    }
    function leave(keep){
      if(!id)return;
      finishPaint(false);
      const result=keep&&done()?snapshot():null;
      remember();clear();id='';address('');
      $('workshop').hidden=board.hidden=ghost.hidden=true;
      incoming.hidden=true;ghost.width=incoming.width=board.width=1;
      delete document.body.dataset.guiding;
      document.body.removeAttribute('data-parts');
      steps=[];strokes=[];placed=[];samples=null;
      restore(result);
    }
    function createFinishes(){
      const group=$('finishes');group.replaceChildren();
      models[id].choices.forEach(({ink,label},i)=>{
        const button=document.createElement('button');
        button.dataset.ink=ink;button.title=label;
        button.setAttribute('aria-label',label+' finish');
        button.style.setProperty('--paint','linear-gradient(135deg,'+C.inks[ink].slice().reverse().join(',')+')');
        button.onclick=()=>{if(i!==color){color=i;updateFinish();updateModel()}};
        group.append(button);
      });
      $('tune').querySelector('span').textContent=tuning[id][0];
    }
    function updateFinish(){
      Array.from($('finishes').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===color)));
      const first=$('finishes').firstElementChild;
      const custom=moves.some((m,i)=>m.brush&&m.brush.ink!==P.suggest(id,i,moves).ink);
      const stops=custom?[...new Set(moves.map((m,i)=>m.brush?.ink||P.suggest(id,i,moves).ink))].map(k=>C.inks[k][1]):
        C.inks[models[id].choices[0].ink].slice().reverse();
      const mode=custom?'conic-gradient(':'linear-gradient(135deg,';
      first.style.setProperty('--paint',mode+stops.concat(custom?stops[0]:[]).join(',')+')');
      first.title=custom?'Your colors':models[id].choices[0].label+' finish';
      first.setAttribute('aria-label',first.title);
      const [,i,field]=tuning[id];
      $('adjust-shape').value=Math.round(100*moves[i][field]);
    }
    const finishHelp='Drag to turn. Tap to edit.';
    // Work on a copy until Apply. A brush edit only changes the settings
    // on the selected move, leaving its hand trace and later parts intact.
    function choosePart(i){
      if(!done()||finger||!P.labels[id][i])return;
      stopDemo();
      if(!edit){
        edit={moves,tool};
        moves=moves.slice();
        document.body.setAttribute('data-retouch','');
        $('drawing-tools').hidden=$('paint-actions').hidden=false;
        $('design-edit').hidden=true;
      }
      if(dirty)geometry();
      edit.index=i;
      tool=P.active(id,i,steps[i],moves);goal=P.suggest(id,i,moves);
      sync(tool,goal);
      clearTimeout(notice);
      $('step-title').textContent=P.labels[id][i];
      $('step-count').textContent='Part '+(i+1)+' of '+steps.length;
      say('Change the brush, color or size.');
      resize(true);
    }
    function finishPaint(apply){
      if(!edit)return;
      if(!apply)moves=edit.moves;
      tool=edit.tool;edit=null;
      document.body.removeAttribute('data-retouch');
      $('paint-actions').hidden=$('drawing-tools').hidden=true;
      $('design-edit').hidden=false;
      $('step-title').textContent='Make it yours';
      $('step-count').textContent='Complete';
      say(finishHelp);
      dirty=true;updateFinish();resize(true);remember();
    }
    $('edit-part').onchange=e=>{
      if(e.target.value!=='')choosePart(Number(e.target.value));
      e.target.value='';
    };
    $('apply-paint').onclick=()=>finishPaint(true);
    $('cancel-paint').onclick=()=>finishPaint(false);
    function updateModel(){
      dirty=true;requestFrame();remember();
    }
    $('adjust-shape').oninput=e=>{
      const [,i,field]=tuning[id];
      moves[i]={...moves[i],[field]:Number(e.target.value)/100};
      updateModel();
    };
    function geometry(){
      const previous=steps;
      steps=models[id].make(moves,color);
      const plain=color?models[id].make(moves):steps;
      for(let i=0;i<steps.length;i++){
        const step=steps[i];
        step.materials=plain[i].strokes.map(s=>s.ink);
        P.apply(id,i,step,moves[i],moves,color);
      }
      for(let i=0;i<steps.length;i++){
        const before=previous[i]?.strokes,after=steps[i].strokes;
        if(!before)continue;
        for(let j=0;j<after.length;j++)if(identical(after[j],before[j]))after[j]=before[j];
      }
      strokes=steps.flatMap(s=>s.strokes);
      low=ground(strokes,id);dirty=false;
    }
    function milestones(){
      bars=steps.map((_,i)=>{
        const bar=document.createElement('i');
        if(i<moves.length)bar.style.setProperty('--fill','100%');
        if(i===moves.length)bar.className='active';
        return bar;
      });
      const track=$('milestones'),chapters=!!current()?.chapter;
      document.body.toggleAttribute('data-parts',chapters);
      if(!chapters){track.replaceChildren(...bars);return}
      const groups=new Map();
      steps.forEach(({chapter},i)=>{
        if(!groups.has(chapter)){
          const group=document.createElement('div'),label=document.createElement('span');
          label.textContent=chapter;
          if(current().chapter===chapter)group.className='now';
          group.append(label);groups.set(chapter,group);
        }
        groups.get(chapter).append(bars[i]);
      });
      track.replaceChildren(...groups.values());
    }
    function build(reveal=false,resume=null){
      const previous=reveal&&!reduced.matches&&steps[0]?.view?view:null;
      clear();progress=resume?{...resume}:fresh();geometry();
      const ready=done(),model=models[id];
      placed=ready?strokes:steps.slice(0,moves.length).flatMap(s=>s.strokes);
      document.body.dataset.guiding=ready?'finish':'trace';
      $('step-count').textContent=ready?'Complete':'Step '+(moves.length+1)+' of '+steps.length;
      milestones();
      $('step-undo').disabled=!moves.length&&!progress.at;$('step-redo').disabled=!redo.length;
      $('part-picker').hidden=!ready;
      $('drawing-tools').hidden=$('trace-actions').hidden=ready;$('design-edit').hidden=!ready;
      ghost.hidden=incoming.hidden=ready;
      if(ready)incoming.width=ghost.width=1;
      board.setAttribute('aria-label',ready?'Drag to rotate the design, or use the arrow keys. Tap a part to change its brush.':'Drag along the orange path, or press Enter to add the step.');
      if(ready){
        $('step-title').textContent='Make it yours';
        say(finishHelp);
        updateFinish();
        if(!angle)angle=model.to.slice();
      }else{
        angle=model.from.slice();
        goal=P.suggest(id,moves.length,moves);
        const missing=sync(tool,goal);
        $('step-title').textContent=current().title;
        say(resume?'Continue from the orange dot.':changed?current().hint:hint(missing));
      }
      const turn=ready&&reveal&&!reduced.matches;
      if(previous){
        if(ready)angle=model.to.slice();
        const next=current()?.view;
        const change=next?C.distance(previous.center,next.aim)+abs(next.pitch-Math.asin(previous.front[1])):4;
        movie={kind:'focus',from:previous,t:0,start:performance.now(),duration:change<.1?280:ready?1170:730};
        board.setAttribute('aria-busy','true');
      }else if(turn){
        angle=model.from.slice();
        movie={kind:'reveal',start:performance.now(),duration:980};
      }else if(ready&&reveal)angle=model.to.slice();
      resize(true);remember();if(movie)requestFrame();
    }

    function resize(force=false){
      if(!id)return;
      box=board.getBoundingClientRect();
      if(!force&&w===box.width&&h===box.height)return;
      w=max(1,box.width);h=max(1,box.height);finger=null;
      const density=min(2,devicePixelRatio||1);
      board.width=Math.round(w*density);board.height=Math.round(h*density);
      pen.setTransform(board.width/w,0,0,board.height/h,0,0);
      render();
    }
    function render(){
      if(dirty)geometry();
      const dim=min(w,h);
      const part=current(),target=part?.view?closeUp(part,w,h):
        frame(strokes,...angle,w,h,min(dim*.2,max(24,dim*(done()?.068:.092))));
      const moving=movie?.kind==='focus';
      view=moving?glide(movie.from,target,movie.t):target;
      view.grounded=grounded(id);view.closeUp=!!part?.view&&!moving;
      ghost.hidden=incoming.hidden=moving||done();
      if(moving||done()){
        drawScene(view,done()?strokes:placed,low,false,!!(movie||finger));
        return;
      }
      // For a construction lesson, show only the next part in pale ink.
      // The rest of the model is revealed as each part is built.
      preview={...part,strokes:part.strokes.slice()};
      // A pale reference keeps the example's colors until the artist
      // picks a tool or starts drawing. Preview changes never edit a move.
      if(changed||progress.at||finger)P.apply(id,moves.length,preview,{brush:livePen(),paintedOn:color},moves,color);
      const withPart=placed.concat(preview.strokes);
      drawScene(view,part.view?withPart:withPart.concat(steps.slice(moves.length+1).flatMap(s=>s.strokes)),low,false);
      ghost.width=canvas.width;ghost.height=canvas.height;
      ghost.getContext('2d').drawImage(canvas,0,0);
      if(part.grow==null){
        if(!part.view&&moves.length<steps.length-1)drawScene(view,withPart,low,false);
        incoming.width=canvas.width;incoming.height=canvas.height;
        incoming.getContext('2d').drawImage(canvas,0,0);
      }
      drawScene(view,placed,low,false);
      lastGrowth=0;
      samples=route(part.line,view);
      if(progress.reversed)samples.reverse();
      paint();
    }
    function line(pts,from,to,color,width,dashes=[]){
      if(to<=from)return;
      pen.beginPath();pen.moveTo(...pts[from]);
      for(let i=from+1;i<=to;i++)pen.lineTo(...pts[i]);
      pen.strokeStyle=color;pen.lineWidth=width;pen.setLineDash(dashes);pen.stroke();
    }
    function dot(p,r,ink){
      pen.fillStyle=ink;pen.beginPath();pen.arc(p[0],p[1],r,0,tau);pen.fill();
    }
    function tag(p,label){
      pen.font='700 12px Jakarta, Arial, sans-serif';
      const bw=Math.ceil(pen.measureText(label).width)+20,bh=26;
      let x=0,y=0,score=-1;
      // Place the label on a clear side of the dot for any aspect ratio.
      for(const [dx,dy] of [[-1,0],[0,-1],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]){
        const sx=clamp(p[0]+dx*(bw/2+18),bw/2+2,w-bw/2-2);
        const sy=clamp(p[1]+dy*32,bh/2+2,h-bh/2-2);
        let gap=Infinity;
        for(const [px,py] of samples){
          gap=min(gap,hypot(max(0,abs(px-sx)-bw/2),max(0,abs(py-sy)-bh/2)));
        }
        const fit=min(18,gap)-(dx&&dy?4:0);
        if(fit>score){x=sx;y=sy;score=fit}
      }
      if(score<5)return;
      labelBox={x,y,bw,bh};
      pen.fillStyle='#222321';
      pen.beginPath();pen.roundRect(x-bw/2,y-bh/2,bw,bh,14);pen.fill();
      pen.textAlign='center';pen.textBaseline='middle';pen.fillStyle='white';pen.fillText(label,x,y+.2);
    }
    function grow(index,end){
      const step=preview,t=index/end;
      if(step.grow==null){incoming.style.opacity=String(C.smooth(t));return}
      incoming.style.opacity='0';
      if(index===lastGrowth)return;
      lastGrowth=index;
      let next=[];
      if(index&&step.grow==='repeat'){
        const count=Math.ceil(step.strokes.length*t);
        next=progress.reversed?step.strokes.slice(-count):step.strokes.slice(0,count);
      }else if(index){
        const stroke=step.strokes[step.grow],n=stroke.points.length;
        const count=clamp(1+Math.round(t*(n-1)),2,n);
        const points=progress.reversed?stroke.points.slice(-count):stroke.points.slice(0,count);
        next=[{...stroke,points}];
      }
      drawScene(view,placed.concat(next),low,false,!!index);
    }
    // Draw on the overlay immediately. A little smoothing steadies a
    // finger while the saved samples still follow the artist's own curve.
    function wetLine(index){
      const {style,ink,width}=livePen(),palette=C.inks[ink];
      const trace=progress.trail,amount=tolerance();
      const raw=samples.slice(0,index+1).map(([x,y],j)=>{
        const [dx,dy,p]=trace[j]||[0,0,1];
        return [x+dx*amount,y+dy*amount,p];
      });
      const pts=C.fair(raw,2),left=[],right=[];
      const [a,b]=pts[0],[u,v]=pts.at(-1);
      const hue=pen.createLinearGradient(a,b,u,v);
      palette.forEach((color,j)=>hue.addColorStop(j/(palette.length-1),color));
      let normal=[0,1];
      for(let j=0;j<=index;j++){
        const [x,y,force]=pts[j],t=j/index;
        const before=pts[max(0,j-2)],after=pts[min(index,j+2)];
        const dx=after[0]-before[0],dy=after[1]-before[1],d=hypot(dx,dy);
        if(d>.01)normal=[-dy/d,dx/d];
        const flat=style==='ribbon'?.2+.8*abs(Math.cos((t-.4)*2.95)):1;
        const r=max(.4,width*.5*P.nib(style,t)*flat*force);
        left.push([x+normal[0]*r,y+normal[1]*r]);
        right.push([x-normal[0]*r,y-normal[1]*r]);
      }
      pen.beginPath();
      for(const [x,y] of left)pen.lineTo(x,y);
      for(const [x,y] of right.reverse())pen.lineTo(x,y);
      pen.closePath();
      pen.fillStyle=hue;pen.fill();
      pen.lineWidth=1.4;pen.strokeStyle=ink==='bone'||ink==='pearl'?'#72552e8c':'#201a1924';pen.stroke();
      line(left,0,index,'#ffffff91',1.15);
      return [u,v];
    }
    function paint(index=progress.at){
      const end=samples.length-1,target=samples[end];
      const orange='#d84008',white='#fffefa';
      pen.clearRect(0,0,w,h);labelBox=null;
      grow(index,end);
      pen.lineCap='round';pen.lineJoin='round';
      line(samples,index,end,white,8);
      line(samples,index,end,orange,3.6,[5,8]);
      pen.setLineDash([]);
      const here=index?wetLine(index):samples[0];
      const mid=Math.round(mix(index,end,.54));
      if(mid>index&&distance(samples[mid],here)>27&&distance(samples[mid],target)>25){
        const p=samples[mid],q=samples[mid-1];
        pen.save();pen.translate(p[0],p[1]);pen.rotate(Math.atan2(p[1]-q[1],p[0]-q[0]));
        pen.beginPath();pen.moveTo(-4,-5);pen.lineTo(3,0);pen.lineTo(-4,5);
        pen.lineWidth=6;pen.strokeStyle=white;pen.stroke();pen.lineWidth=3.5;pen.strokeStyle=orange;pen.stroke();pen.restore();
      }
      dot(target,10,white);dot(target,8,orange);dot(target,5,white);
      if(finger&&index){
        dot(here,6,white);dot(here,4,C.inks[tool.ink][0]);
      }else{
        dot(here,17,'#e851162b');dot(here,12,white);dot(here,9.5,orange);
        dot(here,3.2,white);
      }
      if(!finger&&!movie)tag(here,index?'Continue':'Start');
      bars[moves.length].style.setProperty('--fill',100*index/end+'%');
    }
    function requestFrame(){
      if(!raf)raf=requestAnimationFrame(tick);
    }
    function tick(now){
      raf=0;
      if(!id)return;
      if(!movie){
        if(done())render();else paint();
        return;
      }
      const t=clamp((now-movie.start)/movie.duration,0,1),v=C.smooth(t);
      if(movie.kind==='focus'){
        if(t===1){
          movie=null;board.removeAttribute('aria-busy');remember();
        }else if(t<.24){
          requestFrame();return;
        }else movie.t=C.smooth((t-.24)/.76);
        render();
      }else if(movie.kind==='reveal'){
        const {from,to}=models[id];
        angle=[mix(from[0],to[0],v),mix(from[1],to[1],v)];
        if(t===1){movie=null;remember()}
        render();
      }else if(t===1){
        const add=movie.kind==='add';
        movie=null;resetWatch();
        if(add){advance(false);return}
        render();say(progress.at?'Keep going from the dot.':'Your turn. Drag from the dot to the ring.');
      }else{
        const index=Math.round(mix(progress.at,samples.length-1,min(1,v*1.06)));
        paint(index);
      }
      if(movie)requestFrame();
    }
    function resetWatch(){
      const b=$('watch-step');
      b.setAttribute('aria-pressed','false');b.querySelector('span').textContent='Show me';
      b.querySelector('use').setAttribute('href','#play');
      $('add-step').disabled=false;
    }
    function stopDemo(){
      if(!movie)return;
      const moving=movie.kind==='focus';
      movie=null;resetWatch();board.removeAttribute('aria-busy');
      if(moving){render();remember()}
      else if(!done()){render();say(current().hint)}
      else {render();remember()}
    }
    function demo(add){
      if(finger||done()||movie?.kind==='add')return;
      if(movie){const watching=movie.kind==='watch';stopDemo();if(!add&&watching)return}
      if(add&&reduced.matches){advance(false);return}
      movie={kind:add?'add':'watch',start:performance.now(),duration:add?480:2000};
      render();
      if(add)$('add-step').disabled=true;
      else{
        const b=$('watch-step');
        b.setAttribute('aria-pressed','true');b.querySelector('span').textContent='Stop';
        b.querySelector('use').setAttribute('href','#stop');
        say('Watch the dot travel to the ring.');
      }
      requestFrame();
    }
    function advance(byHand){
      if(done())return;
      const divisor=max(1,progress.weight)*tolerance()*.56;
      const value=d=>byHand?clamp(d/divisor,-1,1):0;
      const move={dx:value(progress.dx),dy:value(progress.dy)};
      if(byHand||changed||progress.at)move.brush=P.pick(tool);
      else if(id==='lamp'&&(moves.length===11||moves.length===12)&&moves.at(-1)?.brush)move.brush=P.pick(goal);
      if(move.brush&&color)move.paintedOn=color;
      if(progress.at){
        const trail=progress.trail.slice();
        const rest=112-progress.at;
        for(let k=1;k<=rest;k++)trail.push(C.between(progress.trail.at(-1),[0,0,1],k/rest));
        move.trail=progress.reversed?trail.reverse():trail;
      }
      moves.push(move);changed=false;
      redo=[];build(true);focus();
    }
    function travel(forward){
      if(finger)return;
      if(edit){finishPaint(false);return}
      stopDemo();
      if(!forward&&progress.at){
        if(progress.reversed)samples.reverse();
        progress=fresh();paint();say(current().hint);$('step-undo').disabled=!moves.length;remember();return;
      }
      const source=forward?redo:moves;
      if(!source.length)return;
      const entry=source.pop();
      (forward?moves:redo).push(entry);
      if(entry.brush)tool=P.pick(entry.brush);
      changed=!!entry.brush&&!forward;
      build(forward);focus();
    }

    const local=e=>[e.clientX-box.left,e.clientY-box.top,
      e.pointerType==='pen'&&e.pressure>.01?.32+e.pressure*1.2:1];
    function down(e){
      if(finger||e.button!==0||movie?.kind==='add')return;
      e.preventDefault();stopDemo();board.setAttribute('data-touch','');focus();
      box=board.getBoundingClientRect();
      const pos=local(e);
      if(!done()){
        // The caption works as a handle as well as a tap for a demonstration.
        const onTag=labelBox&&abs(labelBox.x-pos[0])<=labelBox.bw/2&&abs(labelBox.y-pos[1])<=labelBox.bh/2;
        if(!onTag){
          const start=distance(pos,samples[progress.at]),end=distance(pos,samples.at(-1));
          if(!progress.at&&end<start&&end<=tolerance()+12){
            samples.reverse();progress.reversed=!progress.reversed;
          }else if(start>tolerance()+12){
            say(progress.at?'Continue from the orange dot.':'Start on the orange dot. Try Show me for a demo.');
            return;
          }
        }
      }
      board.setPointerCapture(e.pointerId);
      finger={id:e.pointerId,last:pos,start:pos,angle,at:progress.at,moved:false};
      if(!done()){
        if(!progress.at)progress.trail[0]=[0,0,pos[2]];
        say('Follow the line to the ring.');
        if(!changed&&!progress.at)render();else paint();
      }
    }
    function move(e){
      if(finger?.id!==e.pointerId)return;
      const pos=local(e);
      if(done()){
        const scale=4.1/min(w,h),start=finger.start;
        if(!finger.moved&&distance(start,pos)<5)return;
        finger.moved=true;
        angle=[finger.angle[0]-(pos[0]-start[0])*scale,clamp(finger.angle[1]+(pos[1]-start[1])*scale,-PI/2,PI/2)];
        requestFrame();return;
      }
      const before=canFinish();
      for(const ev of e.getCoalescedEvents?.()||[]){
        const p=local(ev);follow(samples,progress,finger.last,p,tolerance());finger.last=p;
      }
      follow(samples,progress,finger.last,pos,tolerance());
      finger.last=pos;
      if(!before&&canFinish())say('Lift to add this part.');
      requestFrame();
    }
    function up(e){
      if(finger?.id!==e.pointerId)return;
      move(e);
      const {at,moved,start}=finger;finger=null;
      if(done()){
        if(!moved){
          if(dirty)render();
          const picked=P.hit(steps,view,start[0],start[1],e.pointerType==='touch'?17:7);
          if(picked!==-1)choosePart(picked);
        }
        remember();requestFrame();return;
      }
      if(canFinish()){advance(true);return}
      $('step-undo').disabled=!moves.length&&!progress.at;
      if(at===progress.at){demo(false);return}
      remember();say('Continue from the dot. Your line is still here.');
      requestFrame();
    }
    function cancel(){
      if(!finger)return;
      finger=null;
      if(!done()){
        say(progress.at?'Continue from the dot.':current().hint);
        $('step-undo').disabled=!moves.length&&!progress.at;
      }
      remember();
      requestFrame();
    }
    board.addEventListener('pointerdown',down);
    board.addEventListener('pointermove',move);
    board.addEventListener('pointerup',up);
    board.addEventListener('pointercancel',cancel);
    board.addEventListener('lostpointercapture',e=>{if(finger?.id===e.pointerId)cancel()});
    board.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
    board.oncontextmenu=e=>e.preventDefault();
    document.addEventListener('keydown',e=>{
      if(!id||e.defaultPrevented||document.querySelector('dialog[open]'))return;
      board.removeAttribute('data-touch');
      const k=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey;
      if(k==='escape'){
        if(finger)cancel();else if(edit)finishPaint(false);else if(movie&&movie.kind!=='focus')stopDemo();else leave(false);
      }else if(cmd&&(k==='z'||k==='y'))travel(k==='y'||e.shiftKey);
      else if(cmd&&k==='s'&&done()){finishPaint(true);$('save-design').click()}
      else if(e.target===board&&['enter',' '].includes(k)&&!done()){
        if(!e.repeat)demo(true);
      }else if(e.target===board&&done()&&['home','arrowleft','arrowright','arrowup','arrowdown'].includes(k)){
        stopDemo();
        if(k==='home')angle=models[id].to.slice();
        else{
          angle[0]+=(k==='arrowleft'?.14:k==='arrowright'?-.14:0);
          angle[1]=clamp(angle[1]+(k==='arrowup'?.14:k==='arrowdown'?-.14:0),-PI/2,PI/2);
        }
        remember();requestFrame();
      }else return;
      e.preventDefault();
    });
    function snapshot(){
      stopDemo();if(dirty)render();
      const camera={yaw:angle[0],pitch:angle[1],aim:view.center,span:min(w,h)/view.scale,aspect:w/h};
      return {strokes,view,low,camera,id};
    }
    function notify(text){
      clearTimeout(notice);say(text);
      notice=setTimeout(()=>{if(id&&done())say(finishHelp)},3500);
    }
    // A close-up can hide where a fitting belongs. Show the actual lamp,
    // with the same view as the finished design and its current path marked.
    $('part-map').onclick=()=>{
      if(done()||finger)return;
      stopDemo();
      const side=440,cam=frame(strokes,...models[id].to,side,side,40);
      cam.grounded=true;
      const out=drawScene(cam,strokes,low,false,false,null,true);
      const ctx=$('reference').getContext('2d');
      ctx.setTransform(2,0,0,2,0,0);
      ctx.drawImage(out,0,0,side,side);
      const points=current().line.map(p=>cam.project(p));
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const x=min(...xs),y=min(...ys),w=max(...xs)-x,h=max(...ys)-y;
      ctx.beginPath();
      if(max(w,h)<36)ctx.arc(x+w/2,y+h/2,23,0,tau);
      else for(const [x,y] of points)ctx.lineTo(x,y);
      ctx.lineCap='round';ctx.lineJoin='round';
      ctx.lineWidth=9;ctx.strokeStyle='#fffefa';ctx.stroke();
      ctx.lineWidth=4;ctx.strokeStyle='#d84008';ctx.stroke();
      $('reference-name').textContent=current().title;
      $('reference-note').textContent='The orange mark shows where this goes.';
      render();
      $('reference-panel').showModal();
    };
    $('return-part').onclick=()=>$('reference-panel').close();
    $('lesson').onclick=choose;
    $('open-guides').onclick=$('help-guides').onclick=e=>{e.currentTarget.closest('dialog').close();choose()};
    $('choose-design').onclick=choose;
    $('leave-design').onclick=()=>leave(false);
    $('step-undo').onclick=()=>travel(false);
    $('step-redo').onclick=()=>travel(true);
    $('watch-step').onclick=()=>demo(false);
    $('add-step').onclick=()=>demo(true);
    $('save-design').onclick=()=>{stopDemo();exportFile()};
    $('edit-design').onclick=()=>leave(true);
    $('again').onclick=()=>{
      redo=moves.slice().reverse();moves=[];changed=false;color=0;build();focus();
    };
    window.addEventListener('blur',cancel);
    window.addEventListener('pagehide',remember);
    return {
      get active(){return !!id},
      init(){
        if(isDesign(boot))start(boot);
        else if(boot==='all'){address('');choose()}
      },
      resize,snapshot,notify,
      redraw(){if(id)requestFrame()}
    };
  }
  window.setupGuides=setup;
})();
