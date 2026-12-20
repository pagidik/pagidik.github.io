/* Three traces form the chair. Shared mounting points keep the seat,
   rockers and arms together when the user changes their curves. */
'use strict';
(() => {
  const {add,between,unit,mix,clamp}=window.Curves;
  const samples=(n,at)=>Array.from({length:n+1},(_,i)=>at(i/n));
  function cubic(a,b,c,d,t){
    const s=1-t;
    return a.map((v,i)=>s*s*s*v+3*s*s*t*b[i]+3*s*t*t*c[i]+t*t*t*d[i]);
  }

  function make(adjust=[]){
    const seat=[],base=[],arms=[];
    const tilt=(adjust[0]?.dx||0)*.42;
    const lift=(adjust[0]?.dy||0)*.19;
    const shift=(adjust[1]?.dx||0)*.28;
    const bow=(adjust[1]?.dy||0)*.022;
    const reach=(adjust[2]?.dx||0)*.24;
    const height=(adjust[2]?.dy||0)*.29;
    const rail=-1.79;
    function tube(group,ink,line,width,repeat=2){
      const points=line.map((p,i)=>[...p,typeof width==='function'?width(i/(line.length-1)):width]);
      group.push({ink,style:'wire',repeat,points});
    }
    function fastener(group,p){
      const axle=(a,b)=>samples(4,t=>add(p,[mix(a,b,t),0,0]));
      tube(group,'gold',axle(-.114,.006),.109);
      tube(group,'carbon',axle(-.127,-.113),.039);
    }

    // Sweep one profile across the width. Raising the edges cradles the
    // sitter, while the end slats round off the two front corners.
    function profile(x){
      const e=(x/1.62)**2;
      const key=[
        [2.42+lift-.24*e**2,-1.86+tilt+.12*e],
        [1.95+lift,-1.90+tilt+.15*e],[.81,-1.46+tilt*.25+.14*e],[.19,-1.31+.10*e],
        [-.38,-1.18+.09*e],[-.55+.15*e,-.96],[-.55+.15*e,-.44],
        [-.55+.15*e,.23],[-.13+.18*e,.68],[-.13+.18*e,1.17-.06*e],
        [-.13+.18*e,1.48-.06*e],[-.26+.12*e,1.63-.14*e**2],[-.48+.08*e,1.61-.14*e**2]
      ];
      return u=>{
        const i=Math.min(3,Math.floor(u)),k=3*i;
        return [x,...cubic(key[k],key[k+1],key[k+2],key[k+3],u-i)];
      };
    }
    function slat(x){
      const path=profile(x);
      return samples(84,t=>path(t*4));
    }
    for(let i=0;i<=9;i++){
      tube(seat,i===8?'pearl':'sea',slat(-i*.18),t=>.082-.018*Math.abs(2*t-1)**18,i===0?1:2);
    }
    function mount(x,u){
      const path=profile(clamp(x,-1.62,1.62));
      const p=path(u),[,dy,dz]=add(path(u+.001),path(u-.001),-1);
      return add([x,p[1],p[2]],unit([0,-dz,dy]),.107);
    }
    const rear=mount(rail,1.81),front=mount(rail,3.06),pivot=mount(rail,1);
    tube(seat,'graphite',samples(40,t=>mount(mix(-1.62,1.62,t),.26)),.062,1);
    for(const u of [1,1.81,3.06]){
      tube(seat,'graphite',samples(42,t=>mount(mix(rail,-rail,t),u)),.075,1);
      fastener(seat,mount(rail,u));
    }

    // The runners share a floor tangent at z=0. Each strut starts at its
    // runner and locks into the same crossbar used by the slats.
    function runner(z){
      return [rail,-2.24+(.078+bow)*z*z+.0025*z**4,z];
    }
    const bowLine=samples(64,t=>runner(mix(-2.79,2.34,t)+shift));
    const girth=t=>.102-.047*Math.abs(2*t-1)**5;
    tube(base,'graphite',bowLine,girth);
    tube(base,'gold',bowLine.map((p,i)=>add(p,[-girth(i/(bowLine.length-1))*.96,0,0])),.013);
    for(const [z,bar] of [[-1.67+shift,rear],[1.43+shift,front]]){
      const foot=runner(z);
      tube(base,'graphite',samples(24,t=>between(foot,bar,t)),t=>.063+.018*t);
      tube(base,'gold',samples(4,t=>between(foot,bar,.062+.056*t)),.079);
      fastener(base,foot);
    }

    // Bent tubes share the seat pivots. A second, thicker stroke forms
    // the padded grip. Brass bands mark each end of the grip.
    function arm(u){
      const start=[rail,.85+height,-.78+reach],end=[rail,.77+height,.78+reach];
      if(u<1)return cubic(pivot,add(pivot,[0,.42,0]),add(start,[0,0,-.32]),start,u);
      if(u<2)return cubic(start,add(start,[0,0,.53]),add(end,[0,.06,-.52]),end,u-1);
      return cubic(end,add(end,[0,-.04,.36]),add(front,[0,.48,0]),front,u-2);
    }
    const grip=samples(54,t=>arm(t*3));
    tube(arms,'graphite',grip,.084);
    tube(arms,'sea',samples(28,t=>arm(.90+1.12*t)),t=>.114+.02*Math.sin(t*Math.PI));
    for(const u of [.9,2.02])tube(arms,'gold',samples(4,t=>arm(u+(t-.5)*.05)),.117);

    return [
      {title:'Curve the seat',hint:'One curve shapes every slat.',line:slat(-1.62),strokes:seat},
      {title:'Draw the curved base',hint:'One arc adds both rocking rails.',line:bowLine,strokes:base},
      {title:'Bend the armrests',hint:'Link the brass pins to add both arms.',line:grip,strokes:arms}
    ];
  }
  window.chairGuide={name:'Rocking chair',from:[-1.13,.19],to:[-.71,.34],make};
})();
