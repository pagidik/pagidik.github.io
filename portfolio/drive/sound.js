/* Engine firing pulses, rolling air and tyre noise, synthesized locally.
   Nothing is initialized until the driver explicitly enables sound. */
'use strict';
const DriveSound=(()=>{
 const ratios=[19,30,41,52,63,78];
 const gear=speed=>1+ratios.findIndex(v=>Math.min(speed,77)<v);
 function build(ctx){
   const gain=(value=0)=>{
     const node=ctx.createGain();node.gain.value=value;return node;
   };
   const filter=(kind,hz,q)=>{
     const f=ctx.createBiquadFilter();f.type=kind;
     f.frequency.value=hz;f.Q.value=q;return f;
   };
   const master=gain(.48),exhaust=gain(),air=gain(),rubber=gain(),kerb=gain();
   const intake=filter('lowpass',430,.72);
   master.connect(ctx.destination);
   exhaust.connect(intake);
   // A bank of uneven cross-plane firing pulses. Synthesize 64 revolutions
   // once at 3,600 rpm. Engine speed controls playback, with the exhaust
   // resonances kept at fixed frequencies by the downstream filters.
   let seed=747,previous=0,changed=-1;
   function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
   const hz=ctx.sampleRate;
   const loop=ctx.createBuffer(1,Math.round(hz*64/60),hz);
   const mix=loop.getChannelData(0);
   const levels=[1,.39,.75,.92,.33,.87,.29,.45];
   for(let pulse=0;pulse<256;pulse++){
     const start=Math.round((pulse+.064*random())*mix.length/256)+mix.length;
     const amp=levels[pulse%8]*(.94+.18*random());
     const pitch=1+.08*random();
     for(let j=0;j<hz*.018;j++){
       const t=j/hz,phase=t*6.283185*pitch;
       const thump=Math.exp(-t*250)*Math.sin(phase*131);
       const crack=Math.exp(-t*620)*(.57*Math.sin(phase*555)+.41*random());
       mix[(start+j)%mix.length]+=amp*(thump+crack);
     }
   }
   const block=ctx.createBufferSource();
   block.buffer=loop;block.loop=true;
   block.connect(filter('highpass',42,.78)).connect(exhaust);block.start();
   const bass=filter('peaking',112,1.65);
   bass.gain.value=5;
   intake.connect(bass).connect(master);
   // One deterministic loop feeds several bands. Changes follow wheel speed
   // and loss of grip, rather than a repeating recording of a race.
   const noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*2.3),ctx.sampleRate);
   const data=noise.getChannelData(0);
   for(let i=0;i<data.length;i++)data[i]=random();
   const source=ctx.createBufferSource();source.buffer=noise;source.loop=true;
   const rush=filter('lowpass',700,.6),squeal=filter('bandpass',1550,4);
   source.connect(rush).connect(air).connect(master);
   source.connect(squeal).connect(rubber).connect(master);
   source.connect(filter('lowpass',280,1.5)).connect(kerb).connect(master);
   source.start();
   const level=(param,value,t,tau=.055)=>param.setTargetAtTime(value,t,tau);
   function update(race,t=ctx.currentTime){
     const car=race.you,v=car.speed,load=car.braking?.27:race.firing?1:.72;
     const g=gear(v);
     if(previous&&g!==previous)changed=t;
     previous=g;
     const cut=t-changed<.095;
     const rpm=950+6050*v/ratios[g-1]+load*125;
     level(block.playbackRate,rpm/3600,t,.032);
     level(intake.frequency,320+load*830+v*6,t);
     level(exhaust.gain,(.21+load*.23)*(cut?.29:1),t,.018);
     level(rush.frequency,270+v*11+race.wind*550,t);
     level(air.gain,.052+v*.002+race.wind*.14+(cut?.13:0),t,.026);
     level(squeal.frequency,940+v*14+car.slip*260,t);
     level(rubber.gain,car.slip*.38+race.skid*.056,t,.029);
     level(kerb.gain,Math.min(1,race.bump/.75+race.scrape/.42)*.43,t,.012);
   }
   function silence(t=ctx.currentTime){
     for(const node of [exhaust,air,rubber,kerb])level(node.gain,0,t,.012);
   }
   return {update,silence};
 }
 return {build,gear};
})();
