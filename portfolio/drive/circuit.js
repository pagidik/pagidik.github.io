/* Draftline. Road distances and car positions in metres, time in seconds.
   The browser and the headless race tests share this simulation. */
'use strict';
const DraftCircuit = (() => {
 const length=1320, width=15, dmax=6, carLength=5.28, carWidth=2.54;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const mix=(a,b,t)=>a+(b-a)*t;
 const mod=(x,m=length)=>(x%m+m)%m;
 const approach=(a,b,amount)=>a+clamp(b-a,-amount,amount);
 const names=['You','Rook','Vega','Knox','Mako','Bolt','Jett','Sable','Rex','Dash','Nyx','Ace'];
 const colors=[0xf95634,0xffde59,0x33a8ff,0x39e58f,0xb46cff,0xff8b3d,0xf7f4e8,0xff5f9a,0x5ee0d8,0xa3e635,0xffc857,0x9ca3af];

 // Smooth tangent joins replace the old kinks at the chicane. Resample by
 // arc length so braking distance, map, camera and road markings agree.
 function centreline(){
   let x=-69,z=-38,s=0;
   const points=[{x,z,s}];
   for(const [a,b,c,d,e,f] of [
     [-31,-38,7,-38,45,-38], [72,-38,90,-27,86,-5],
     [82,17,65,42,33,42], [8,42,-4,35,-10,23],
     [-16,11,-18,2,-39,2], [-60,2,-61,25,-76,25],
     [-85,25,-93,17,-93,3], [-93,-16,-91,-38,-69,-38]
   ]){
     const from=points[points.length-1];
     for(let i=1;i<=220;i++){
       const t=i/220,u=1-t;
       const evalAt=(p,q,r,v)=>p*u*u*u+3*q*t*u*u+3*r*t*t*u+v*t*t*t;
       const nx=evalAt(from.x,a,c,e),nz=evalAt(from.z,b,d,f);
       s+=Math.hypot(nx-x,nz-z);
       x=nx;z=nz;
       points.push({x,z,s});
     }
   }
   const unit=length/s;
   let i=1;
   const path=Array.from({length},(_,m)=>{
     const dist=m/unit;
     while(points[i].s<dist)i++;
     const a=points[i-1],b=points[i],f=(dist-a.s)/(b.s-a.s);
     return {x:mix(a.x,b.x,f)*unit,z:mix(a.z,b.z,f)*unit};
   });
   return {path,unit};
 }
 const {path,unit}=centreline();
 function track(reverse=false){
   // Use the same starting straight in either direction.
   const at=s=>path[mod(reverse?306-s:s)];
   function point(s){
     const i=Math.floor(s),a=at(i),b=at(i+1);
     return {x:mix(a.x,b.x,s-i),z:mix(a.z,b.z,s-i)};
   }
   function direction(s){
     const a=point(s-4),b=point(s+4);
     return Math.atan2(b.z-a.z,b.x-a.x);
   }
   const bends=Array.from({length},(_,i)=>{
     const angle=direction(i+15)-direction(i-15);
     return Math.atan2(Math.sin(angle),Math.cos(angle))/30;
   });
   const curvature=s=>bends[mod(Math.round(s))];
   // A lateral grip limit gives each bend its own apex speed. Work back
   // from the apex using v² = u² + 2as to decide when to brake.
   const limits=bends.map(k=>clamp(Math.sqrt(24/Math.max(.0001,Math.abs(k))),29,72));
   const braking=limits.map((v,i)=>{
     let safe=v;
     for(let d=1;d<=120&&i+d<length;d++){
       const target=limits[i+d];
       safe=Math.min(safe,Math.sqrt(target*target+2*13.5*Math.max(0,d-6)));
     }
     return safe;
   });
   const corners=[
     [442,'Headland'],[812,'Marina'],[901,'S-bend'],[980,'Cove'],
     [1080,'Hairpin'],[1282,'Pier']
   ].map(([m,name])=>{
     const apex=reverse?mod(306-m):m;
     return {apex,name,side:Math.sign(bends[apex]),speed:Math.round(limits[apex]*3.6/5)*5};
   }).sort((a,b)=>a.apex-b.apex);
   const nextCorner=s=>corners.find(c=>c.apex>=s-9&&c.apex<=s+117);
   const limit=s=>limits[mod(Math.round(s))];
   const target=s=>braking[mod(Math.round(s))];
   return {width,length,point,direction,curvature,reverse,unit,corners,nextCorner,limit,target};
 }

 class Race {
   constructor(reverse=false){
     this.track=track(reverse);
     this.cars=colors.map((color,i)=>({i,color,name:names[i],mesh:null}));
     this.you=this.cars[0];
     this.order=this.cars.slice();
     this.reset();
   }
   reset(){
     const lanes=[0,0,-4.6,4.5,.2,-4.2,4.6,-.2,4.3,-4.6,.4,-4.5];
     for(const c of this.cars){
       const i=c.i;
       Object.assign(c,{lane:lanes[i],line:lanes[i],delta:0,speed:29,end:0,
         s:i===0?0:13+(i-1)*7.65,pace:40.9+i*.531+.55*Math.sin(i*3.48),
         braking:false,pass:0,commit:0,slip:0});
     }
     Object.assign(this,{time:0,charge:.52,draft:false,firing:false,lock:false,
       bump:0,scrape:0,skid:0,wind:0,position:12,topSpeed:29,contacts:0,
       towTime:0,wide:0,boostTime:0,brakeTime:0,splits:[],announcement:'',notice:0});
   }
   // No overlap or teleporting, even with a car alongside at the rail.
   slide(car,amount){
     let next=clamp(car.lane+amount,-dmax,dmax);
     for(const other of this.cars){
       if(other===car||Math.abs(other.s-car.s)>=carLength)continue;
       if(other.lane>car.lane)next=Math.min(next,other.lane-carWidth);
       else next=Math.max(next,other.lane+carWidth);
     }
     return clamp(next,-dmax,dmax);
   }
   player(dt,input){
     const c=this.you,road=this.track;
     const k=road.curvature(c.s),corner=clamp(k*58,-1,1);
     const brake=!!input.brake,needle=input.boost&&!brake;
     const speedLimit=road.limit(c.s)+clamp(c.lane*corner*.43,-2,2);
     const excess=Math.max(0,c.speed-speedLimit-1.2);
     const slip=clamp(excess/3.5,0,1);
     if(slip>.47&&this.skid<=0)this.wide++;
     this.skid=Math.max(this.skid-dt*.6,slip);
     c.slip=slip;
     // Steering builds and unwinds. Excess entry speed washes the nose wide.
     const stick=input.target==null?input.steer||0:clamp((input.target-c.lane)*.78,-1,1);
     const steering=stick*(10.8-.068*Math.max(0,c.speed-38))*(1-.32*slip);
     c.delta=mix(c.delta,steering,1-Math.exp(-dt*(stick?12:15)));
     const shift=c.delta-corner*(.86+slip*5.6);
     const next=this.slide(c,shift*dt);
     if(Math.abs(next-c.lane)<.0001&&Math.abs(shift)>1)c.delta*=.75;
     c.lane=next;
     const edge=Math.abs(c.lane)>5.84;
     if(edge&&this.scrape<=0)this.contacts++;
     this.scrape=edge?.42:Math.max(0,this.scrape-dt);

     const tow=this.cars.find(o=>o!==c&&o.s-c.s>5&&o.s-c.s<34&&Math.abs(o.lane-c.lane)<1.68);
     this.draft=!!tow;
     if(tow)this.towTime+=dt;
     if(!needle)this.lock=false;
     this.firing=!!(needle&&this.charge>.001&&!this.lock);
     this.charge=clamp(this.charge+dt*(this.firing?-.265:tow?.255:.008),0,1);
     if(this.firing&&this.charge<=.001)this.lock=true;
     if(this.firing)this.boostTime+=dt;
     if(brake)this.brakeTime+=dt;
     this.wind=mix(this.wind,Number(this.firing),Math.min(1,dt*8));
     const cruise=48.5+(tow?2.4:0)+(this.firing?18.5:0)-Math.abs(c.delta)*.1;
     // A clean entry preserves exit speed. A slide scrubs speed and grip
     // until the tyres recover. A brake tap can prevent both losses.
     const pace=Math.min(cruise,speedLimit+1.3)-this.skid**1.3*19-(edge?13:0);
     const acceleration=this.firing?15.5:tow?10.5:8.6;
     const loss=edge?17:slip>.01?15+slip*9:7.5;
     if(brake)c.speed=Math.max(13,c.speed-18*dt);
     else c.speed=approach(c.speed,Math.max(16,pace),dt*(c.speed<pace?acceleration*(1-this.skid*.85):loss));
     c.braking=brake||slip>.27;
     this.topSpeed=Math.max(this.topSpeed,c.speed);
   }
   // Each driver plans from the same road and traffic, with a different
   // pace and entry margin. No catch-up speed based on player position.
   rival(c,dt){
     const road=this.track,look=road.curvature(c.s+29);
     const apex=clamp(road.curvature(c.s)*60,-1,1);
     const setup=clamp(look*58,-1,1);
     let line=c.line+(apex*1.45-setup*.74)+Math.sin(this.time*.73+c.i*3.3)*.38;
     let front=null;
     for(const o of this.cars){
       const gap=o.s-c.s;
       if(gap>0&&gap<22&&Math.abs(o.lane-c.lane)<carWidth+.32&&(!front||o.s<front.s))front=o;
     }
     c.commit=Math.max(0,c.commit-dt);
     if(front&&!c.commit&&front.speed<c.speed+.42&&front.s-c.s<16){
       // A pass is a committed, visible move, only if the space is clear.
       const delta=c.lane<0?1:-1;
       for(const dir of [delta,-delta]){
         const aim=front.lane+dir*3.25;
         if(Math.abs(aim)>5.55)continue;
         const clear=this.cars.every(o=>o===c||Math.abs(o.lane-aim)>2.9||o.s-c.s>14||c.s-o.s>9);
         if(clear){c.pass=aim;c.commit=1.85;break}
       }
     }
     if(c.commit)line=c.pass;
     const from=c.lane;
     c.lane=this.slide(c,clamp((clamp(line,-5.45,5.45)-from)*1.95,-4.7,4.7)*dt);
     c.delta=(c.lane-from)/dt;
     const margin=(11-c.i)*.34+.45;
     const max=c.pace+.65*Math.sin(c.i*1.95+this.time*.61);
     let goal=Math.min(max,road.target(c.s+2)-margin);
     if(front&&!c.commit&&front.s-c.s<10)goal=Math.min(goal,front.speed+(front.s-c.s-7)*.85);
     c.braking=c.speed-goal>dt*4;
     c.speed=approach(c.speed,Math.max(15,goal),(c.speed>goal?15.5:7.6)*dt);
   }
   cue(){
     const y=this.you;
     const bend=this.track.nextCorner(y.s);
     if(!bend)return null;
     const limit=this.track.target(y.s+5);
     return {...bend,distance:Math.max(0,bend.apex-y.s),
       slow:y.speed>limit+.7, braking:y.braking, slip:this.skid>.46};
   }
   step(dt,input={}){
     if(this.you.end)return;
     this.time+=dt;
     this.bump=Math.max(0,this.bump-dt);
     this.notice=Math.max(0,this.notice-dt);
     this.player(dt,input);
     for(let i=1;i<this.cars.length;i++)this.rival(this.cars[i],dt);
     const order=this.order.sort((a,b)=>b.s-a.s);
     for(let i=0;i<order.length;i++){
       const c=order[i];
       // Part of the velocity is lateral. During a slide, tyre slip also
       // cuts the component of wheel speed that drives the car forwards.
       const forward=Math.sqrt(Math.max(0,c.speed**2-c.delta**2));
       let next=c.s+forward*dt*(c===this.you?1-this.skid**2*.45:1);
       for(let k=i-1;k>=0;k--){
         const front=order[k];
         // Cars in different lanes can swap order during this step.
         // Allow for roundoff when two sides just touch.
         if(front.s-next>=carLength||Math.abs(front.lane-c.lane)>=carWidth-1e-8)continue;
         const impact=c.speed-front.speed;
         if(c===this.you&&impact>2.4&&this.bump<=0){
           this.bump=.75;this.contacts++;
           c.speed=Math.max(14,front.speed-Math.min(6,impact*.34));
         }
         c.speed=Math.min(c.speed,front.speed);
         next=Math.min(next,front.s-carLength);
       }
       const crossing=metres=>this.time-dt+(metres-c.s)/Math.max(next-c.s,1e-9)*dt;
       if(c===this.you){
         const split=(this.splits.length+1)*length/3;
         if(c.s<split&&next>=split)this.splits.push(crossing(split));
       }
       if(!c.end&&next>=length)c.end=crossing(length);
       c.s=next;
     }
     const player=this.you;
     let position=1;
     for(const c of this.cars){
       if(c===player)continue;
       if(player.end?c.end&&c.end<player.end:c.s>player.s)position++;
     }
     if(this.position!==position){
       const passed=position<this.position;
       const other=order.find(c=>c!==player&&(c.s<player.s)===passed&&Math.abs(c.s-player.s)<1.5);
       if(other){
         this.announcement=passed?'Passed '+other.name:other.name+' overtook you';
         this.notice=.96;
       }
       this.position=position;
     }
     if(player.end)this.time=player.end;
   }
   nearest(){
     const me=this.you;
     let other=null;
     for(const c of this.cars){
       if(c===me||(this.position>1&&c.s<me.s))continue;
       if(!other||Math.abs(c.s-me.s)<Math.abs(other.s-me.s))other=c;
     }
     return other;
   }
 }
 return {Race,track,mod,dmax};
})();
if(typeof module!=='undefined')module.exports=DraftCircuit;
