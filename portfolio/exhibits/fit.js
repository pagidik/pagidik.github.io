'use strict';
(()=>{
 const $=sel=>document.querySelector(sel),all=sel=>[...document.querySelectorAll(sel)];
 const data=window.plateExamples;
 const canvas=$('#spin'),still=$('#still');
 let view='solid',part='A',revealed=false,height=30,viewer;
 function resize(){
     if(!viewer||view!=='solid')return;
     const ratio=Math.min(2,window.devicePixelRatio||1);
     viewer.size(Math.round(canvas.clientWidth*ratio),Math.round(canvas.clientHeight*ratio));
 }
 function fallback(){viewer=null;canvas.hidden=true;still.hidden=false;$('#reset').hidden=true;$('#guide').textContent='Preview of the STEP model.'}
 if(window.inspectPlate){
   try{viewer=inspectPlate(canvas)}catch{viewer=null}
 }
 if(viewer){
   canvas.hidden=false;still.hidden=true;resize();
   canvas.addEventListener('webglcontextlost',fallback);
   new ResizeObserver(resize).observe($('#model'));
   let held=null;
   canvas.onpointerdown=e=>{held={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)};
   canvas.onlostpointercapture=()=>held=null;
   canvas.onpointermove=e=>{
     if(!held||held.id!==e.pointerId)return;
     viewer?.rotate(e.clientX-held.x,e.clientY-held.y);
     held.x=e.clientX;held.y=e.clientY;
   };
   canvas.onkeydown=e=>{
     const v={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,12],ArrowDown:[0,-12]}[e.key];
     if(v){e.preventDefault();viewer?.rotate(...v)}
   };
   $('#reset').onclick=()=>viewer?.reset();
 }else fallback();
 function section(depth){
    // Fifteen drawing units per millimetre. The shoulder sits depth mm below the surface.
    const y=118+15*depth,h=height*1.5;
    $('#wall').setAttribute('d','M44 118H187.5V'+y+' H232.5V298H44Z M556 118H412.5V'+y+' H367.5V298H556Z');
    $('#screw').setAttribute('transform','translate(300 '+y+')');
    $('#bolt').setAttribute('d','M-105 0V'+(6-h)+'l6 -6H-31v17h62v-17H99l6 6V0Z');
    $('#measure').textContent=depth.toFixed(1)+' mm';
    $('#indicator').setAttribute('d','M412.5 '+y+' H582M570 118V'+y+' M563 125L570 118 577 125 M563 '+(y-7)+'L570 '+y+' 577 '+(y-7));
    $('#cross').setAttribute('aria-label','Section A through part '+part+'. The recess is '+depth+' mm deep. Screw head height '+height/10+' mm.');
 }
 const delta=k=>height-Math.round(data[k].depth*10);
 const fits=k=>Math.abs(delta(k))<=1;
 const gap=k=>(Math.abs(delta(k))/10).toFixed(1)+' mm';
 function verdict(k){return delta(k)===0?'Flush':gap(k)+(delta(k)>0?' high':' low')}
 function draw(){
    const depth=data[part].depth;
    all('[data-part]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.part===part)));
    all('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
    $('#rev').textContent='KP–01 / PART '+part;
    $('#cut-id').hidden=view==='solid';$('#cut-id').textContent=view==='plan'?'120 × 86 mm':'SECTION A–A';
    $('#reset').hidden=view!=='solid'||!viewer;
    $('#model').hidden=view!=='solid';$('#plan').hidden=view!=='plan';$('#cut').hidden=view!=='cut';
    if(view==='solid'){
      still.src='portfolio/exhibits/fit-'+part+'.webp';
      if(viewer){resize();viewer.show(part)}
    }
    $('#guide').textContent={solid:viewer?'Drag to rotate the STEP model.':'Preview of the STEP model.',plan:'The highlighted hole has the same top outline on all three parts.',cut:'Section A–A through one mounting hole.'}[view];
    $('#stepfile').href='portfolio/exhibits/KP-01-'+part+'.step';$('#stepfile').textContent='Part '+part+' · STEP ↓';
    section(depth);
    $('#size').textContent=(height/10).toFixed(1)+' mm';
    $('#height').setAttribute('aria-valuetext',$('#size').textContent);
    $('#depth').textContent=revealed?depth.toFixed(1)+' mm':'Hidden';
    $('#reveal').textContent=view==='cut'?'Compare the top views →':'Cut through the hole →';
    const headline=$('#headline');
    headline.dataset.status=!revealed?'':fits(part)?'pass':'fail';
    headline.textContent=!revealed?'Can you tell?':verdict(part)+(fits(part)?' · Pass':' · Fail');
    $('#conclusion').textContent=!revealed?'The screw must sit within 0.1 mm of the surface. Inspect a section through the hole to see where the head rests.':fits(part)?'Part '+part+' is within the ±0.1 mm limit. Change the screw height to see when another plate fits.':delta(part)>0?'The head sticks out above the plate. A flat cover would hit the screw first.':'The screw sits too far below the top surface for the ±0.1 mm flush requirement.';
    $('#matrix').innerHTML=Object.keys(data).map(k=>'<tr><th scope="row"><a href="portfolio/exhibits/KP-01-'+k+'.step" download aria-label="Download part '+k+' as STEP">'+k+' ↓</a></th><td>Match</td><td>'+(revealed?data[k].depth.toFixed(1)+' mm':'—')+'</td><td data-status="'+(revealed&&fits(k)?'pass':'')+'">'+(revealed?verdict(k):'—')+'</td></tr>').join('');
    const match=Object.keys(data).find(fits);
    $('#match-count').textContent=!revealed?'Cut a section to reveal the measurements for all three samples.':(match?'Only part '+match+' passes':'None of these parts pass')+' with a '+(height/10).toFixed(1)+' mm screw head and a ±0.1 mm limit.';
 }
 function change(name){view=name;if(view==='cut')revealed=true;draw()}
 all('[data-view]').forEach(b=>b.onclick=()=>change(b.dataset.view));
 all('[data-part]').forEach(b=>b.onclick=()=>{part=b.dataset.part;draw()});
 $('#reveal').onclick=()=>{
   change(view==='cut'?'plan':'cut');
   if($('.board').getBoundingClientRect().top<0)$('.board').scrollIntoView({block:'start'});
 };
 $('#height').oninput=e=>{height=+e.target.value;change('cut')};
 $('#restart').onclick=()=>{height=30;$('#height').value=height;revealed=false;part='A';viewer?.reset();change('solid');window.scrollTo(0,0)};
 draw();
})();
