'use strict';
(()=>{
 const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
 const clips=[$('#scan'),$('#road')],master=clips[0],street=clips[1],seek=$('#seek'),play=$('#play');
 let running=false,position=0,playingId=0,raf=0;
 function paint(fraction){
    position=Math.max(0,Math.min(1,fraction));
    seek.value=Math.round(position*1000);
    $('#progress').textContent=Math.round(position*100)+'%';
    seek.setAttribute('aria-valuetext',$('#progress').textContent);
 }
 function go(fraction){
    paint(fraction);
    clips.forEach(v=>{if(v.duration)v.currentTime=Math.min(v.duration-.03,v.duration*position)});
 }
 function tick(){
    if(!running)return;
    if(master.duration)paint(master.currentTime/master.duration);
    if(street.duration&&Math.abs(street.currentTime-position*street.duration)>.24&&!street.seeking)street.currentTime=position*street.duration;
    raf=requestAnimationFrame(tick);
 }
 function reset(){
    ++playingId;running=false;cancelAnimationFrame(raf);clips.forEach(v=>v.pause());
    play.innerHTML='<span aria-hidden="true">▶</span> '+(position>.996?'Replay':'Play drive');
 }
 function rates(){
    const rate=+$('#speed').value;
    master.playbackRate=rate;
    street.playbackRate=rate*(street.duration/master.duration||12.9/11.2);
 }
 async function start(){
    if(position>.996)go(0);
    const id=++playingId;running=true;rates();
    play.innerHTML='<span aria-hidden="true">Ⅱ</span> Pause';
    try{await Promise.all(clips.map(v=>v.play()));if(running&&id===playingId)tick()}
    catch(e){if(id===playingId){reset();$('#clipnote').textContent='Playback paused. Press play to retry or open the original clips in the mapping write-up.'}}
 }
 play.onclick=()=>running?reset():start();
 clips.forEach(v=>v.addEventListener('loadedmetadata',()=>{if(!running&&position)v.currentTime=v.duration*position}));
 master.addEventListener('ended',()=>{paint(1);reset()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
 $('#speed').onchange=rates;
 seek.oninput=()=>go(+seek.value/1000);
 const select=(kind,val)=>$$('[data-'+kind+']').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset[kind]===val)));
 function tab(name,jump){
    reset();select('view',name);
    $('#map').hidden=name!=='map';$('#mask').hidden=name!=='mask';
    if(jump){$('[data-view='+name+']').focus({preventScroll:true});window.scrollTo(0,0)}
 }
 $$('[data-view],[data-jump]').forEach(b=>b.onclick=()=>tab(b.dataset.view||b.dataset.jump,!!b.dataset.jump));
 // Plot boundaries measured in pixels in the two published three-panel figures.
 const layouts=[['1.jpeg',1600,479,6,466,[[7,467],[567,467],[1127,467]]],['results.jpg',805,241,3,235,[[3,236],[285,235],[567,235]]]];
 const swipe=$('#swipe'),wipe=$('#wipe');
 function photo(which){
   select('photo',String(which));
   const [file,w,h,top,high,regions]=layouts[which];
   ['#input','#truth','#prediction'].forEach((sel,i)=>{
     const [x,width]=regions[i],el=$(sel);
     el.querySelector('img').src='images/3dobject/'+file;
     for(const [name,t] of Object.entries({offset:-x/width,top:-top/high,width:w/width,height:h/high}))el.style.setProperty('--'+name,100*t+'%');
   });
   $('#original').href='images/3dobject/'+file;
   $('#clue').textContent=which?'Look along the row above the center. Several closely spaced vehicles merge into one patch in the prediction.':'Look just above and right of center. A short white mark beside the diagonal row is present in the labels and missing from the prediction.';
 }
 function mode(key){
   select('layer',key);swipe.dataset.mode=key;
   wipe.hidden=key!=='wipe';$('#input').hidden=key!=='input';
   $('#left').textContent={input:'LiDAR input',wipe:'Labels',diff:'Disagreement'}[key];
   $('#right').hidden=key!=='wipe';
   $('#mask-note').textContent={input:'Laser returns seen from above. Brightness is increased to reveal faint outlines.',wipe:'Drag across the scene to compare the hand labels with the model’s predictions.',diff:'Light pixels show where the two published images differ. Small edges include image compression and alignment effects.'}[key];
 }
 wipe.oninput=()=>{
   swipe.style.setProperty('--split',wipe.value+'%');
   wipe.setAttribute('aria-valuetext',wipe.value+'% labels, '+(100-wipe.value)+'% prediction');
 };
 $$('[data-layer]').forEach(b=>b.onclick=()=>mode(b.dataset.layer));
 $$('[data-photo]').forEach(b=>b.onclick=()=>photo(+b.dataset.photo));
 $$('[data-picture]').forEach(b=>b.onclick=()=>{
    select('picture',b.dataset.picture);
    $('#boxes').src='images/3dobject/'+b.dataset.picture+'.png';
 });
 photo(0);mode('wipe');wipe.oninput();
})();
