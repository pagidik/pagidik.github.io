/* The body has a single spine. Mirror each wing stroke across it, including
   the veins and spots, so pulling a detail still edits both wings. */
'use strict';
(() => {
  const {mix,add,distance}=window.Curves;
  const {cos,sin,PI,sqrt,max}=Math;
  const samples=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
  function curve(a,b,c,d,t){
    const s=1-t;
    return a.map((x,i)=>s*s*s*x+3*s*t*(s*b[i]+t*c[i])+t*t*t*d[i]);
  }
  function make(adjust=[]){
    const steps=[],strokes=[];
    function line(ink,fn,r,n=28,repeat=2){
      const points=samples(n,t=>[...fn(t),typeof r==='function'?r(t):r]);
      strokes.push({ink,points,repeat,style:'ink'});
    }
    function bead(ink,p,r,repeat=2){
      line(ink,t=>add(p,[0,1,0],r*(2*t-1)),t=>r*sqrt(max(.0001,4*t*(1-t))),12,repeat);
    }
    function step(title,hint,fn){
      steps.push({title,hint,line:samples(46,fn),strokes:strokes.splice(0)});
    }
    const {dx=0,dy=0}=adjust[0]||{};
    const spine=t=>[.17*dx*t*t,.14-(1.54-.23*dy)*t,.025-.28*t*t+.08*sin(t*PI)];
    const width=t=>(.15-.06*t)*(.91+.09*cos(t*PI*14))*sqrt(1-.99*t**6);
    line('graphite',spine,width,76,1);
    line('gold',t=>add(spine(t),[0,0,width(t)+.005]),t=>.003+.014*sin(t*PI),76,1);
    line('carbon',t=>[0,.02+.59*t,.06],t=>.018+.175*sin(t*PI)**.55,26,1);
    bead('graphite',[0,.66,.079],.155,1);
    bead('carbon',[.104,.682,.153],.083);
    bead('bone',[.123,.71,.225],.026);
    const antenna=t=>curve([.031,.72,.09],[.052,1.11,.48],[.32,1.57,.42],[.64,1.8,.21],t);
    line('carbon',antenna,t=>.011+.014*(1-t)+.021*t**12);
    bead('gold',antenna(1),.044);
    for(let j=0;j<3;j++){
      const y=.42-j*.153;
      line('graphite',t=>curve([.04,y,0],[.49,y+.17,-.42],[.49,y-.12,-.61],
        [.28+j*.14,y+.21-.42*j,-.76],t),t=>.008+.02*(1-t),18);
    }
    step('Draw the body','Drag down from the head to the tip.',t=>t<.3?[0,.77-2.1*t,.02]:spine((t-.3)/.7));

    function wing(upper){
      const {dx=0,dy=0}=adjust[steps.length]||{};
      const lead=upper?[[.06,.46],[.54,1.38],[1.73,2.27],[3.11,2.42]]:
        [[.07,.26],[.86,.48],[2.29,.52],[2.7,.05]];
      const trail=upper?[[.068,.125],[.85,-.07],[1.9,-.4],[2.65,-.025]]:
        [[.06,.057],[.24,-.42],[.38,-1.6],[1.06,-1.9]];
      const rim=upper?[lead[3],[3.8,2.56],[3.26,.43],trail[3]]:
        [lead[3],[3,-1.26],[1.96,-2.33],trail[3]];

      // A fan of strokes spans two curved edges. Raise the leading wing
      // further than the back one to open a folded gap at the shoulder.
      function surface(u,v){
        const outer=curve(...rim,u);
        const top=curve(...lead,v),bottom=curve(...trail,v);
        const deflect=v**1.55;
        const wave=(upper ? .027 : .072)*sin(u*PI*6)**2*v**8;
        let x=mix(top[0],bottom[0],u)+deflect*(outer[0]-mix(rim[0][0],rim[3][0],u))-wave;
        let y=mix(top[1],bottom[1],u)+deflect*(outer[1]-mix(rim[0][1],rim[3][1],u))+(upper?0:wave);
        x*=1+.085*dx*v;
        y+=.24*dy*v;
        const z=upper ? .395*x+.046*y : .227*x-.095+.11*y;
        return [x,y,z+(.19+.07*sin(u*PI))*sin(v*PI)];
      }
      // Size each stroke by the local gap between rays. They stay joined
      // when the traced contour stretches or narrows the wing.
      const count=upper?32:26;
      const radius=(u,v)=>.004+.6*distance(surface(u-.5/count,v),surface(u+.5/count,v));
      const edge=u=>(upper ? .884-.204*(1-u)**4 : .867)-.038*cos(PI*12*u);
      for(let i=0;i<count;i++){
        const u=(i+.5)/count,extent=edge(u);
        const margin=t=>mix(extent-.097,1,t);
        line('carbon',t=>surface(u,margin(t)),
          t=>radius(u,margin(t))*(1-.65*(1-t)**5-.55*t**32),13);
        line(i%7===2?'sea':'tide',t=>surface(u,extent*t),
          t=>radius(u,extent*t)*(1.06+.13*sin(t*PI))*(1-.95*t**32),27);
      }
      for(const u of [0,1])line('carbon',t=>surface(u,t),t=>.034+.052*sin(t*PI)**.7,34);
      line('carbon',t=>surface(t,.979),t=>.02+.061*sin(PI*t)**.4,65);
      line('carbon',t=>surface(t,1),t=>.029+.026*sin(PI*t)**.54,76);
      const skin=(u,v)=>add(surface(u,v),[0,0,radius(u,v)]);
      // The two central veins meet an arc before they reach the body.
      const cell=u=>.24+(upper ? .29 : .24)*sqrt(max(0,1-(4*u-5/3)**2));
      for(let i=1;i<6;i++){
        const u=i/6;
        const start=i===2||i===3?cell(u):.04;
        line('graphite',t=>skin(u,mix(start,.96,t)),t=>.01+.016*sin(PI*t),29);
        const j=u-1/12,v=upper ? .844+.094*j : .918;
        const size=(upper ? .063 : .044)*(1-j*.52);
        line('pearl',t=>skin(j-.022+.044*t,v+.026*(1-2*t)),
          t=>size*(.07+.93*sin(t*PI)**.7),12);
        bead('bone',skin(j+.022,v+.045),size*.39);
      }
      line('graphite',t=>{
        const u=1/6+.25*(1-cos(t*PI)),v=cell(u);
        return add(surface(u,v),[0,0,1.16*radius(u,v)]);
      },t=>.008+.008*sin(t*PI),38);
      if(upper)step('Lift the upper wings','Sweep up. The other wing follows.',t=>surface(0,t));
      else step('Round the lower wings','Curve down and out to fan both sides.',t=>surface(1,t));
    }
    wing(true);
    wing(false);
    return steps;
  }
  window.butterflyGuide={name:'Butterfly',from:[0,.08],to:[-.54,.3],make};
})();
