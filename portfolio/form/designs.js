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

  // Each operation owns one visible piece. Local cameras keep the small
  // fittings traceable without asking the visitor to pan or pinch to zoom.
  function lamp(adjust=[]){
    const {tube,ring,line,step,bead}=parts(),steps=[];
    const x=i=>offset(adjust[i-1],'dx'),y=i=>offset(adjust[i-1],'dy');
    const shot=(aim,span,yaw,pitch)=>({aim,span,yaw,pitch});
    const addPart=(chapter,title,hint,fn,view,grow=null)=>{
      steps.push({...step(title,hint,fn),chapter,view,grow});
    };
    const front=(point,r,u=X,v=Z)=>t=>circle(point,u,v,r)(.5-.5*t);
    const base=[-1.08,-2.06,.14],size=1.14+.1*x(1)-.075*y(1);
    const foot=h=>add(base,Y,h),lift=.04*y(2);
    const joint=add(foot(.28+lift),[-.34,0,-.26]);
    const baseView=shot(foot(.11),size*2.74,.02,.55);
    tube('carbon',foot(-.055),foot(.05),size*.935);
    ring('carbon',foot(0),size*.947,.047);
    addPart('Base','Draw the bottom edge','Drag the orange dot along the curve.',
      front(foot(0),size*.947),baseView);

    tube('lacquer',foot(.052),foot(.194+lift),t=>size*(.984-.105*t*t));
    ring('lacquer',foot(.073),size*.94,.072);
    line('lacquer',t=>foot(.17+lift+.073*t),t=>size*(.9-.77*t**2),'wire',20);
    ring('lacquer',foot(.176+lift),size*.81,.04);
    addPart('Base','Cap the base','Follow the top curve to cap the base.',
      front(foot(.176+lift),size*.81),baseView);

    const band=foot(.028+.009*y(3));
    ring('gold',band,size*.99,.025+.005*x(3));
    addPart('Base','Add a gold stripe','Follow the bottom edge from side to side.',
      front(band,size*.99),shot(foot(.09),size*2.76,.02,.22));

    const knob=add(foot(.215+lift),[.39+.05*x(4),0,.49+.034*y(4)]);
    const switchView=shot(add(knob,Y,.084),.78,.24,.64);
    tube('carbon',knob,add(knob,Y,.077),.146);
    addPart('Switch','Mark the switch','Trace the small circle on the base.',
      t=>circle(add(knob,Y,.077),X,Z,.146)(.66-.83*t),switchView);
    const dial=.11+.015*x(5),high=.17+.027*y(5);
    tube('gold',add(knob,Y,.077),add(knob,Y,high),dial);
    ring('gold',add(knob,Y,high-.021),dial*.94,.013);
    tube('carbon',add(knob,[-.02,high+.002,.018]),add(knob,[-.068,high+.002,.057]),.009);
    addPart('Switch','Draw the brass dial','Trace the top of the switch.',
      front(add(knob,Y,high),dial),switchView);

    const post=.34+.06*y(6);
    tube('carbon',add(joint,Y,-.11),add(joint,Y,.105),.239+.022*x(6));
    ring('gold',add(joint,Y,.059),.222+.021*x(6),.024);
    tube('gold',joint,add(joint,Y,post),t=>mix(.157,.106,t));
    ring('carbon',add(joint,Y,post-.035),.11,.016);
    ring('gold',add(joint,Y,post),.095,.02);
    addPart('Arm','Add the arm support','Draw a short line up from the base.',
      t=>add(joint,Y,-.065+(post+.065)*t),shot(add(joint,Y,.135),1.14,.14,.25),2);

    const bend=.57*x(7),rise=.27*y(7);
    const pivot=[.675+bend,1.84+rise,-.3];
    const up=unit([-.34,.88,-.46]),across=unit(cross(up,Z)),toward=cross(across,up);
    const crown=add(pivot,up,-.29-.039*y(10));
    const apex=[-1.43+bend,2.38+rise,-.12];
    const lower=bezier(joint,add(joint,Y,1.6),[-2.12+bend,1.71+rise,-.12],apex);
    const upper=bezier(apex,add(apex,[.47,.46,0]),add(pivot,up,1.04),pivot);
    const arch=t=>t<.6?lower(t/.6):upper((t-.6)/.4);
    line('graphite',arch,.076,'wire',104);
    addPart('Arm','Bend the arm','Follow the long curve. You can lift and continue.',
      t=>arch(.044+.956*t),shot([-.77,.22,0],4.63,.02,.17),0);

    const hinge=.177+.018*x(8);
    bead('graphite',pivot,hinge);
    const hingeView=shot(pivot,.96,.96,.26);
    addPart('Arm','Round the hinge','Curve around the tip of the arm.',
      t=>add(add(pivot,across,hinge*cos(PI*(1-t))),up,-hinge*sin(PI*t)),
      shot(pivot,.93,.11,.21));
    const pin=.083+.012*y(9);
    for(const sign of [1,-1]){
      tube('gold',add(pivot,across,.126*sign),add(pivot,across,(hinge+.035)*sign),pin);
    }
    addPart('Arm','Pin the hinge','Trace the little brass pin on the side.',
      t=>circle(add(pivot,across,hinge+.035),up,toward,pin)(.74-.73*t),hingeView);

    const radius=1.19+.18*x(11),depth=1.21-.12*y(11);
    const height=t=>add(crown,up,-depth*t);
    const edge=t=>radius*(.21+.79*pow(sin(t*PI*.5),.66));
    const shell=(t,a)=>circle(height(t),across,toward,edge(t))(a);
    tube('gold',pivot,crown,.128);
    ring('carbon',add(pivot,up,-.12),.13,.015,across,toward);
    tube('graphite',add(crown,up,.06),height(.039),.283+.02*x(10));
    ring('gold',add(crown,up,.055),.262+.02*x(10),.022,across,toward);
    addPart('Shade','Fit the shade holder','Draw down from the hinge.',
      t=>add(pivot,up,-.08-t*.28),shot(add(pivot,up,-.19),1.11,.26,.44),0);

    const shadeView=shot(height(.55),radius*2.71,.03,.6);
    line('lacquer',t=>height(.012+.98*t),t=>edge(.012+.98*t)*.961,'wire',38);
    ring('lacquer',height(.993),radius,.055,across,toward);
    addPart('Shade','Shape the shade','Trace one side to form a smooth dome.',
      t=>shell(t,.022),shadeView,0);

    // The first ridge and the copies are separate actions. Sort by the
    // visible sweep direction so the copies grow under the moving finger.
    const ribWidth=.041+.006*x(12);
    const rib=(i,n)=>line('lacquer',t=>shell(t,.25+i/n),t=>edge(t)*ribWidth,'wire',34);
    rib(0,84);
    addPart('Shade','Draw one ridge','Pull one line from the top to the rim.',
      t=>shell(t,.25),shadeView,0);
    const count=84+2*Math.round(5*y(13));
    const order=Array.from({length:count-1},(_,i)=>i+1).sort((a,b)=>shell(.72,.25+a/count)[0]-shell(.72,.25+b/count)[0]);
    for(const i of order)rib(i,count);
    addPart('Shade','Repeat your ridge','Sweep across to copy it around the shade.',
      t=>shell(.72,.5-.5*t),shadeView,'repeat');

    const lip=height(.991);
    ring('gold',lip,radius+.044,.024+.006*y(14),across,toward);
    addPart('Shade','Trim the rim','Run a gold line along the open edge.',
      front(lip,radius+.044,across,toward),shot(height(.84),radius*2.75,.19,.05));

    line('bone',t=>height(.987+.066*t),t=>radius*(.965-.61*t*t),'wire',14);
    ring('gold',height(1.017),radius*(.95+.012*x(15)),.024,across,toward);
    addPart('Light','Cover the opening','Trace inside the rim for the white cover.',
      t=>circle(height(1.017),across,toward,radius*.95)(.6-.7*t),
      shot(height(.98),radius*2.78,.55,-.32));
    const bulb=.412+.05*x(16),drop=.255-.05*y(16);
    line('pearl',t=>height(1.036+drop*t),t=>bulb*sqrt(max(.0001,1-t*t)),'ink',22);
    addPart('Light','Draw the bulb','Curve underneath to finish your lamp.',
      t=>add(height(1.036+drop*sin(t*PI)),across,-bulb*cos(t*PI)),
      shot(height(1.16),1.87,.35,.08));
    return steps;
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
      ['lacquer'],['lacquer','sea','graphite','jade'],16),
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
