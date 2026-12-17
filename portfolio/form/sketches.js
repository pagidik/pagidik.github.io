/* The studies are made solely from editable strokes. No hidden base models. */
'use strict';
(() => {
  const {add,mul,cross,unit,between,clamp,mix,tau}=window.Curves;
  const {sin,cos,PI,pow,max}=Math;
  function book(){
    const strokes=[];
    function line(ink,points,style='ink',repeat=1){
      strokes.push({ink,style,repeat,points});
    }
    function trace(ink,fn,width,style='ink',count=50,repeat=1) {
      line(ink,Array.from({length:count+1},(_,i)=>{
        const t=i/count;
        return [...fn(t),typeof width==='function'?width(t):width];
      }),style,repeat);
    }
    function sweep(ink,a,b,c,d,width,style='ink',count=40) {
      trace(ink,t=>{
        const v=between(b,c,t);
        return between(between(between(a,b,t),v,t),between(v,between(c,d,t),t),t);
      },typeof width==='function'?width:t=>width*(.018+.982*pow(sin(PI*t),.64)),style,count);
    }
    function loop(ink,center,x,y,r,count=54){
      trace(ink,t=>add(add(center,x,cos(t*tau)),y,sin(t*tau)),r,'wire',count);
    }
    function dot(ink,p,r){
      trace(ink,t=>add(p,[0,1,0],r*(t*2-1)),t=>r*Math.sqrt(max(.0001,1-(t*2-1)**2)),'ink',18);
    }
    return {trace,sweep,loop,dot,strokes};
  }

  function koi(){
    const {trace,sweep,loop,dot,strokes}=book();
    // A curved spine, with each flank drawn separately like brush hatching.
    const path=t=>[-2.64+3.84*t,.05+.58*sin(PI*t*1.34)-.13*t,
      .92*cos(PI*t*1.21)+.19*sin(t*tau)];
    function frame(t){
      const p=path(t),f=unit(add(path(t+.001),path(t-.001),-1));
      const side=unit(cross(f,[0,1,0])),up=cross(side,f);
      return {p,f,side,up};
    }
    const radius=t=>.125+.71*pow(max(0,sin(PI*pow(t,.62))),.67)*(1-.46*t);
    function body(t,angle,factor=1){
      const {p,up,side}=frame(t),r=radius(t)*factor;
      return add(add(p,side,r*cos(angle)),up,r*1.04*sin(angle));
    }
    trace('bone',path,t=>radius(t)*.9,'wire',88);
    const colors=['bone','poppy','flame','poppy','lacquer','gold','poppy','flame','bone','bone','poppy','bone','bone','bone','bone','bone','bone','bone'];
    for(let j=0;j<18;j++){
      const a=tau*j/18;
      trace(colors[j],t=>body(t,a+.27*sin(t*tau-.4),.85),t=>radius(t)*.178,'ink',75);
    }
    for(const side of [1,-1]){
      const sideAngle=a=>side===1?a:PI-a;
      for(const [start,span,a,w,ink] of [
        [.02,.34,.92,.155,'poppy'],[.05,.25,.63,.109,'flame'],[.21,.36,.37,.125,'bone'],
        [.39,.36,.14,.12,'flame'],[.45,.29,-.13,.1,'poppy'],[.68,.24,.49,.074,'gold'],
        [.16,.23,-.5,.066,'gold'],[.7,.28,-.23,.06,'poppy'],[.48,.32,.57,.088,'poppy']]){
        trace(ink,t=>body(start+span*t,sideAngle(a+.12*sin(t*tau-.7)),.98),
          t=>.003+w*sin(PI*t)**.65,'ink',28);
      }
      // Small arc of the gill and the two swept pectoral fans.
      trace('lacquer',t=>body(.24+.041*sin(t*PI),sideAngle(.5-1.42*t),1.05),t=>.004+.017*sin(PI*t),'ink',28);
      const joint=body(.27,sideAngle(-.26),.88);
      for(let i=0;i<8;i++){
        const u=i/7;
        sweep(i===0?'gold':i%3===1?'flame':i===5?'bone':'poppy',joint,
          add(joint,[.17+.62*u,-.64+.33*u,side*(.94-.26*u)]),
          add(joint,[.95+.8*u,-1.41+.88*u,side*(1.51-.51*u)]),
          add(joint,[2.8-.85*u,-1.03+.69*u,side*(1.92-1.34*u)]),
          t=>.005+(.056+.033*(1-u))*sin(t*PI)**.68,'ribbon',50);
      }
      const lower=body(.63,sideAngle(-.46));
      for(let j=0;j<4;j++){
        sweep(j===0?'gold':'poppy',lower,add(lower,[.22,-.35,side*.26]),
          add(lower,[.92,-.8+j*.14,side*.45]),add(lower,[1.49-j*.11,-.68+j*.13,side*(.75-j*.1)]),.059,'ribbon');
      }
      // Eye, glint, and a flick of the whisker.
      const eye=body(.115,sideAngle(.13),1.02);
      const f=frame(.115),v=mul(f.side,side);
      dot('gold',eye,.151);
      const pupil=add(eye,v,.054);
      dot('carbon',pupil,.123);dot('pearl',add(add(add(pupil,f.up,.054),v,.098),f.f,-.026),.034);
      const lip=body(.006,sideAngle(-.25));
      sweep('poppy',lip,add(lip,[-.35,-.35,side*.29]),add(lip,[.2,-.73,side*.47]),add(lip,[.71,-.44,side*.75]),t=>.002+.029*(1-t));
    }
    const nose=frame(0);
    loop('lacquer',add(nose.p,nose.f,-.018),mul(nose.side,.16),mul(nose.up,.108),.035,32);
    for(let i=0;i<7;i++){
      const t=i/7;
      const a=body(.3+.26*t,PI*.5,.93),b=body(.74+.2*t,PI*.5,1.15);
      sweep(i===0?'gold':i%2?'flame':'poppy',a,add(a,[.04,.75-t*.4,-.05]),
        add(b,[-.74,.78-t*.48,.14]),b,.064,'ribbon');
    }
    // Split tail. The two lobes turn through different planes.
    const root=path(.975);
    for(let i=0;i<14;i++){
      const u=i/13;
      const a=add(root,[.58,.01+u*.47,.18-u*.38]);
      const b=add(root,[1.12-.91*u,.61+2.34*u,1.84-2.23*u]);
      const c=add(root,[2.7-.49*u-.45*sin(u*PI),.02+2.8*u,.87-1.41*u]);
      const ink=i===1||i===9?'bone':i===0||i===13?'gold':i%3===1?'flame':i%3===0?'poppy':'lacquer';
      sweep(ink,root,a,b,c,t=>.005+(.075+.046*sin(PI*u))*sin(t*PI)**.7,'ribbon',59);
    }
    for(let i=0;i<9;i++){
      const u=i/8;
      sweep(i===0?'gold':i===6?'bone':i%3?'flame':'poppy',root,
        add(root,[.94,-.53+.52*u,-.05+u*.38]),
        add(root,[1.43,-1.37+1.19*u,1.28+.7*u]),add(root,[2.61-.66*u,-1.12+1.05*u,1.57-.36*u]),.084,'ribbon',55);
    }
    // Suspended bubbles and two open brush arcs give a cue to the waterline.
    for(const [x,y,z,r] of [[-3.19,.46,1.18,.092],[-3.38,.83,.98,.053],[-3.15,1.19,.67,.14],[1.57,1.73,-1.08,.071],[1.89,1.92,-1.21,.045]]){
      loop('sea',[x,y,z],[r,0,.25*r],[0,r,0],.014,28);
    }
    for(const [start,end,rad,y,w] of [[.58,3.32,3.56,-1.85,.032],[3.5,6.06,3.08,-1.93,.048],[1.63,3.93,3.91,-2.01,.012]]){
      trace('sea',t=>{const a=mix(start,end,t);return [.07+rad*cos(a),y+.052*sin(a*3),rad*.75*sin(a)]},
        t=>.002+w*sin(t*PI),'ink',76);
    }
    return strokes;
  }

  function lamp(){
    const {trace,loop,strokes}=book();
    for(const k of [1,-1]){
      for(const offset of [0,PI/8]){
        trace(k>0?'sea':'gold',t=>{
          const a=offset+k*2.68*(t-.5),r=.96+1.06*sin(t*PI)+.42*sin(t*tau)+.096*k;
          return [r*cos(a),4.72*(t-.5),r*sin(a)];
        },t=>.045+.033*sin(PI*t),'wire',82,8);
      }
    }
    for(const y of [2.36,-2.36]){
      loop('carbon',[0,y,0],[.96,0,0],[0,0,.96],.135,86);
      loop('gold',[0,y+.03,0],[1.095,0,0],[0,0,1.095],.022,86);
    }
    return strokes;
  }

  function knot(){
    const {trace,strokes}=book();
    for(let i=0;i<9;i++){
      const d=i*.105-.42;
      trace(i<2?'tide':i===2?'pearl':i===7?'gold':'flame',t=>{
        const a=t*tau,r=1.85+.96*cos(3*a)+d;
        return [r*cos(2*a),r*sin(2*a),1.34*sin(3*a)+d*.7];
      },i===7?.033:.056,'wire',232);
    }
    return strokes;
  }
  const studies={
    koi:{name:'Koi',make:koi,yaw:-.06,pitch:.25},
    lamp:{name:'Woven light',make:lamp,yaw:.4,pitch:.32},
    knot:{name:'Trefoil',make:knot,yaw:-.6,pitch:.41}
  };
  if(typeof window!=='undefined')window.studies=studies;
})();
