'use strict';
(()=>{
 const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const missions=[
   {name:'Window garden',result:'Plant the flowers',ideas:[
     ['Find a little green.','Spend five minutes outside and notice three different shades of green.','Look out the window and find one leaf.'],
     ['Give a plant some care.','Check the soil in your pots and wipe the dust from a few leaves.','Check one leaf on the nearest plant.']
   ]},
   {name:'The terrace',result:'Set out the tables',ideas:[
     ['Clear a little space.','Spend five minutes putting things back where they belong on your desk.','Put one pen away.'],
     ['Make a place to sit.','Clear the table and set it for your next meal.','Put one cup in the sink.']
   ]},
   {name:'Opening night',result:'String the lights',ideas:[
     ['Think of a friend.','Write a short note thanking a friend for something they did.','Think of one thing you appreciate about a friend.'],
     ['Save a good moment.','Write three things you enjoyed today in a notebook.','Name one good thing about today.']
   ]}
 ];
 const world=$('#world'),still=$('#fallback'),panel=$('#island');
 let viewer,night=false,before=false,chosen=0,tiny=false,log=[],request=0;
 function resize(){
    if(!viewer)return;
    const scale=Math.min(devicePixelRatio||1,2,1560/panel.clientWidth);
    viewer.size(Math.round(panel.clientWidth*scale),Math.round(panel.clientHeight*scale));
 }
 function scene(){
    const level=before?0:log.length;
    all('[data-sky]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.sky==='night')===night)));
    const summary=['Crates sit on the empty patio.','Flowers line the path.','Two tables replace the crates.','The terrace has lanterns and strings of lights.'][level];
    if(viewer){
      viewer.show(level,night);world.setAttribute('aria-label',summary+' Drag or use arrow keys to turn the scene.');
      $('#stage-label').textContent=matchMedia('(max-width:600px)').matches?'Drag to rotate the café.':'Drag or use the arrow keys to turn the scene.';
    }else{
      still.src='portfolio/exhibits/village-'+(!night&&level===3?'cover':(night?'night':'day')+level)+'.webp';
      still.alt=summary;$('#stage-label').textContent=summary;
    }
 }
 function fallback(){viewer=null;world.hidden=true;still.hidden=false;$('#center').hidden=true;scene()}
 try{if(window.makeCafe)viewer=makeCafe(world)}catch{viewer=null}
 if(viewer){
    world.hidden=false;still.hidden=true;resize();new ResizeObserver(resize).observe(panel);
    world.addEventListener('webglcontextlost',fallback);
    let drag;
    world.onpointerdown=e=>{if(!e.isPrimary)return;world.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]};
    world.onlostpointercapture=()=>drag=null;
    world.onpointermove=e=>{
      if(!drag||!e.isPrimary)return;
      const [x,y]=drag;
      if(request)cancelAnimationFrame(request);
      const dx=e.clientX-x,dy=e.clientY-y;
      request=requestAnimationFrame(()=>{request=0;if(drag)drag=[e.clientX,e.clientY];viewer?.rotate(dx,dy)});
    };
    world.onkeydown=e=>{
       const movement={ArrowLeft:[-19,0],ArrowRight:[19,0],ArrowUp:[0,15],ArrowDown:[0,-15]}[e.key];
       if(!movement)return;
       e.preventDefault();viewer?.rotate(...movement);
    };
    $('#center').onclick=()=>viewer?.reset();
 }else fallback();
 function render(){
    const n=log.length,done=n===3;
    const mission=missions[n];
    all('.build-order li').forEach((el,i)=>{
       el.classList.toggle('done',i<n);
       if(n===i)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');
    });
    $('#number').textContent=n+' / 3';
    $('.tools').hidden=done;$('#actions').hidden=done;$('#history').hidden=!done;
    $('#undo').hidden=!n;
    $('#reward').textContent=done?'Opening night':mission.name+'  /  '+(tiny?'Small step':'5 min');
    $('#mission').textContent=done?'The café is open.':mission.ideas[chosen][0];
    $('#challenge').textContent=done?'Flowers, tables and a string of lights. Look back at the empty terrace or turn the scene to see what changed.':mission.ideas[chosen][tiny?2:1];
    $('#smaller').textContent=tiny?'Full quest':'Make it smaller';
    if(!done)$('#earn').textContent=mission.result+' →';
    if(done){
       $('#history ol').replaceChildren(...log.map(e=>{const l=document.createElement('li');l.textContent=e.text;return l}));
       $('#compare').setAttribute('aria-pressed',String(before));
       $('#compare').textContent=before?'See it now':'See it before';
    }
    scene();
 }
 function returnScene(){
    if(panel.getBoundingClientRect().top<0)panel.scrollIntoView({block:'start'});
 }
 function fresh(){
    log=[];night=before=tiny=false;chosen=0;viewer?.reset();render();returnScene();
 }
 all('[data-sky]').forEach(b=>b.onclick=()=>{night=b.dataset.sky==='night';scene()});
 $('#smaller').onclick=()=>{tiny=!tiny;render()};
 $('#swap').onclick=()=>{chosen=1-chosen;render()};
 $('#earn').onclick=()=>{
    if(log.length===3)return;
    log.push({chosen,tiny,night,text:missions[log.length].ideas[chosen][tiny?2:1]});
    chosen=0;tiny=false;
    if(log.length===3){night=true;viewer?.reset()}
    render();if(log.length===3)$('#compare').focus({preventScroll:true});returnScene();
 };
 $('#undo').onclick=()=>{
    if(!log.length)return;
    const entry=log.pop();chosen=entry.chosen;night=entry.night;tiny=entry.tiny;
    render();if(!log.length)$('#earn').focus({preventScroll:true});returnScene();
 };
 $('#compare').onclick=()=>{before=!before;render();returnScene()};
 $('#clear').onclick=$('#again').onclick=fresh;
 render();
})();
