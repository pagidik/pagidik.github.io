'use strict';
(()=>{
 const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const nav=$('.mast'),toggle=$('.nav-toggle'),head=$('.masthead'),links=all('.navigation a');
 const small=matchMedia('(max-width:790px)');
 function menu(on){
   nav.classList.toggle('open',on);
   toggle.setAttribute('aria-expanded',on);
   toggle.setAttribute('aria-label',on?'Close navigation':'Open navigation');
 }
 toggle.onclick=()=>{const open=!nav.classList.contains('open');menu(open);if(open)links[0].focus({preventScroll:true})};
 document.addEventListener('click',e=>{
   if(!toggle.contains(e.target))menu(false);
   const expand=e.target.closest('[data-reveal]');
   if(expand)document.getElementById(expand.dataset.reveal).open=true;
 });
 document.addEventListener('focusin',e=>{if(!nav.contains(e.target))menu(false)});
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&nav.classList.contains('open')){menu(false);toggle.focus()}
 });
 small.addEventListener('change',()=>menu(false));
 const anchors=links.map(a=>$(a.hash));
 const night=$('#after-hours'),about=$('#about'),writing=$('#writing');
 let queued=false,current=-1;
 function mark(){
   queued=false;
   const line=head.offsetHeight+8;
   const chapter=anchors.findIndex(el=>{const r=el.getBoundingClientRect();return r.top<=line&&r.bottom>line});
   const tone=night.getBoundingClientRect().top<=line?'night':about.getBoundingClientRect().top<=line&&writing.getBoundingClientRect().top>line?'journal':'';
   if((head.dataset.tone||'')!==tone){
     if(tone)head.dataset.tone=tone;else delete head.dataset.tone;
     $('meta[name=theme-color]').content=({night:'#09101c',journal:'#0d3b30'})[tone]||'#f8f7f3';
   }
   if(chapter!==current){
     links[current]?.removeAttribute('aria-current');
     links[chapter]?.setAttribute('aria-current','location');
     current=chapter;
   }
 }
 const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(mark)}};
 window.addEventListener('scroll',schedule,{passive:true});
 new ResizeObserver(schedule).observe(document.body);
 if(scrollY||location.hash)schedule();
 const arm=$('studio-arm'),lift=$('#lift'),hint=$('.caption .drag'),modes=all('[data-mode]');
 const noGPU=()=>arm.dataset.engine==='poster';
 function armLabel(up=false){
   lift.querySelector('span').textContent=noGPU()?'Turn model':arm.mode==='exploded'?'Reassemble':up?'Lower the mug':'Lift the mug';
   hint.lastChild.textContent=noGPU()||arm.mode==='exploded'?'Drag to rotate':'Drag the mug or rotate';
   lift.querySelector('use').setAttribute('href',noGPU()?'#orbit':arm.mode==='exploded'?'#cube':'#lift-icon');
 }
 function mode(name){
   arm.setAttribute('mode',name);
   modes.forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===name));
   armLabel(arm.my>.15);
 }
 modes.forEach(b=>b.onclick=()=>mode(b.dataset.mode));
 $('.reset').onclick=()=>{mode('solid');arm.resetView?.()};
 let pendingLift=false;
 lift.onclick=()=>{
   if(!arm.ready){pendingLift=!pendingLift;return}
   if(noGPU())arm.rotate(Math.PI/8,0);
   else if(arm.mode==='exploded'){mode('solid');arm.resetView()}
   else arm.toggleLift();
 };
 arm.addEventListener('lift',e=>armLabel(e.detail.up));
 arm.addEventListener('armready',()=>{armLabel();if(pendingLift){pendingLift=false;lift.click()}});
 armLabel();

 // A procedural illustration, independent of the experimental photos and reported trials.
 const paper=$('#cloud'),range=$('#mug-shape');
 let ctx;
 const tau=2*Math.PI,{sin,cos}=Math;
 function drawMug(){
   ctx??=paper.getContext('2d');
   const w=paper.clientWidth,h=paper.clientHeight,dpr=Math.min(2.5,Math.max(1.5,devicePixelRatio));
   if(!w||!h)return;
   paper.width=Math.round(dpr*w);paper.height=Math.round(dpr*h);
   ctx.setTransform(dpr,0,0,dpr,0,0);
   const f=Number(range.value)/100,r=.75+f*.48,height=2.14-f*.8,yaw=-.36,pitch=.35,k=Math.min(w/4.25,h/2.98);
   const project=(x,y,z)=>[w/2-.225*k+(x*cos(yaw)+z*sin(yaw))*k,h/2+(-cos(pitch)*y+(z*cos(yaw)-x*sin(yaw))*sin(pitch))*k];
   const dots=Array.from({length:6},()=>[]),color=['#a7bdef','#779be5','#386fd7','#1455d3','#093da6','#092e7b'];
   const point=(x,y,z,shade)=>dots[shade].push(project(x,y,z));
   const dotSize=Math.max(.67,Math.min(1.55,k*.0153));
   // Sample the body as a rounded surface of revolution, including the inside of the rim.
   const steps=115,rows=40;
   for(let j=0;j<=rows;j++){
     const t=j/rows,y=(t-.5)*height;
     const radius=r*(.94+.06*t-.09*(1-Math.sqrt(1-Math.max(0,1-t*9)**2)));
     for(let i=0;i<steps;i++){
       const a=tau*(i+.37*j)/steps,x=cos(a)*radius,z=sin(a)*radius;
       const front=sin(a-yaw);
       if(front<-.09&&1-t>-.49*r*front/height&&j<rows)continue;
       const level=j===rows||!j?5:front<0?1:Math.max(2,Math.min(5,Math.floor(3.22+1.33*cos(a-yaw)+.6*front)));
       point(x,y,z,level);
       if(j===rows)point(x*.94,y-.015,z*.94,4);
     }
   }
   for(let i=0;i<100;i++){
     const t=(i/99-.5)*Math.PI,span=.61+f*.13;
     for(let j=0;j<17;j++){
       const a=tau*(j+i*.36)/17,tube=.093;
       const x=r*.963+cos(t)*(span+cos(a)*tube),y=.05+sin(t)*(height*.322+cos(a)*tube),z=sin(a)*tube;
       if(x<r*.966)continue;
       point(x,y,z,sin(a)>0?4:2);
     }
   }
   const bottom=h/2+height*k*.5*cos(pitch);
   ctx.save();ctx.translate(w/2-.225*k,bottom+3);ctx.scale(1,.2);
   const shadow=ctx.createRadialGradient(0,0,0,0,0,k*r*1.48);
   shadow.addColorStop(0,'#14295f38');shadow.addColorStop(1,'#1b2c6100');
   ctx.fillStyle=shadow;ctx.fillRect(-k*2,-k*2,k*4,k*4);ctx.restore();
   dots.forEach((list,i)=>{
     ctx.fillStyle=color[i];ctx.beginPath();
     for(const [x,y] of list){ctx.moveTo(x+dotSize,y);ctx.arc(x,y,dotSize,0,tau)}
     ctx.fill();
   });
   const target=project(r*.963+.24,.04+height*.295,.085);
   for(const [radius,fill] of [[13,'#ff712545'],[8,'#fff'],[6,'#e74706']]){
     ctx.fillStyle=fill;ctx.beginPath();ctx.arc(...target,radius,0,tau);ctx.fill();
   }
   range.style.setProperty('--slide',range.value+'%');
   range.setAttribute('aria-valuetext',['Tall mug','Tall mug','Medium mug','Wide mug','Wide mug'][Math.round(f*4)]);
 }
 // Defer the point cloud until its section approaches the viewport.
 const mugObserver=new IntersectionObserver(([entry])=>{
   if(!entry.isIntersecting)return;
   mugObserver.disconnect();
   new ResizeObserver(drawMug).observe(paper);
 },{rootMargin:'500px 0px'});
 mugObserver.observe(paper);
 range.addEventListener('input',drawMug);

 // One decimal place changes the allowed diameter range by a factor of ten.
 const tolerance=$('.tolerance'),readings=all('.reading button');
 for(const btn of readings)btn.onclick=()=>{
    const missed=btn.dataset.error==='true',delta=missed?5:.5;
    tolerance.dataset.error=String(missed);
    for(const b of readings)b.setAttribute('aria-pressed',b===btn);
    $('#dimension').textContent='±'+delta;
    $('#limits').textContent=(32-delta)+' – '+(32+delta);
    for(const ring of all('.var-band'))ring.setAttribute('stroke-width',delta*4);
    $('.min-band').setAttribute('r',64-2*delta);
    $('.max-band').setAttribute('r',64+2*delta);
 };
 const stills=all('.steps button');
 const stepLabels=['The mug begins on the blue stand.','The gripper lifts the mug by its rim.','The robot turns the handle toward the rack.','The handle slips over the wooden peg.','The gripper releases the hanging mug.'];
 function showStill(i){
   const el=stills[i],offset=el.firstElementChild.style.getPropertyValue('--offset');
   $('.photo-mask').style.setProperty('--offset',offset);
   for(const button of stills)button.setAttribute('aria-pressed',button===el);
   $('#still-note').textContent=(i+1)+' / 5 · '+stepLabels[i];
   $('.photo-mask img').alt=stepLabels[i];
 }
 stills.forEach((btn,i)=>{
   btn.onclick=()=>showStill(i);
   btn.onkeydown=e=>{
      if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
      e.preventDefault();
      const next=(i+(e.key==='ArrowLeft'?-1:1)+stills.length)%stills.length;
      stills[next].focus({preventScroll:true});showStill(next);
   };
 });
 showStill(1);
 // Local atlas. No search query leaves the browser.
 const field=$('#query'),subject=$('#domain'),list=$('.entries');
 let filter,atlasLoading=false;
 async function openAtlas(){
   if(filter){filter();return}
   if(atlasLoading)return;
   atlasLoading=true;
   $('#matched').textContent='Loading studies…';
   try{
     await window.portfolioScript('portfolio/site/atlas.js');
   }catch{
     $('#matched').textContent='Couldn’t load studies. Reopen to retry.';
     return;
   }finally{atlasLoading=false}
   const norm=v=>v.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[-‐‑–_]/g,' ');
   const labels={inspection:'Inspection',document:'Drawings',cross:'Synthesis'};
   const keywords=s=>/gd\s*&\s*t/i.test(s)?' tolerance tolerances dimensioning tolerancing geometric gd&t':'';
   const cards=window.visionAtlas.map(study=>{
     const item=document.createElement('details');item.name='methods';
     item.innerHTML='<summary><span><strong></strong><small></small></span><span class="meta"></span><svg aria-hidden="true"><use href="#plus"/></svg></summary><div class="entry-body"><h3></h3><p></p><p><b>Finding · </b></p><p><b>Limitation · </b></p><a class="plain" target="_blank" rel="noopener noreferrer"><span></span><svg aria-hidden="true"><use href="#ne"/></svg></a></div>';
     const get=s=>item.querySelector(s);
     get('strong').textContent=study.name;
     get('small').textContent=study.task;
     get('.meta').textContent=labels[study.domain]+' · '+study.year;
     get('h3').textContent=study.title;
     [study.summary,study.result,study.limitation].forEach((s,i)=>item.querySelectorAll('p')[i].append(s));
     get('a span').textContent=study.kind==='study'?'Source · '+study.venue:'Read the survey';
     get('a').href=study.url;
     item.addEventListener('toggle',()=>{
       if(!item.open)return;
       const offset=item.getBoundingClientRect().top-$('#atlas .sheet-bar').getBoundingClientRect().bottom;
       if(offset<0||item.getBoundingClientRect().bottom>$('#atlas').getBoundingClientRect().bottom)$('#atlas').scrollTop+=offset;
     });
     list.append(item);
     return {item,domain:study.domain,text:norm([keywords([study.task,study.title,study.summary].join(" ")),study.name,study.title,study.year,study.family,study.task,study.summary,study.result,study.limitation,study.venue,labels[study.domain]].join(' '))};
   });
   const empty=document.createElement('p');empty.textContent='No matches. Try “drawing”, “inspection” or a model name.';empty.className='empty';list.append(empty);
   filter=function(){
     const terms=norm(field.value).split(/\s+/).filter(Boolean);
     let count=0;
     for(const {item,domain,text} of cards){
       item.hidden=(subject.value&&subject.value!==domain)||!terms.every(t=>text.includes(t));
       if(!item.hidden)count++;else item.open=false;
     }
     $('#matched').textContent=count+' of '+cards.length+' entries';
     empty.hidden=count!==0;
     $('.clear-query').hidden=!field.value&&!subject.value;
   }
   field.oninput=subject.onchange=filter;
   $('.clear-query').onclick=()=>{field.value=subject.value='';filter();field.focus({preventScroll:true})};
   filter();
 }
 // The portfolio remains mounted under each project. Escape and Back return
 // to the same scroll position. The iframe is destroyed on close to stop audio and animation.
 const player=$('#player'),panels=all('.sheet');
 const names={fit:'CAD verifier',bikeco:'BikeCo',guard:'Scientist-Guard',road:'LiDAR lab',sidequest:'Sidequest',clover:'Clover Pocket',loftbrush:'Loftbrush',draftline:'Draftline'};
 const starts=Object.fromEntries(all('[data-demo]').map(a=>[a.dataset.demo,a]));
 let open=null,invoker=null,frame=null,returnTo='',backY=null;
 // Save the small amount of UI state needed to return to the same section
 // when the browser has to recreate this document after reading a story.
 function remember(){
    const ui={y:scrollY,notes:all('.notes details[open]').map(el=>el.id),mug:range.value,
       plate:all('[data-change]').map(b=>b.getAttribute('aria-pressed')==='true'),
       plan:$('#mount button[data-view=plan]').getAttribute('aria-pressed')==='true',arm:arm.getAttribute('mode')};
    history.replaceState({...history.state,ui},'');
 }
 function restore(y){
    requestAnimationFrame(()=>{window.scrollTo({top:y,behavior:'instant'});schedule()});
 }
 function restoreReading(){
   const ui=history.state?.ui;
   if(!ui)return;
   document.body.classList.add('restoring');
   for(const el of all('.notes details'))el.open=ui.notes.includes(el.id);
   mode(ui.arm);range.value=ui.mug;if(ctx)drawMug();
   all('[data-change]').forEach((b,i)=>{if((b.getAttribute('aria-pressed')==='true')!==ui.plate[i])b.click()});
   if(ui.plan)$('[data-view=plan]').click();
   // Fragment navigation can scroll again after pageshow on WebKit. Wait
   // for the journal stylesheet, its fonts and the resulting layout before
   // restoring the saved position. A reader's own input always takes priority.
   const cancel=new AbortController(),href=location.href;
   for(const type of ['wheel','pointerdown','touchstart','keydown','pagehide']){
     window.addEventListener(type,()=>cancel.abort(),{once:true,passive:true,signal:cancel.signal});
   }
   const styles=window.prepareReadingFonts();
   const paint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   window.addEventListener('pageshow',async()=>{
     await styles;
     await paint();
     await document.fonts.ready;
     await paint();await paint();
     if(!cancel.signal.aborted&&location.href===href){
       window.scrollTo({top:ui.y,behavior:'instant'});
       schedule();
     }
     cancel.abort();
   },{once:true,signal:cancel.signal});
 }
 document.addEventListener('click',e=>{
   if(e.target.closest('a[href^="writing/"]')&&!e.ctrlKey&&!e.metaKey)remember();
 },true);
 function hide(){
   if(!open)return;
   const was=open;open=null;
   if(was.open)was.close();
   frame?.remove();frame=null;
   invoker?.focus({preventScroll:true});invoker=null;
   schedule();
 }
 function display(id,source){
   const panel=panels.find(d=>d.id===id),demo=Object.hasOwn(starts,id);
   if(!panel&&!demo){hide();return}
   hide();
   invoker=source||document.querySelector('[data-open="'+id+'"]')||starts[id];
   open=demo?player:panel;
   if(demo){
     frame=document.createElement('iframe');
     player.dataset.project=id;
     player.querySelector('.loading').textContent='Opening '+names[id]+'…';
     player.setAttribute('aria-label',names[id]);frame.title=names[id];
     frame.src=starts[id].href;frame.allow='fullscreen';
     if(id==='loftbrush'&&source?.closest('.hero')){
       const angle=$('#koi').dataset.angle;
       if(angle)frame.src+='#angle='+angle;
     }
     player.append(frame);
   }
   open.showModal();open.scrollTop=0;
   if(id==='atlas')openAtlas();
   if(id==='arm-study'&&!arm.ready){
     hint.lastChild.textContent='Opening model…';
     window.ensurePortfolioEngine().catch(()=>{
       hint.lastChild.textContent='Couldn’t load model. Reopen to retry.';
     });
   }
   if(frame)frame.focus({preventScroll:true});
   else open.querySelector('[data-close]').focus({preventScroll:true});
 }
 function go(id,source){
   if(open)return;
   const url='#view-'+id;
   returnTo=location.href;backY=scrollY;
   history.pushState({view:id,backY},'',url);
   display(id,source);
 }
 function close(){
   if(!open)return;
   hide();
   if(history.state?.view&&returnTo)history.back();
   else history.replaceState(null,'',location.href.split('#')[0]);
 }
 function navigate(){
   let hash=location.hash.slice(1);
   if(hash==='view-formwork'){
     hash='view-loftbrush';
     history.replaceState(history.state,'','#'+hash);
   }
   if(hash==='speaking'){display('speaking');return}
   if(hash.startsWith('view-')){
     if(history.state?.backY!=null)backY=history.state.backY;
     display(hash.slice(5));
   }else {
     hide();
     if(backY!==null){restore(backY);backY=null;return}
     const el=document.getElementById(hash);
     if(el?.tagName==='DETAILS')el.open=true;
   }
 }
 window.addEventListener('popstate',navigate);
 window.addEventListener('pageshow',()=>{filter?.();schedule()});
 all('[data-open],[data-demo]').forEach(a=>a.addEventListener('click',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.button!==0)return;
    e.preventDefault();go(a.dataset.open||a.dataset.demo,a);
 }));
 for(const panel of [...panels,player]){
   panel.oncancel=e=>{e.preventDefault();close()};
   panel.querySelector('[data-close]')?.addEventListener('click',close);
   panel.addEventListener('click',e=>{
     if(e.target!==panel)return;
     const rect=panel.getBoundingClientRect();
     if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)close();
   });
 }
 window.addEventListener('message',e=>{
   if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin)return;
   if(e.data==='portfolio-close')close();
   if(e.data==='portfolio-contact'||e.data==='portfolio-work'){
     backY=null;const dest=e.data==='portfolio-work'?'#work':'#contact';hide();history.replaceState(null,'',dest);$(dest).scrollIntoView();
   }
   if(e.data==='portfolio-articles'){
     history.replaceState(null,'',returnTo||location.href.split('#')[0]);
     hide();remember();location.href='writing/index.html';
   }
 });
 // An index launch replaces the selection sheet in history. Back returns to the opening section.
 $('#directory').addEventListener('click',e=>{
   const tile=e.target.closest('[data-launch]');
   if(!tile||e.button||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
   e.preventDefault();
   const id=tile.dataset.launch;
   if(id==='mount'){
     hide();backY=null;
     history.replaceState(null,'','#mount');
     const dest=$('#mount');dest.tabIndex=-1;dest.focus({preventScroll:true});dest.scrollIntoView({block:'start'});
   }else{
     history.replaceState({...history.state,view:id},'','#view-'+id);
     display(id,$('[data-open="directory"]'));
   }
 });
 restoreReading();navigate();
 const copy=$('#copy-mail'),status=$('#copy-note');
 let timer=0;
 copy.onclick=async()=>{
   const link=$('.mail').getAttribute('href');
   const address=link.startsWith('mailto:')?link.slice(7):'kishore.pagidi'+'@'+'outlook.com';
   let ok=false;
   try{await navigator.clipboard.writeText(address);ok=true}
   catch{
     const range=document.createRange(),selection=getSelection();
     range.selectNodeContents($('.mail').firstChild);selection.removeAllRanges();selection.addRange(range);
     try{ok=document.execCommand('copy')}catch{}
     if(ok)selection.removeAllRanges();
   }
   status.textContent=ok?'Email copied':'Email selected. Use Copy.';
   clearTimeout(timer);timer=setTimeout(()=>{status.textContent=''},3000);
 };
})();
