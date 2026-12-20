/* Loftbrush | A stroke is a list of world-space [x,y,z,radius] samples.
   The display, picking, undo and file export all use that same list. */
'use strict';
(() => {
  const {sin,cos,PI,hypot,min,max}=Math;
  const tau=PI*2;
  const clamp=(n,lo,hi)=>min(hi,max(n,lo));
  const add=(a,b,s=1)=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
  const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>mul(a,1/(hypot(...a)||1));
  const distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  const mix=(a,b,t)=>a+(b-a)*t;
  const between=(a,b,t)=>a.map((v,k)=>mix(v,b[k],t));
  const smooth=t=>t*t*(3-2*t);
  const arc=pts=>{
    const lengths=[0];
    for(let i=1;i<pts.length;i++) lengths.push(lengths[i-1]+distance(pts[i-1],pts[i]));
    return lengths;
  };
  const inks={
    flame:['#af0835','#fd3e08','#ff9910'], tide:['#102674','#1052fa','#1dd8f2'],
    orchid:['#5416af','#bd26d6','#fe4760'], jade:['#053d4a','#009c8a','#b3de4a'],
    gold:['#f06700','#ffba09','#ffe768'], graphite:['#091326','#243045','#455572'],
    pearl:['#adc4d0','#fffef4','#ecdabe'], poppy:['#f31c05','#ff5112'],
    sea:['#082644','#007a9b','#38d9d0'], lacquer:['#7e0614','#e42014','#ff510a'],
    bone:['#eed5aa','#fffbda','#fffbee'], carbon:['#071220','#151c29']
  };
  const rgb=hex=>[1,3,5].map(n=>parseInt(hex.slice(n,n+2),16)/255);
  const palette=Object.fromEntries(Object.entries(inks).map(([name,stops])=>[name,stops.map(rgb)]));
  function pigment(key,t) {
    const stops=palette[key];
    const u=clamp(t,0,1)*(stops.length-1),i=min(stops.length-2,Math.floor(u));
    return between(stops[i],stops[i+1],u-i);
  }

  // A view is given by two angles, an aim point and the scale in CSS pixels.
  function camera(yaw,pitch,center,scale,width,height) {
    const right=[cos(yaw),0,-sin(yaw)];
    const front=[sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)];
    const up=cross(front,right);
    function project(p) {
      const a=add(p,center,-1);
      return [width*.5+dot(a,right)*scale,height*.5-dot(a,up)*scale,dot(a,front)];
    }
    const delta=(x,y,z=0)=>add(add(mul(right,x/scale),up,-y/scale),front,z);
    return {right,up,front,scale,width,height,center,project,delta,
      world:(x,y,z=0)=>add(center,delta(x-width*.5,y-height*.5,z))};
  }
  function copyPoint(p,count,id) {
    if(!id) return p;
    if(count===2)return [-p[0],p[1],p[2],p[3]];
    const a=id*tau/count,c=cos(a),s=sin(a);
    return [p[0]*c+p[2]*s,p[1],p[2]*c-p[0]*s,p[3]];
  }
  function copies(stroke) {
    return Array.from({length:stroke.repeat},(_,i)=>i===0?stroke.points:
      stroke.points.map(p=>copyPoint(p,stroke.repeat,i)));
  }

  // Resample by distance instead of event count. Keep both ends exact.
  function resample(pts,step,limit=340) {
    const lengths=arc(pts),size=lengths.at(-1);
    if(size<1e-6)return [pts[0]];
    const count=clamp(Math.ceil(size/step),4,limit);
    const result=[pts[0]];
    for(let i=1,j=1;i<count;i++){
      const target=size*i/count;
      while(j<pts.length-1 && lengths[j]<target)j++;
      result.push(between(pts[j-1],pts[j],(target-lengths[j-1])/(lengths[j]-lengths[j-1]||1)));
    }
    result.push(pts.at(-1));
    return result;
  }
  function fair(pts,n=1){
    for(let pass=0;pass<n;pass++)pts=pts.map((p,i)=>i===0||i===pts.length-1?p:
        p.map((v,k)=>(pts[i-1][k]+v*2+pts[i+1][k])*.25));
    return pts;
  }
  // An orthographic view leaves one unconstrained coordinate per input point.
  // A gentle S curve supplies it until the artist steers the pen in depth.
  // The two screen coordinates remain exactly under the pen.
  function freehand(samples,view,brush,end) {
    // Measure all three axes at the same scale. A wheel move can be a
    // whole stroke even when the pointer hasn't moved sideways.
    let path=consolidate(samples.map(([x,y,z,p])=>[x,y,z*view.scale,p]));
    if(path.length<2)return;
    path=fair(resample(path,3.4,440),2);
    const lengths=arc(path),total=lengths.at(-1);
    if(total<1)return;
    const {style,ink,radius,repeat,flow}=brush;
    const amplitude=min(total*.31/view.scale,min(view.width,view.height)*.26/view.scale);
    // A simple sine over a circle is just a tilted ellipse. At a loop or
    // reversal add a second lobe, so the line can cross above and below.
    const start=path[0],last=path.at(-1);
    const loop=clamp(1-hypot(start[0]-last[0],start[1]-last[1])/total,0,1);
    const finish=end?view.project(end):null;
    const points=path.map(([x,y,z,pressure],i)=>{
      const t=lengths[i]/total;
      // The initial plane can pass through an existing stroke. Locked ends
      // survive the depth lift, so views can be joined without a gap.
      const spring=amplitude*(brush.cup?
        .79*sin(t*PI)**1.64+.22*sin(t*tau):
        (.89-.38*loop)*sin(t*tau)-.63*loop*sin(t*2*tau)+.13*sin(t*PI));
      const lift=z/view.scale+(flow?spring:0);
      const d=finish?lift+(finish[2]-last[2]/view.scale)*smooth(t):lift;
      const p=view.world(x,y,d);
      const taper=.06+.94*powEdge(t);
      const width=radius*(style==='wire'?1:taper)*(style==='ribbon'?1.63:1);
      return [...p,width*pressure];
    });
    if(end)points[points.length-1]=[end[0],end[1],end[2],points.at(-1)[3]];
    return {ink,style,points,repeat};
  }
  function consolidate(samples) {
    const a=[samples[0]];
    for(let i=1;i<samples.length;i++) {
      const p=samples[i],q=a.at(-1);
      if(hypot(p[0]-q[0],p[1]-q[1])>.3||Math.abs(p[2]-q[2])>.002)a.push(p);
    }
    return a;
  }
  // Each new millimeter of travel winds the preceding line around a spindle.
  // The newest point stays on the near meridian under the pointer. Winding
  // depends on path length, so pausing the pen never piles up geometry.
  function coil(samples,view,brush){
    const raw=consolidate(samples);
    if(raw.length<2)return;
    const span=min(view.width,view.height)*.24;
    const path=fair(resample(raw,span/48,480),3);
    const lengths=arc(path),total=lengths.at(-1);
    if(total<1)return;
    const origin=view.project([0,0,0]),forward=cross(view.right,[0,1,0]);
    const wind=tau*min(total/span,9);
    const points=path.map(([x,y,,pressure],i)=>{
      const t=lengths[i]/total,a=(1-t)*wind;
      const r=(x-origin[0])/view.scale;
      const pos=add(mul(view.right,r*cos(a)),forward,r*sin(a));
      pos[1]=(origin[1]-y)/(view.scale*max(.25,view.up[1]));
      const edge=brush.style==='wire'?1:.06+.94*powEdge(t);
      return [...pos,brush.radius*pressure*edge*(brush.style==='ribbon'?1.63:1)];
    });
    return {style:brush.style,ink:brush.ink,repeat:brush.repeat,points};
  }
  const powEdge=t=>Math.pow(max(0,sin(PI*t)),.54);
  function bounds(strokes){
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const stroke of strokes)for(const pts of copies(stroke))for(const p of pts)for(let k=0;k<3;k++){
      lo[k]=min(lo[k],p[k]-p[3]);hi[k]=max(hi[k],p[k]+p[3]);
    }
    if(!strokes.length)return {center:[0,0,0],radius:3,low:-2.6};
    const center=between(lo,hi,.5);let radius=.1;
    for(const stroke of strokes)for(const pts of copies(stroke))for(const p of pts)radius=max(radius,distance(center,p)+p[3]);
    return {lo,hi,center,radius,low:lo[1]};
  }

  // Drag a neighborhood along the stroke, including both sides of a closed seam.
  function bend(stroke,hit,offset,falloff) {
    const pts=stroke.points, arcLen=arc(pts),total=arcLen.at(-1);
    const closed=distance(pts[0],pts.at(-1))<.002;
    const delta=copyPoint(offset,stroke.repeat,-hit.copy);
    const span=max(.0001,falloff?min(max(.35*total,falloff),max(.08*total,falloff*2.2)):.32*total);
    const points=pts.map((p,i)=>{
      let d=Math.abs(arcLen[i]-arcLen[hit.index]);
      if(closed)d=min(d,total-d);
      const strength=1-smooth(min(1,d/span));
      return [...add(p,delta,strength),p[3]];
    });
    return {...stroke,points};
  }

  // A snap is a shared location in space. Find those locations once at
  // the start of an edit. Moving a join carries the other pen ends along.
  function joins(strokes,id){
    const source=strokes[id];
    const key=p=>p.slice(0,3).map(n=>Math.round(n*10000)).join('/');
    const map=new Map(),matches=[];
    const sourcePaths=copies(source);
    sourcePaths.forEach((pts,copy)=>pts.forEach((p,index)=>{
      map.set(key(p),{copy,index,p,end:index===0||index===pts.length-1});
    }));
    strokes.forEach((s,other)=>{
      if(other===id)return;
      const seen=new Set();
      copies(s).forEach((pts,copy)=>pts.forEach((p,index)=>{
        const hit=map.get(key(p));
        if(!hit||seen.has(index)||(!hit.end&&index!==0&&index!==pts.length-1))return;
        if(distance(p,hit.p)>.00001)return;
        seen.add(index);matches.push({other,index,copy,hit});
      }));
    });
    return matches;
  }
  function connected(strokes,id,updated,links){
    const result=strokes.slice();result[id]=updated;
    for(const {other,index,copy,hit} of links){
      const next=copyPoint(updated.points[hit.index],updated.repeat,hit.copy);
      if(distance(next,hit.p)<.000001)continue;
      const target=result[other];
      const current=copyPoint(target.points[index],target.repeat,copy);
      result[other]=bend(target,{index,copy},add(next,current,-1),0);
    }
    return result;
  }

  // Taper a wide flat nib over a tight hairpin before its inner edge folds
  // through itself. Spread the width change along the adjoining segments.
  function ribbonWidths(pts){
    const radii=pts.map(p=>p[3]);
    for(let i=1;i<pts.length-1;i++){
      const u=add(pts[i],pts[i-1],-1),v=add(pts[i+1],pts[i],-1);
      const sine=Math.sqrt(max(0,.5-.5*dot(unit(u),unit(v))));
      const safe=.215*(hypot(...u)+hypot(...v))/max(.000001,sine);
      radii[i]=min(radii[i],safe+.0001);
    }
    for(const dir of [1,-1]){
      for(let i=dir===1?1:pts.length-2;i>=0&&i<pts.length;i+=dir){
        radii[i]=min(radii[i],radii[i-dir]+.44*distance(pts[i],pts[i-dir]));
      }
    }
    return pts.map((p,i)=>[p[0],p[1],p[2],radii[i]]);
  }

  // Parallel transport keeps an oval nib from flipping at inflections.
  // Each output is a closed, indexed mesh, shared by both renderers and GLB.
  const linear=x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4);
  function mesh(stroke,sides=14) {
    const {style,ink}=stroke;
    // Size the buffers once. A closed wire shares its last ring with the
    // first. An open stroke adds a center vertex for each end cap.
    let rings=0,caps=0;
    const paths=copies(stroke).map(raw=>{
      const closed=style==='wire'&&raw.length>=5&&distance(raw[0],raw.at(-1))<.00001;
      rings+=raw.length-(closed?1:0);
      if(!closed)caps+=2;
      return {raw,closed};
    });
    const vertices=rings*sides+caps,flat=style==='ribbon'?.195:1;
    const pos=new Float32Array(vertices*3),nor=new Float32Array(vertices*3),col=new Float32Array(vertices*3);
    const Index=vertices>65535?Uint32Array:Uint16Array;
    const tri=new Index(rings*sides*6);
    let at=0,index=0;
    function face(a,b,c){tri[index++]=a;tri[index++]=b;tri[index++]=c}
    const rim=Array.from({length:sides},(_,j)=>{
      const a=tau*j/sides;
      return [cos(a),sin(a)*flat,sin(a)/flat];
    });
    for(const {raw,closed} of paths){
      const pts=style==='ribbon'?ribbonWidths(raw):raw;
      const count=pts.length,last=count-1,base=at/3;
      let tangent,normal,firstDir;
      for(let i=0;i<(closed?last:count);i++){
        const q=pts[i],before=pts[closed&&!i?last-1:max(i-1,0)],after=pts[min(i+1,last)];
        const step=add(after,before,-1),len=hypot(...step);
        tangent=len>1e-7?mul(step,1/len):tangent||[1,0,0];
        if(!i)firstDir=tangent;
        const prev=normal && add(normal,tangent,-dot(normal,tangent));
        normal=prev && hypot(...prev)>.001 ? unit(prev) : unit(cross(tangent,Math.abs(tangent[2])<.92?[0,0,1]:[0,1,0]));
        const t=i/last,angle=style==='ribbon'?(t-.4)*2.95:0;
        const n=add(mul(normal,cos(angle)),cross(tangent,normal),sin(angle));
        const bitan=cross(tangent,n);
        const c=pigment(ink,closed?(.5-.5*cos(t*tau)):t).map(linear);
        const slope=clamp((after[3]-before[3])/(len||1),-3,3);
        for(let j=0;j<sides;j++){
          // The nib radius and its normal use reciprocal flattening.
          // Write straight into the render buffers to keep dragging smooth.
          const [u,v,inverse]=rim[j];
          const x=n[0]*u+bitan[0]*inverse-tangent[0]*slope;
          const y=n[1]*u+bitan[1]*inverse-tangent[1]*slope;
          const z=n[2]*u+bitan[2]*inverse-tangent[2]*slope;
          const scale=1/(hypot(x,y,z)||1);
          nor[at]=x*scale;nor[at+1]=y*scale;nor[at+2]=z*scale;
          for(let k=0;k<3;k++){
            pos[at]=q[k]+q[3]*(n[k]*u+bitan[k]*v);
            col[at++]=c[k];
          }
          if(i){
            const row=base+i*sides,y=row+j,z=row+(j+1)%sides;
            face(y-sides,z-sides,y);face(y,z-sides,z);
          }
        }
      }
      if(closed){
        // Match ring phases across the seam and weld the end to the start.
        const row=base+(last-1)*sides;
        let shift=0,score=-Infinity;
        for(let j=0;j<sides;j++){
          const similarity=dot(nor.slice(3*row,3*row+3),nor.slice(3*(base+j),3*(base+j)+3));
          if(similarity>score){shift=j;score=similarity}
        }
        for(let j=0;j<sides;j++){
          const a=row+j,b=row+(j+1)%sides,c=base+(j+shift)%sides,d=base+(j+1+shift)%sides;
          face(a,b,c);face(c,b,d);
        }
        continue;
      }
      for(const i of [0,last]){
        const cap=at/3,start=base+i*sides;
        pos.set(pts[i].slice(0,3),at);
        nor.set(i?tangent:mul(firstDir,-1),at);
        col.set(pigment(ink,i?1:0).map(linear),at);at+=3;
        for(let j=0;j<sides;j++){
          const a=start+j,b=start+(j+1)%sides;
          if(i)face(cap,a,b);else face(cap,b,a);
        }
      }
    }
    return {positions:pos,normals:nor,colors:col,indices:tri};
  }

  const api={tau,clamp,add,mul,dot,cross,unit,distance,mix,between,smooth,arc,inks,pigment,camera,
    copies,copyPoint,resample,fair,freehand,coil,bounds,bend,joins,connected,mesh};
  if(typeof window!=='undefined')window.Curves=api;
  else module.exports=api;
})();
