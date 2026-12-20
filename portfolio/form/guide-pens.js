/* A lesson suggests a setup. The artist's pen stays where they leave it.
   Recorded traces are relative to the guide, so a turn, resize or shape
   adjustment can rebuild the same hand-drawn edge in world space. */
'use strict';
(() => {
  const C=window.Curves;
  const {clamp,mix}=C;
  const {sin,abs,min,max,PI}=Math;
  const names={ink:'Ink',wire:'Wire',ribbon:'Ribbon'};
  const colors={carbon:'Black',graphite:'Slate',pearl:'Pearl',bone:'Ivory',lacquer:'Red',poppy:'Coral',
    flame:'Flame',gold:'Gold',jade:'Jade',sea:'Teal',tide:'Blue',orchid:'Orchid'};
  // The fourth value identifies a stroke that follows the guide. For a
  // solid, such as a switch, draw a new edge on its surface. For a ring,
  // replace the visible half and join it to the back at both ends.
  const plans={
    lamp:[
      ['wire','carbon',12,1,'ring'],['ribbon','lacquer',20,3,'ring'],['wire','gold',6,0,'ring'],
      ['wire','carbon',10],['ink','gold',14],['wire','gold',18,2],['wire','graphite',14,0],
      ['ink','graphite',22],['wire','gold',8],['wire','gold',16,0],['ribbon','lacquer',24],
      ['wire','lacquer',10,0],['wire','lacquer',10,0,'copy'],['wire','gold',6,0,'ring'],
      ['ribbon','bone',16],['ink','pearl',22]
    ],
    flower:[['ink','orchid',16,0]],
    butterfly:[['ink','graphite',16,0],['ink','tide',12,64],['ink','tide',12,53]],
    chair:[['wire','sea',10,9],['wire','graphite',12,0],['wire','graphite',10,0]],
    vase:[['wire','sea',8],['wire','gold',4,0],['ink','gold',6]],
    koi:[['wire','bone',20,0],['ribbon','gold',10,0],['ribbon','flame',10,13],['ink','sea',5,5]]
  };
  const pick=({style,ink,width})=>({style,ink,width});
  const valid=p=>!!p&&typeof p.style==='string'&&Object.hasOwn(names,p.style)&&
    typeof p.ink==='string'&&Object.hasOwn(colors,p.ink)&&Number.isInteger(p.width)&&p.width>=3&&p.width<=64;
  const validTrail=(a,n=112)=>Array.isArray(a)&&a.length===n+1&&a.every(q=>
    Array.isArray(q)&&q.length===3&&q.every(Number.isFinite)&&abs(q[0])<=1&&abs(q[1])<=1&&q[2]>=.3&&q[2]<=1.55);
  function suggest(id,i,moves){
    const [style,ink,width,,mode]=plans[id][i];
    if(mode==='copy'&&moves[i-1]?.brush)return pick(moves[i-1].brush);
    // Suggest the shade's own paint for its ridges, including custom
    // colors. The artist can still paint them a contrasting color.
    if(id==='lamp'&&i===11&&moves[10]?.brush)return {style,ink:moves[10].brush.ink,width};
    return {style,ink,width};
  }
  const center=[0,0,1];
  function at(path,t){
    if(!path)return center;
    const k=clamp(t,0,1)*(path.length-1),a=Math.floor(k);
    return C.between(path[a],path[Math.ceil(k)],k-a);
  }
  // The same nib profiles are used for the live wet mark and the solid.
  function nib(style,t){
    if(style==='wire')return 1;
    const taper=.06+.94*max(0,sin(PI*t))**.54;
    return style==='ink'?taper:taper*1.63;
  }
  function apply(id,i,step,move,moves,finish){
    const b=move?.brush;
    if(!b)return;
    const [,material,width,lead,mode]=plans[id][i];
    const v=step.view;
    const [yaw,pitch]=v?[v.yaw,v.pitch]:window.formDesigns[id].from;
    const camera=C.camera(yaw,pitch,[0,0,0],1,0,0);
    // Use one size scale per working view. A stroke made on a phone fits
    // the same fittings when the sketch is reopened on a large display.
    const span=v?.span||({chair:6.7,butterfly:7.4,flower:6.6,vase:7.2,koi:8})[id];
    const strokes=step.strokes,base=step.materials;
    const first=base.indexOf(material);
    const ink=finish&&move.paintedOn!==finish&&first>=0&&strokes[first].ink!==material?strokes[first].ink:b.ink;
    for(let j=0;j<strokes.length;j++)if(base[j]===material)strokes[j]={...strokes[j],ink};

    const trail=move.trail?C.fair(move.trail,5):null;
    const ratio=b.width/width;
    const scale=ratio<=1?ratio:1+2*(ratio-1)/(ratio+1);
    function shape(stroke,profile,ring=false){
      const pts=stroke.points,n=pts.length-1;
      const xy=pts.map(p=>{const [x,y]=camera.project(p);return [x,y,0]});
      const distances=C.arc(xy),len=distances[ring?n/2:n]||1;
      const style=b.style;
      const peak=max(...pts.map(p=>p[3]));
      const points=pts.map((p,j)=>{
        // Ring data starts at the right edge. The printed guide runs
        // left to right. Continue the same nib around its far side.
        const u=ring?1-distances[j]/len:distances[j]/len;
        const t=clamp(ring?abs(u):u,0,1);
        const [x,y,force]=at(profile,t);
        const w=C.smooth(clamp(min(t,1-t)*7,0,1));
        const back=ring&&j>n/2;
        const delta=min(span*.025,p[3]*.86)*w*(back?0:1);
        const q=C.add(p,camera.delta(x*delta,y*delta));
        // A wire stays round even when it replaces a tapered accent.
        const same=style===stroke.style;
        const width=same||stroke.style==='wire'?p[3]:peak;
        const radius=width*scale*mix(1,force,w)*(same?1:nib(style,t));
        return [...q,max(.00006,radius)];
      });
      // Both tips meet at the right edge. Leave no gap on the back
      // when a ribbon or tapered line wraps around the base.
      if(ring)points[n]=points[0].slice();
      return {ink,style,repeat:stroke.repeat,points};
    }
    if(mode==='copy'){
      // Copy the ridge the artist just made. A second swipe controls
      // the spacing and pressure around the shade.
      const ridge=moves[i-1]?.trail;
      const profile=ridge?C.fair(ridge,5):null;
      for(let j=0;j<strokes.length;j++){
        const stroke=shape(strokes[j],profile);
        const [,y,force]=at(trail,j/max(1,strokes.length-1));
        const strength=clamp(force*(1-y*.17),.5,1.6);
        if(strength!==1)for(const p of stroke.points)p[3]*=strength;
        strokes[j]=stroke;
      }
    }else if(lead!==undefined){
      strokes[lead]=shape(strokes[lead],trail,mode==='ring');
    }else{
      // Add a real, independently editable line on a solid profile. Use
      // projected arclength for the recorded samples and keep their depth.
      const plane=step.line.map(p=>{const [x,y,z]=camera.project(p);return [x,y,0,z]});
      const path=C.resample(plane,C.arc(plane).at(-1)/112,112);
      // A swipe over a dome is a profile cut. Seat the thin edge in the
      // shell so a wide ribbon cannot curl up off the shade or the bulb.
      const shell=id==='lamp'&&(i===10||i===15);
      const axis=strokes[0].points;
      const normal=C.unit(C.add(axis.at(-1),axis[0],-1));
      const r=span*b.width/780*(shell?.22:id==='lamp'?.58:1);
      const points=path.map(([x,y,,z],j)=>{
        const t=j/(path.length-1),[dx,dy,p]=at(trail,t);
        const f=min(span*.022,r*.84)*sin(t*PI);
        let q=camera.world(x+dx*f,y+dy*f,z);
        const radius=max(.00006,r*p*nib(b.style,t));
        if(shell){
          const d=C.add(q,axis[0],-1),radial=C.add(d,normal,-C.dot(d,normal));
          q=C.add(q,C.unit(radial),-min(.58*radius,.4*Math.hypot(...radial)));
        }
        return [...q,radius];
      });
      strokes.push({ink,style:b.style,points,repeat:1});
    }
  }
  const labels={
    lamp:['Bottom edge','Base cap','Base stripe','Switch socket','Brass dial','Arm support','Curved arm',
      'Hinge','Hinge pin','Shade holder','Shade shell','First ridge','Shade ridges','Shade rim','Light cover','Bulb'],
    flower:['Petals'],butterfly:['Body','Upper wings','Lower wings'],chair:['Seat','Rockers','Armrests'],
    vase:['Vase','Stems','Leaves'],koi:['Body','Fins','Tail','Ripple']
  };

  // Pick the frontmost surface under a tap. Comparing centerlines alone
  // would select the broad lamp base through a tiny switch. Test only the
  // meshes near the pointer, without depending on WebGL or a pixel read.
  function hit(steps,view,x,y,padding){
    const origin=view.world(x,y),{right,up,front}=view;
    let chosen=-1,depth=-Infinity,near=-1,nearest=(padding/view.scale)**2;
    for(const [index,step] of steps.entries())for(const stroke of step.strokes){
      let close=false;
      for(const path of C.copies(stroke)){
        let left=Infinity,top=left,bottom=-left,rightEdge=-left;
        for(const p of path){
          const [u,v]=view.project(p),r=p[3]*view.scale+padding;
          left=min(left,u-r);top=min(top,v-r);bottom=max(bottom,v+r);rightEdge=max(rightEdge,u+r);
        }
        if(x>=left&&x<=rightEdge&&y>=top&&y<=bottom){close=true;break}
      }
      if(!close)continue;
      const {positions:p,indices:q}=C.mesh(stroke,14);
      for(let j=0;j<p.length;j+=3){
        const a=p[j]-origin[0],b=p[j+1]-origin[1],c=p[j+2]-origin[2];
        const project=axis=>a*axis[0]+b*axis[1]+c*axis[2];
        p[j]=project(right);p[j+1]=project(up);p[j+2]=project(front);
        const d=p[j]**2+p[j+1]**2;
        if(d<nearest){near=index;nearest=d}
      }
      const area=(a,b)=>p[a]*p[b+1]-p[b]*p[a+1];
      for(let j=0;j<q.length;j+=3){
        const a=3*q[j],b=3*q[j+1],c=3*q[j+2];
        const u=area(b,c),v=area(c,a),w=area(a,b),sum=u+v+w;
        if(min(u,v,w)<0&&max(u,v,w)>0||abs(sum)<1e-12)continue;
        const z=(u*p[a+2]+v*p[b+2]+w*p[c+2])/sum;
        if(z>depth){chosen=index;depth=z}
      }
    }
    return chosen<0?near:chosen;
  }
  function active(id,i,step,moves){
    const selected=pick(moves[i].brush||suggest(id,i,moves));
    const k=step.materials.indexOf(plans[id][i][1]);
    if(k>=0)selected.ink=step.strokes[k].ink;
    return selected;
  }
  function controls(onChange,canChange){
    const $=id=>document.getElementById(id);
    const picker=$('lesson-tools'),styles=$('pen-nibs'),swatches=$('pen-swatches');
    const icons={};
    let goal,pen;
    const nibIcon=key=>icons[key].cloneNode(true);
    function swatch(key){
      const el=document.createElement('span');
      el.className='ink-sample';
      el.style.background='linear-gradient(135deg,'+C.inks[key].slice().reverse().join(',')+')';
      return el;
    }
    const describe=(key,v)=>key==='style'?names[v]:key==='ink'?colors[v]:v+' px';
    function select(key,v){
      if(!canChange())return;
      const next={...pen,[key]:v};
      // A swipe, keyboard choice and tap on a suggestion all count
      // as matching the setting. Keep the remaining instructions visible.
      if(valid(next))onChange(next,v===goal[key]);
    }
    for(const [key,label] of Object.entries(names)){
      const source=document.querySelector('#brush-panel [data-style="'+key+'"] svg');
      icons[key]=source.cloneNode(true);
      icons[key].classList.add('nib-sample');icons[key].setAttribute('aria-hidden','true');
      const b=document.createElement('button'),desc=document.createElement('small');
      desc.textContent=({ink:'Tapered',ribbon:'Flat',wire:'Even'})[key];
      b.dataset.nib=key;b.append(nibIcon(key),label,desc);
      b.onclick=()=>{picker.close();select('style',key)};
      styles.append(b);
    }
    for(const [key,label] of Object.entries(colors)){
      const b=document.createElement('button');
      b.dataset.pigment=key;
      b.append(swatch(key),label);
      b.onclick=()=>{picker.close();select('ink',key)};
      swatches.append(b);
    }
    function open(key){
      if(!canChange())return;
      const brush=key==='style',group=brush?styles:swatches;
      $('tool-heading').textContent=brush?'Choose a brush':'Choose a color';
      styles.hidden=!brush;swatches.hidden=brush;
      for(const b of group.children){
        const v=b.dataset.nib||b.dataset.pigment;
        b.setAttribute('aria-pressed',String(pen[key]===v));
        b.toggleAttribute('data-suggested',goal[key]===v);
      }
      $('tool-tip').textContent='Try '+describe(key,goal[key])+' for this part. You can also swipe the '+(brush?'brush':'color')+' button to switch.';
      picker.showModal();picker.scrollTop=0;
    }
    // Swiping cycles a single tool without covering the drawing. Keep the
    // same button under the pointer and suppress only a swipe's own click.
    function dial(key,values){
      const b=$('pen-'+key);
      let drag=null,swiped=false;
      b.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0||!canChange())return;
        swiped=false;
        b.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,x:e.clientX,start:values.indexOf(pen[key]),step:0};
      };
      b.onpointermove=e=>{
        if(drag?.id!==e.pointerId)return;
        const step=Math.round((e.clientX-drag.x)/36);
        if(step===drag.step)return;
        drag.step=step;swiped=true;
        select(key,values[((drag.start+step)%values.length+values.length)%values.length]);
      };
      b.onpointerup=b.onlostpointercapture=b.onpointercancel=e=>{if(e.pointerId===drag?.id)drag=null};
      b.onclick=e=>{if(!swiped||e.detail===0)open(key);swiped=false};
      b.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
        e.preventDefault();
        select(key,values[(values.indexOf(pen[key])+(e.key==='ArrowRight'?1:-1)+values.length)%values.length]);
      };
    }
    dial('style',Object.keys(names));dial('ink',Object.keys(colors));
    $('pen-width').oninput=e=>select('width',Number(e.target.value));
    const keys=['style','ink','width'];
    for(const k of keys)$('goal-'+k).onclick=()=>select(k,goal[k]);
    function sync(next,target){
      pen=next;goal=target;
      const missing=keys.filter(k=>pen[k]!==goal[k]).map(k=>describe(k,goal[k]));
      const ready=!missing.length;
      $('goal-label').textContent=ready?'Tools ready':'Tap to set';
      $('tool-goal').toggleAttribute('data-ready',ready);
      for(const k of keys){
        const button=$('goal-'+k),v=describe(k,goal[k]);
        const match=goal[k]===pen[k];
        button.replaceChildren();
        if(k==='ink')button.append(swatch(goal.ink));
        button.append(v);
        button.title='Use '+v;
        button.setAttribute('aria-label','Use '+v+({style:' brush',ink:' color',width:' size'})[k]);
        button.setAttribute('aria-pressed',String(match));
        if(k==='width')continue;
        const active=$('pen-'+k),label=describe(k,pen[k]),kind=k==='style'?'Brush':'Color';
        active.replaceChildren(k==='style'?nibIcon(pen.style):swatch(pen.ink),label,active.lastElementChild);
        active.setAttribute('aria-label',kind+' · '+label);
        active.title=kind+' · '+label+'. Tap to choose or swipe to switch.';
      }
      $('pen-width').value=pen.width;
      $('pen-width').setAttribute('aria-valuetext',pen.width+' pixels');
      $('pen-size').value=describe('width',pen.width);
      $('tool-hint').textContent='Using '+keys.map(k=>describe(k,pen[k])).join(', ')+'. '+
        (ready?'Tools ready.':'Suggested for this part, '+keys.map(k=>describe(k,goal[k])).join(', ')+'.');
      const last=missing.pop();
      return missing.length?missing.join(', ')+' and '+last:last;
    }
    return sync;
  }
  window.guidePens={pick,valid,validTrail,suggest,nib,apply,controls,labels,hit,active};
})();
