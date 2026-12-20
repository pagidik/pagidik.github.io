/* Each step supplies a path to trace and a group of ordinary Loftbrush
   strokes. The projected path, the preview and the GLB share this geometry. */
'use strict';
(() => {
  const {add,mul,between,cross,unit,mix,tau}=window.Curves;
  const {sin,cos,PI,pow,sqrt,max}=Math;
  const Y=[0,1,0], X=[1,0,0], Z=[0,0,1];
  const path=(fn,n=48)=>Array.from({length:n+1},(_,i)=>fn(i/n));
  const bezier=(a,b,c,d)=>t=>{
    const bc=between(b,c,t);
    return between(between(between(a,b,t),bc,t),between(bc,between(c,d,t),t),t);
  };
  const taper=(w,p=.65)=>t=>w*(.025+.975*max(0,sin(PI*t))**p);
  const circle=(p,u,v,r)=>t=>add(add(p,u,r*cos(t*tau)),v,r*sin(t*tau));
  const offset=(s,k)=>s?.[k]||0;
  function parts(){
    const strokes=[];
    function line(ink,fn,radius,style='wire',samples=44,repeat=1){
      const points=path(t=>[...fn(t),typeof radius==='function'?radius(t):radius],samples);
      strokes.push({ink,points,style,repeat});
    }
    function tube(ink,a,b,radius,n=9){
      line(ink,t=>between(a,b,t),radius,'wire',n);
    }
    function ring(ink,p,radius,thick,u=X,v=Z){
      line(ink,circle(p,u,v,radius),thick,'wire',radius>.6?80:36);
    }
    function bead(ink,center,radius){
      line(ink,t=>add(center,Y,(2*t-1)*radius),
        t=>radius*sqrt(max(.0001,4*t*(1-t))),'ink',22);
    }
    function step(title,hint,fn){
      return {title,hint,line:path(fn,84),strokes:strokes.splice(0)};
    }
    return {line,tube,ring,bead,step};
  }

  // A weighted foot, a single bent arm and an angled shade with a rolled lip.
  function lamp(adjust=[]){
    const {tube,ring,line,step,bead}=parts();
    const base=[-1.08,-2.06,.14],size=1.14+.13*offset(adjust[0],'dx')-.1*offset(adjust[0],'dy');
    const foot=y=>add(base,Y,y);
    const joint=[-1.42,-1.78,-.12];
    tube('carbon',foot(-.055),foot(.05),size*.935);
    ring('carbon',foot(0),size*.947,.047);
    tube('lacquer',foot(.052),foot(.194),t=>size*(.984-.105*t*t));
    ring('lacquer',foot(.073),size*.94,.072);
    ring('gold',foot(.03),size*.982,.014);
    line('lacquer',t=>foot(.17+.073*t),t=>size*(.9-.77*t**2),'wire',20);
    ring('lacquer',foot(.176),size*.81,.04);
    tube('carbon',add(joint,Y,-.07),add(joint,Y,.105),.239);
    ring('gold',add(joint,Y,.059),.222,.024);
    const knob=add(foot(.247),[.39,0,.49]);
    tube('carbon',knob,add(knob,Y,.045),.135);
    tube('gold',add(knob,Y,.045),add(knob,Y,.14),.108);
    ring('gold',add(knob,Y,.114),.1,.013);
    tube('carbon',add(knob,[-.02,.142,.018]),add(knob,[-.068,.142,.057]),.009);
    const baseStep=step('Trace the base','One arc makes the round foot.',
      t=>circle(foot(.075),X,Z,size)(.5-.5*t));

    const bend=.57*offset(adjust[1],'dx'),rise=.27*offset(adjust[1],'dy');
    const pivot=[.675+bend,1.84+rise,-.3];
    const up=unit([-.34,.88,-.46]),across=unit(cross(up,Z)),toward=cross(across,up);
    const crown=add(pivot,up,-.29);
    const apex=[-1.43+bend,2.38+rise,-.12];
    const lower=bezier(joint,add(joint,Y,1.6),[-2.12+bend,1.71+rise,-.12],apex);
    const upper=bezier(apex,add(apex,[.47,.46,0]),add(pivot,up,1.04),pivot);
    const arch=t=>t<.6?lower(t/.6):upper((t-.6)/.4);
    line('graphite',arch,.076,'wire',104);
    tube('gold',joint,add(joint,Y,.34),t=>mix(.157,.106,t));
    ring('carbon',add(joint,Y,.305),.11,.016);
    ring('gold',add(joint,Y,.34),.095,.02);
    tube('gold',pivot,crown,.128);
    ring('carbon',add(pivot,up,-.12),.13,.015,across,toward);
    bead('graphite',pivot,.177);
    for(const sign of [-1,1]){
      tube('gold',add(pivot,across,.126*sign),add(pivot,across,.201*sign),.083);
    }
    const armStep=step('Bend the arm','Your curve sets how far the lamp reaches.',arch);

    const radius=1.19+.18*offset(adjust[2],'dx'),depth=1.21-.12*offset(adjust[2],'dy');
    const height=t=>add(crown,up,-depth*t);
    const edge=t=>radius*(.21+.79*pow(sin(t*PI*.5),.66));
    const shell=(t,a)=>circle(height(t),across,toward,edge(t))(a);
    // Closely spaced enamel ribs follow the same profile as the traced rim.
    line('lacquer',t=>height(.012+.98*t),t=>edge(.012+.98*t)*.961,'wire',38);
    for(let i=0;i<84;i++){
      line('lacquer',t=>shell(t,i/84),t=>edge(t)*.041,'wire',34);
    }
    ring('lacquer',height(.993),radius,.055,across,toward);
    ring('gold',height(.991),radius+.044,.016,across,toward);
    tube('graphite',add(crown,up,.06),height(.039),.283);
    ring('gold',add(crown,up,.055),.262,.022,across,toward);
    line('bone',t=>height(.987+.066*t),t=>radius*(.965-.61*t*t),'wire',14);
    ring('gold',height(1.017),radius*.95,.024,across,toward);
    line('pearl',t=>height(1.036+.255*t),t=>.412*sqrt(max(.0001,1-t*t)),'ink',22);
    const shade=step('Shape the shade','The curve sets the flare of the shade.',t=>shell(t,.025));
    return [baseStep,armStep,shade];
  }

  // Spin a profile into a hollow, fluted vessel. Three stems carry fans
  // of individual tapered ginkgo veins, curved out of the drawing plane.
  function vase(adjust=[]){
    const {tube,ring,line,step}=parts();
    const swell=.138*offset(adjust[0],'dx');
    const bottom=-2.92,lip=-.12;
    const profile=t=>.48+.57*pow(sin(PI*(t**.76)),1.4)+swell*sin(PI*t)
      +.1*cos(t*tau)-.154*t;
    const flute=(t,a)=>[profile(t)*cos(a),mix(bottom,lip,t),profile(t)*sin(a)];
    for(let i=0;i<56;i++){
      const phi=i*tau/56;
      line('sea',t=>flute(t,phi-.94*t),t=>.017+profile(t)*.048,'wire',48);
    }
    tube('graphite',[0,bottom-.06,0],[0,bottom+.014,0],.6);
    ring('gold',[0,bottom+.04,0],.604,.026);
    ring('sea',[0,lip-.065,0],.45,.054);
    ring('gold',[0,lip,0],.427,.052);
    ring('gold',[0,lip-.155,0],.468,.018);
    const pot=step('Shape the vase','One side spins into a fluted vase.',t=>flute(t,.1));
    const bend=.39*offset(adjust[1],'dx'),reach=.34*offset(adjust[1],'dy');
    const fanSize=1+.15*offset(adjust[2],'dx')+.08*offset(adjust[2],'dy');
    const branches=[
      [[.75+bend,1.79+reach,-.14],[.38,.94,-.02],1.1*fanSize],
      [[-1.15+bend*.6,1.1+reach*.48,.12],[-.55,.82,.05],.94*fanSize],
      [[.02+bend*.65,.63+reach*.22,.64],[.25,.82,.37],.75*fanSize]
    ];
    const stems=branches.map(([p,d],i)=>{
      const x=[.15,-.13,0][i],z=[-.11,-.05,.17][i];
      const branch=bezier([x,-.42,z],[x,.38,z],add(p,d,-.54),p);
      line('gold',branch,t=>.029-.01*t);
      return branch;
    });
    const stem=step('Sweep up a stem','Bend the stem to arrange the sprig.',t=>stems[0](.13+.87*t));
    let guide;
    branches.forEach(([p,d,r],i)=>{
      const up=unit(d),u=unit(cross(up,Z)),v=cross(u,up);
      const leaf=(t,a,smooth=false)=>{
        const width=1.09*a,tuck=.18*max(0,1-Math.abs(a)/.09);
        const l=r*t*(smooth?1:1-tuck+.031*sin(18*a)+.017*cos(25*a));
        return add(add(add(p,u,l*sin(width)*(.64+.36*t)),up,l*cos(width)),
          v,r*(.28*t*t*a*a+.116*t*sin(5*a)+.086*sin(PI*t)+.085*a));
      };
      for(let j=0;j<39;j++){
        const a=j/19-1;
        line(i===2?'jade':'gold',t=>leaf(t,a),
          t=>r*(.004+.032*t**.82)*(1-.34*t**25),'ink',24);
      }
      if(i===0)guide=t=>leaf(1,t*2-1,true);
    });
    const fan=step('Fan out the leaves','Sweep across the top of one ginkgo leaf.',guide);
    return [pot,stem,fan];
  }

  function flower(adjust=[]){
    const {line,step,bead}=parts(),a=adjust[0];
    const bend=offset(a,'dx')*.23,lift=offset(a,'dy');
    const petal=bezier([-.43,.04,-.32],[-1.44+bend,1.23,-3.82],
      [1.57+bend,1.32,-3.92],[.43,.04,-.32]);
    const edge=t=>{
      const p=petal(t);
      p[0]+=bend*sin(t*PI);
      p[1]=(p[1]+.24*sin(t*tau)+.39*sin(PI*t)**3)*(1+lift*.72);
      p[2]*=1-lift*.19;
      return p;
    };
    // Strands curl up at the rim and dip toward the center of each petal.
    for(let j=0;j<8;j++){
      const u=j/7;
      line(j===7?'flame':'orchid',t=>{
        const [x,y,z]=edge(t);
        return [x*(1.04-u*.79),y*(1-.34*u)+.22*(1-u)**3,z*(1-u*.14)];
      },taper(j===7?.062:.12),'ink',62,8);
    }
    line('gold',t=>[.035*sin(PI*t),.06+.91*t*t*(1+lift*.72),-.27-1.9*t*(1-lift*.19)],taper(.052),'ink',36,8);
    line('gold',t=>[.17+.15*sin(t*1.65),.19+.4*t,-.14-.31*t],t=>.04+.068*t**4,'ink',28,8);
    bead('gold',[0,.24,0],.395);
    return [step('Trace one petal','Loftbrush repeats it eight times.',edge)];
  }

  // Keep the same koi as the portfolio. The four selections correspond to
  // the body, the two sets of fins, the split tail and the waterline.
  function koi(adjust=[]){
    const all=window.studies.koi.make();
    const bend=offset(adjust[0],'dy')*.19;
    const tail=offset(adjust[2],'dy')*.42,reach=offset(adjust[2],'dx')*.28;
    const fin=offset(adjust[1],'dy')*.37,water=offset(adjust[3],'dy')*.22;
    all.forEach((stroke,i)=>{
      for(const p of stroke.points){
        const t=window.Curves.clamp((p[0]+2.64)/3.84,0,1);
        if(i<=101)p[1]+=bend*sin(PI*t);
        if((i>=29&&i<=40)||(i>=55&&i<=66))p[1]+=fin*max(0,-p[1])*.63;
        if(i>=79&&i<=101){
          const u=max(0,p[0]-1.2)/2.7;
          p[0]+=reach*u;p[1]+=tail*u;
        }
        if(i>=107)p[1]+=water;
      }
    });
    const group=(title,hint,lineIndex,ranges)=>{
      const line=all[lineIndex].points.map(p=>p.slice(0,3));
      const strokes=ranges.flatMap(([start,end])=>all.slice(start,end+1));
      return {title,hint,line,strokes};
    };
    return [
      group('Curve the body','Draw from the nose to the tail.',0,[[0,28],[41,54],[67,71]]),
      group('Sweep out a fin','One sweep draws the fins on both sides.',29,[[29,40],[55,66],[72,78]]),
      group('Flick the tail up','A longer flick opens the tail fan.',92,[[79,101]]),
      group('Add a ripple','Follow the waterline under the koi.',107,[[102,109]])
    ];
  }

  // Recolor only the accent inks. Edges, fasteners and highlights stay put.
  const colors={
    lacquer:['Cherry',['lacquer','poppy','flame']],
    sea:['Teal',['sea','jade','tide']],
    tide:['Ocean',['tide','sea','tide']],
    orchid:['Orchid',['orchid','orchid','flame']],
    jade:['Jade',['jade','sea','jade']],
    gold:['Amber',['gold','flame','gold']],
    graphite:['Midnight',['graphite','carbon','graphite']]
  };
  function design(model,accents,options,count=3){
    const choices=options.map(ink=>({ink,label:colors[ink][0]}));
    return {...model,choices,count,make(adjust,finish=0){
      const steps=model.make(adjust);
      if(finish){
        const tones=colors[choices[finish].ink][1];
        for(const {strokes} of steps)for(const s of strokes){
          const slot=accents.indexOf(s.ink);
          if(slot!==-1)s.ink=tones[slot];
        }
      }
      return steps;
    }};
  }
  const designs={
    lamp:design({name:'Arc lamp',from:[.02,.21],to:[.51,.18],make:lamp},
      ['lacquer'],['lacquer','sea','graphite','jade']),
    flower:design({name:'Flower',from:[0,PI/2],to:[.49,1.04],make:flower},
      ['orchid','flame'],['orchid','lacquer','tide','gold'],1),
    butterfly:design(window.butterflyGuide,['tide','sea'],['tide','lacquer','jade','orchid']),
    chair:design(window.chairGuide,['sea'],['sea','lacquer','jade','graphite']),
    vase:design({name:'Ginkgo vase',from:[.1,.13],to:[-.44,.21],make:vase},
      ['sea'],['sea','lacquer','graphite','jade']),
    koi:design({name:'Koi',from:[-.06,.25],to:[-.31,.28],make:koi},
      ['lacquer','poppy','flame'],['lacquer','tide','graphite','orchid'],4)
  };
  window.formDesigns=designs;
})();
