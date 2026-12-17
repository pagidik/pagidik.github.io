'use strict';
(()=>{
 const $=s=>document.querySelector(s);
 const album=[
   ['hands','The visit','A cutting for a friend.','Follow the cutting from a jar of water to a plant in a new home.','Two people handing over a young pothos in a clay pot'],
   ['baby','01 / Roots','Roots in a jar.','A cutting from the parent pothos starts in a little glass of water.','A pothos cutting in a glass jar beside the parent plant'],
   ['seed','02 / Planting','A pot of its own.','The cutting gets its own journal and a link back to the parent plant.','A small pothos in a terracotta pot on a table'],
   ['leaf','03 / Leaves','A new leaf.','A second snapshot makes it easier to see what changed.','New growth on a young pothos on a sunny table'],
   ['mid','04 / Growth','Settling in.','The journal keeps each milestone together.','A leafy pothos on the same sunny table'],
   ['full','05 / Parent','Ready to share.','A grown pothos can become the start of another journal.','Full-grown pothos with trailing foliage']
 ];
 let picture=0;
 function photo(i){
   picture=(i+album.length)%album.length;
   const [file,stamp,title,caption,alt]=album[picture];
   $('#photo').src='portfolio/exhibits/'+file+'3.jpg';$('#photo').alt=alt;
   $('#stamp').textContent=stamp;$('#memory').textContent=title;$('#caption').textContent=caption;
 }
 $('#back-photo').onclick=()=>photo(picture-1);$('#next-photo').onclick=()=>photo(picture+1);
 const pots=[
   {name:'Mother pothos',img:'full',interval:7,plan:'Check the soil before watering.',sitter:'Check soil first.'},
   {name:'Little cutting',img:'seed',interval:5,plan:'Already watered this morning.',sitter:'Check the small pot.',owner:true},
   {name:'Window vine',img:'mid',interval:6,plan:'Check the pot by the window.',sitter:'Check soil first.'}
 ];
 const actions={pending:'Choose…',watered:'Watered',wet:'Wet',damp:'Damp',dry:'Dry',later:'Check later'};
 const next=(i,action)=>({wet:3,damp:2,dry:0,later:1,watered:pots[i].interval})[action];
 const when=n=>!n?'today':n===1?'tomorrow':'in '+n+' days';
 const list=$('#pots'),go=$('#go'),back=$('#back-step');
 let selected,logs,checked,step;
 const visits=()=>pots.map((p,i)=>i).filter(i=>selected.has(i));
 const duplicate=i=>pots[i].owner&&logs[i]==='watered';
 const kept=()=>visits().filter(i=>checked.has(i)&&!duplicate(i));
 const quantity=(n,word)=>n+' '+word+(n===1?'':'s');
 function count(){
    go.disabled=false;
    if(step===0){
       go.textContent=selected.size?'Hand over '+quantity(selected.size,'pot')+' →':'Choose a pot';
       go.disabled=!selected.size;
       $('#note').textContent='The sitter sees pot numbers and short instructions. Your photo journal stays with you.';
    }else if(step===1){
       const pending=visits().filter(i=>logs[i]==='pending').length;
       go.textContent='Review as owner →';go.disabled=!!pending;
       $('#note').textContent=pending?quantity(pending,'pot')+' left. '+(selected.has(1)?'Try “Watered” for pot 02 to see how the owner catches a duplicate.':'Record an observation for each pot.'):'Visit complete. The owner can still choose what to keep.';
    }else if(step===2){
       const n=kept().length;
       go.textContent=n?'Save '+quantity(n,'update')+' →':'Keep original log →';
       $('#note').textContent=visits().some(duplicate)?'Pot 02 already has a watering today. I’ve left that entry out so it can’t be counted twice.':'Uncheck any entry you don’t want in the sample log.';
    }else{
       go.textContent='Try another visit ↻';
       $('#note').textContent='The example garden has '+quantity(kept().length,'new entry').replace('entrys','entries')+'. Only the changes you accepted affect the next check.';
    }
 }
 function render(to,focus=true){
    step=to;
    $('.album').hidden=step===1;$('#visit-card').hidden=step!==1;
    [...document.querySelectorAll('.stages span')].forEach((v,i)=>v.classList.toggle('active',i<=to));
    $('#prompt').textContent=['Which pots need a visit?','How did the visit go?','Keep these changes?','Your next checks.'][to];
    $('#instruction').textContent=['Pick the plants a friend should check today. Use the numbered tags to match the pots.','You’re the sitter now. Log what you found or did for each numbered pot.','You’re back home. Compare the visit with your journal before saving.','The handoff is complete. Each accepted observation sets a new reminder.'][to];
    list.replaceChildren();
    const order=step===0?[0,1,2]:visits();
    for(const i of order){
      const p=pots[i],num='0'+(i+1),dup=duplicate(i);
      const entry=document.createElement((step===2&&dup)||step===3?'div':'label');
      entry.className='pot';
      let title=p.name,desc=p.plan;
      if(step===1){title='Pot '+num;desc=p.sitter}
      if(step===2)desc=dup?'Already watered today · log unchanged':actions[logs[i]]+' · Check '+when(next(i,logs[i]));
      if(step===3)desc=kept().includes(i)?actions[logs[i]]+' · Check '+when(next(i,logs[i])):p.owner?'Morning watering kept · Check '+when(p.interval):'No update · Check today';
      entry.innerHTML=(step===1?'<span class="number-token" aria-hidden="true">'+num+'</span>':'<img src="portfolio/exhibits/'+p.img+'3.jpg" alt="" width="64" height="64">')+'<span><strong>'+(step===1?'':'<b>'+num+'</b>')+title+'</strong><span class="small">'+desc+'</span></span>';
      if(step===0||step===2&&!dup){
         const toggle=document.createElement('input');toggle.type='checkbox';
         const values=step===0?selected:checked;
         toggle.checked=values.has(i);toggle.onchange=()=>{if(toggle.checked)values.add(i);else values.delete(i);count()};
         entry.append(toggle);
      }else if(step===1){
         const select=document.createElement('select');
         for(const [key,text] of Object.entries(actions))select.append(new Option(text,key));
         select.value=logs[i];select.onchange=()=>{logs[i]=select.value;count()};
         entry.append(select);
      }else{
         entry.classList.add('locked');
         const flag=document.createElement('span');flag.className='flag';
         flag.textContent=dup?'Skipped':kept().includes(i)?'Saved':'Kept';entry.append(flag);
      }
      list.append(entry);
    }
    back.hidden=step===0;back.textContent=step===3?'Undo visit':'Back';count();
    if(focus){
       $('#prompt').focus({preventScroll:true});
       const rect=$('.notebook').getBoundingClientRect();
       if(rect.top<0||rect.bottom>innerHeight)$('.notebook').scrollIntoView({block:'start'});
    }
 }
 function fresh(focus=true){selected=new Set([0,1]);logs=pots.map(()=>'pending');checked=new Set();render(0,focus)}
 go.onclick=()=>{
   if(step===3){fresh();return}
   if(step===1)checked=new Set(visits().filter(i=>!duplicate(i)));
   render(step+1);
 };
 back.onclick=()=>{if(step>0)render(step-1)};
 $('#clear').onclick=()=>{photo(0);fresh()};
 fresh(false);
})();
