'use strict';
// The portfolio's miniature is built from primitives. All dimensions are in scene units.
window.makeCafe=canvas=>{
 const T=window.Room3D,pi=Math.PI;
 const context=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
 if(!context)return null;
 const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-6,6,4,-4,.1,110);
 const sky=new T.HemisphereLight(0xfff7de,0xf6d4b0,1.76);
 const sun=new T.DirectionalLight(0xffebc7,2.36);
 sun.position.set(-5.6,10,6);sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
 Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.5,far:30});
 sun.shadow.bias=-.00024;sun.shadow.normalBias=.014;sun.shadow.radius=3;
 const rim=new T.DirectionalLight(0xfff1be,.7);rim.position.set(3,4,-7);
 scene.add(sky,sun,rim);
 let seed=12345;const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
 const common=new T.Group(),garden=new T.Group(),seats=new T.Group(),festival=new T.Group(),repair=new T.Group();
 const stages=[common,garden,seats,festival,repair];stages.forEach(g=>scene.add(g));
 const materials=new Map(),geometries=new Map();
 const geo=(id,fn)=>{if(!geometries.has(id))geometries.set(id,fn());return geometries.get(id)};
 function mat(c){
   if(c?.isMaterial)return c;
   if(!materials.has(c))materials.set(c,new T.MeshLambertMaterial({color:c}));
   return materials.get(c);
 }
 const glass=new T.MeshStandardMaterial({color:0x437476,emissive:0xffad4a,emissiveIntensity:0,roughness:.35});
 const bulb=new T.MeshBasicMaterial({color:0xffefa2});
 const gold=0xf6b349,cream=0xffe6bb,wood=0x743c20,teak=0xb86436,red=0xd94421,dark=0x194f40,teal=0x206a59,ink=0x243938;
 function put(group,obj,x,y,z){group.add(obj);obj.position.set(x,y,z);return obj}
 function shape(g,geometry,color,x,y,z){
    const obj=new T.Mesh(geometry,mat(color));obj.castShadow=true;obj.receiveShadow=true;return put(g,obj,x,y,z);
 }
 function box(g,x,y,z,w,h,d,c,r=0){
    const mesh=shape(g,geo('b'+r,()=>r?new T.RoundedBoxGeometry(1,1,1,1,r):new T.BoxGeometry(1,1,1)),c,x,y,z);
    mesh.scale.set(w,h,d);return mesh;
 }
 function cyl(g,x,y,z,r,h,color,bottom=1,n=16){
    const m=shape(g,geo('c'+bottom+'/'+n,()=>new T.CylinderGeometry(1,bottom,1,n)),color,x,y,z);
    m.scale.set(r,h,r);return m;
 }
 function ball(g,x,y,z,r,c,sx=1,sy=1,sz=1,smooth=false){
    const m=shape(g,geo('ball'+smooth,()=>smooth?new T.SphereGeometry(1,12,9):new T.DodecahedronGeometry(1,0)),c,x,y,z);
    m.scale.set(r*sx,r*sy,r*sz);return m;
 }
 function stick(g,p1,p2,r,c){
    const start=new T.Vector3(...p1),end=new T.Vector3(...p2);
    const dir=end.clone().sub(start),mid=start.clone().lerp(end,.5);
    const m=cyl(g,mid.x,mid.y,mid.z,r,dir.length(),c,1,8);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());return m;
 }
 function placard(g,x,y,z,w,h,label,color,bg){
   const panel=document.createElement('canvas');panel.width=768;panel.height=Math.round(768*h/w);
   const ctx=panel.getContext('2d');
   ctx.fillStyle=bg;ctx.fillRect(0,0,panel.width,panel.height);
   ctx.strokeStyle=color;ctx.lineWidth=5;ctx.strokeRect(14,14,panel.width-28,panel.height-28);
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
   ctx.font='bold '+Math.floor(panel.height*.66)+'px Georgia,serif';
   ctx.fillText(label,384,panel.height*.55,680);
   const tx=new T.CanvasTexture(panel);tx.colorSpace=T.SRGBColorSpace;
   const sign=shape(g,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tx}),x,y,z);
   sign.castShadow=false;return sign;
 }
 function point(g,x,y,z,power,range){
    let o=put(g,new T.PointLight(0xffad45,power,range,1.7),x,y,z);
    o.userData.brightness=power;return o;
 }
 const lights=[],glows=[];
 const bloom=document.createElement('canvas');bloom.width=bloom.height=96;
 const paint=bloom.getContext('2d'),halo=paint.createRadialGradient(48,48,0,48,48,48);
 halo.addColorStop(0,'#fff7b6b3');halo.addColorStop(.23,'#ffcb597a');halo.addColorStop(.57,'#ffac2d29');halo.addColorStop(1,'#ff892100');
 paint.fillStyle=halo;paint.fillRect(0,0,96,96);
 const gleam=new T.CanvasTexture(bloom);gleam.colorSpace=T.SRGBColorSpace;
 const glowMat=new T.MeshBasicMaterial({map:gleam,transparent:true,depthWrite:false});
 function glow(x,y,z,r){
    const obj=put(festival,new T.Mesh(geo('halo',()=>new T.PlaneGeometry(1,1)),glowMat),x,y,z);
    obj.scale.setScalar(r);glows.push(obj);
 }
 const foot=new T.Mesh(new T.PlaneGeometry(80,80),new T.ShadowMaterial({color:0x41395d,opacity:.21}));
 foot.rotation.x=-pi/2;foot.position.y=-.76;foot.receiveShadow=true;scene.add(foot);
 // Carved island, stone steps and the garden wall.
 box(common,0,-.44,0,9.7,.58,7.72,0xb87044,.115);
 box(common,0,-.16,0,9.76,.34,7.8,0x86b949,.105);
 box(common,0,-.31,0,9.79,.13,7.68,0x618f35,.1);
 box(common,-.12,.018,1.41,7.46,.08,3.26,0xd59d63,.09);
 const stones=[0xf5d496,0xf1c488,0xedbd83,0xf4ce99,0xe6b47d];
 for(let row=0;row<6;row++)for(let i=0;i<10;i++){
    const x=(i-4.5)*.72-.1,z=.18+row*.50;
    box(common,x,.071,z,.703,.083,.486,stones[Math.floor(rand()*5)],.073);
 }
 for(const z of [3.18,3.61]){
    box(common,.75,.054,z,1.58,.13,.385,0xf6d7a4,.09);
 }
 for(let i=0;i<23;i++){
   const x=i*.395-4.38;
   if(x>.05&&x<1.62)continue;
   box(common,x,.13,3.58,.384,.27,.40,i%3===1?0xe29662:0xc77546,.09);
 }
 // Painted bakery with fluted roof and a chimney.
 const shop=put(common,new T.Group(),-.58,.11,-1.03);
 box(shop,0,1.36,0,5,2.72,2.86,0xffc873,.012);
 box(shop,0,.18,0,5.12,.36,2.91,teal,.015);
 box(shop,0,2.58,0,5.16,.18,3.08,dark);
 for(let side of [-1,1]){
    for(const z of [-1.43,1.43])box(shop,side*2.45,1.35,z,.135,2.73,.17,cream);
    const face=new T.Shape();face.moveTo(-1.45,0);face.lineTo(0,1.22);face.lineTo(1.45,0);face.closePath();
    const gable=shape(shop,new T.ExtrudeGeometry(face,{depth:.10,bevelEnabled:false}),0xffbf5a,side*2.48,2.7,0);
    gable.rotation.y=side*pi/2;
    const vent=cyl(shop,side*2.576,3.02,0,.27,.10,dark);vent.rotation.z=pi/2;
    for(let i=-1;i<=1;i++)box(shop,side*2.63,3.02+i*.105,0,.04,.041,.41,cream);
    const roof=box(shop,0,3.23,side*.87,5.73,.16,2.2,0x9c3720);roof.rotation.x=side*.633;
    for(let i=0;i<27;i++){
      const tile=stick(shop,[-2.77+i*.212,3.99,0],[-2.77+i*.212,2.70,side*1.79],.103,[0xe45827,0xed602e,0xd8431d,0xe65023][i%4]);
      tile.scale.x*=1.13;
    }
    for(let y=1;y<6;y++){
      const seam=box(shop,0,4.044-y*.222,side*.302*y,5.69,.04,.045,0xb13c1d);
      seam.rotation.x=side*.633;
    }
    box(shop,0,2.57,side*1.78,5.85,.16,.14,0x883c22,.022);
 }
 stick(shop,[-2.96,4.015,0],[2.96,4.015,0],.14,0xff7843);
 box(shop,-1.40,3.93,-.54,.5,1.37,.52,0xc46642,.045);
 box(shop,-1.40,4.56,-.54,.66,.17,.7,0xffad75,.055);
 box(shop,-1.4,4.655,-.54,.40,.05,.45,0x623b33);
 for(let i=0;i<3;i++)box(shop,-1.40,4.12+i*.145,-.268,.43,.025,.018,0xf7a071);
 function windowFrame(g,x,y,z,w,h){
   box(g,x,y,z,w+.19,h+.23,.1,cream,.034);
   box(g,x,y,z+.06,w+.055,h+.07,.105,dark,.042);
   box(g,x,y,z+.13,w-.083,h-.095,.036,glass,.054);
   for(let s of [-1,1])box(g,x+s*w*.176,y,z+.168,.052,h,.034,teak);
   box(g,x,y+.12,z+.175,w,.068,.068,wood);
   box(g,x,y-h*.5-.05,z+.10,w+.22,.12,.39,teak,.045);
 }
 windowFrame(shop,-1.03,1.29,1.45,2.27,1.35);
 const sideWall=put(shop,new T.Group(),2.5,0,0);sideWall.rotation.y=pi/2;
 windowFrame(sideWall,0,1.24,.01,1.44,1.19);
 box(shop,1.31,1.12,1.46,1.36,2.26,.13,cream,.02);
 box(shop,1.31,1.075,1.54,1.16,2.15,.1,dark,.028);
 box(shop,1.31,1.10,1.609,1.022,2.01,.05,teal);
 box(shop,1.31,1.44,1.654,.78,.93,.041,glass,.06);
 box(shop,1.31,1.44,1.69,.052,.97,.04,cream);
 box(shop,1.31,1.47,1.69,.78,.058,.045,cream);
 box(shop,1.31,.46,1.67,.78,.54,.05,dark,.045);
 ball(shop,1.71,.89,1.70,.082,gold,1,1,1,true);
 box(shop,1.31,.078,1.84,1.55,.146,.49,0x83523c,.045);
 box(shop,1.31,.158,1.84,1.34,.028,.40,0xc5895b);
 // Striped canvas, window counter, pottery and sign.
 for(let i=0;i<11;i++){
    const x=-2.34+i*.265,c=i%2?0xffefd3:0xf3512d;
    const canopy=box(shop,x,2.24,1.89,.271,.09,1.04,c);canopy.rotation.x=.395;
    box(shop,x,1.995,2.347,.265,.18,.074,c,.06);
    const hem=cyl(shop,x,1.919,2.35,.132,.074,c,1,18);hem.rotation.x=pi/2;
 }
 box(shop,-1.02,.65,1.76,2.67,.13,.52,wood,.035);
 for(let i=0;i<5;i++){
   const x=-1.92+i*.41;
   cyl(shop,x,.793,1.79,.12,.16,i%2?cream:gold,.76);
   cyl(shop,x,.885,1.79,.096,.019,0x723f21);
   ball(shop,x+.105,.812,1.8,.057,cream,1.1,1,.6,true);
 }
 box(shop,.23,2.9,1.935,2.2,.626,.13,wood,.043);
 placard(shop,.23,2.9,2.004,2.13,.56,'MOSS  CAFÉ','#fdf0bd','#184a3a');
 for(const x of [-.57,1.03])box(shop,x,2.68,1.85,.065,.55,.15,wood);
 lights.push(point(shop,-1.04,1.42,2.06,1.1,2.7),point(shop,1.38,1.36,2.09,1.2,2.75),point(shop,3.12,1.2,0,.8,2.6));
 // Trees, hedges, back fence and a path through the grass.
 function tree(x,z,h,autumn=false){
   const g=put(common,new T.Group(),x,0,z);
   cyl(g,0,h*.30,0,.105,h*.6,wood,1.7,8);
   stick(g,[0,h*.31,0],[.5,h*.60,.25],.073,wood);
   const shades=autumn?[0xe98532,0xffb632,0xf3a32c,0xffc638]:[0x468735,0x76ab33,0x609a32,0x99c53b];
   for(let i=0;i<6;i++){
     const a=i*2.4;
     ball(g,Math.cos(a)*.45,h*.69+(i%3)*.13,Math.sin(a)*.42,.655+rand()*.25,shades[i%3],.93,1,.91);
   }
   ball(g,-.1,h*.86,0,.81,shades[3],1.02,1,.96);
 }
 for(const p of [[-3.82,-2.30,4.5],[-3.91,-.53,3.23,true],[3.41,-2.71,3.95],[3.96,-1.02,3.10,true],[1.45,-3.05,3.55]])tree(...p);
 for(let i=0;i<40;i++){
   const x=(i%2?1:-1)*(3.7+rand()*.56),z=rand()*5.4-2.9;
   ball(common,x,.29,z,.35+rand()*.17,[0x3e8236,0x559737,0x87b72d,0x608d25][i%4],1,.9,1);
 }
 for(let i=0;i<18;i++){
    const x=-4.18+i*.49;
    box(common,x,.38,-3.24,.17,.81,.17,teak,.04);
    box(common,x,.79,-3.24,.23,.13,.23,cream,.04);
 }
 box(common,0,.53,-3.24,8.78,.14,.10,wood);
 // Stage one adds flowers along the sidewalk and by the shop windows.
 function bouquet(g,x,y,z,s,index){
    const pot=put(g,new T.Group(),x,y,z);pot.scale.setScalar(s);
    cyl(pot,0,.264,0,.32,.52,index%2?0xcd4f2b:0xeca43c,.7,10);
    cyl(pot,0,.488,0,.352,.11,index%2?0xf7784b:0xffbf51,1,10);
    cyl(pot,0,.543,0,.30,.025,0x64361f);
    for(let k=0;k<6;k++){
      const a=k*1.047;
      const l=ball(pot,.18*Math.cos(a),.692,.18*Math.sin(a),.16,k%2?0x48852d:0x74a536,1,1.38,.84);
      l.rotation.z=-.65*Math.cos(a);
      const col=[0xf3453b,0xffcd31,0xfff9e5,0xf583b9][index%4];
      ball(pot,.195*Math.cos(a),.86+rand()*.11,.21*Math.sin(a),.129,col);
    }
 }
 for(const [i,x] of [-3.21,-2.24,-1.32,-.39,2.13,3.07].entries()){
   if(i%3===0)continue;bouquet(garden,x,.178,3.42,.86,i);
 }
 bouquet(garden,-2.97,.107,.86,1.14,0);bouquet(garden,1.79,.11,1.03,1.02,2);
 bouquet(garden,2.38,.105,-.58,.98,3);bouquet(garden,-.32,.11,1.02,.77,1);
 for(let i=0;i<40;i++){
   const x=(i%2?1:-1)*(3.75+rand()*.44),z=rand()*3.6-.63;
   const h=.72+rand()*.31;
   stick(garden,[x,.25,z],[x,h,z],.014,0x508937);
   ball(garden,x,h,z,.085,[0xffda42,0xff8187,0xfffaf4][i%3]);
 }
 // Stage two adds tables and chairs, along with an illustrated sandwich board.
 function terrace(x,z,turn){
    const g=put(seats,new T.Group(),x,.11,z);g.rotation.y=turn;
    cyl(g,0,.65,0,.52,.092,teak,1,24);cyl(g,0,.68,0,.503,.071,0xed9d4a,1,24);
    cyl(g,0,.32,0,.065,.62,ink);cyl(g,0,.045,0,.268,.084,ink);
    cyl(g,-.11,.798,0,.10,.16,cream,.8);ball(g,-.11,.945,0,.101,0xdf4130);
    cyl(g,.26,.73,.06,.138,.027,cream);cyl(g,.26,.799,.06,.09,.135,cream,.7);cyl(g,.26,.872,.06,.076,.013,wood);
    for(let s of [-1,1]){
       const px=.794*s;
       cyl(g,px,.36,0,.285,.082,teal,1,18);
       for(let j=0;j<3;j++)stick(g,[px+.24*Math.cos(j*2.094),0,.24*Math.sin(j*2.094)],[px+.167*Math.cos(j*2.094),.375,.167*Math.sin(j*2.094)],.031,wood);
       for(let dz of [-.205,.205])stick(g,[px+s*.151,.323,dz],[px+s*.238,.83,dz],.031,teal);
       box(g,px+s*.233,.772,0,.067,.189,.496,dark,.13);
    }
 }
 terrace(-1.99,2.17,-.24);terrace(2.48,1.924,1.18);
 const board=put(seats,new T.Group(),-.30,.11,2.42);board.rotation.y=.28;
 box(board,0,.49,0,.567,.78,.085,teak,.035).rotation.x=-.1;
 for(const x of [-.244,.244]){
    stick(board,[x,.0,-.22],[x,.89,-.042],.041,wood);
    stick(board,[x,.0,.126],[x,.89,-.042],.041,wood);
 }
 box(board,0,.5,.053,.48,.65,.043,dark);
 placard(board,0,.70,.087,.43,.19,'MENU','#ffdf97','#23503d');
 for(let i=0;i<3;i++)box(board,-.03,.48-i*.09,.084,.25-i*.031,.012,.014,cream);
 // Repairs visible only at the beginning.
 for(let i=0;i<3;i++){
    const x=-2.5+.45*i,z=1.72+(i%2)*.46;
    box(repair,x,.388,z,.54,.54,.55,0xd3833e,.034);
    for(const v of [-.19,.19])box(repair,x+v,.389,z+.281,.064,.54,.035,wood);
    box(repair,x,.38,z+.295,.54,.076,.025,teak).rotation.z=.64;
 }
 // Working lights, enamel lanterns and strings of bulbs complete the terrace.
 for(let x of [-3.47,3.67]){
    cyl(festival,x,1.4,2.75,.061,2.72,dark);
    cyl(festival,x,.23,2.75,.136,.34,ink,.89);
    cyl(festival,x,2.76,2.75,.137,.11,ink);
    cyl(festival,x,3,2.75,.18,.41,bulb,.78,8);
    cyl(festival,x,3.295,2.75,.042,.18,teal,5,8);
    ball(festival,x,3.46,2.75,.068,gold);
    glow(x,3,2.75,1.55);
    lights.push(point(festival,x,2.76,2.72,1.75,3.75));
 }
 for(let side of [-1,1]){
    const start=side===-1?-3.47:3.67;
    let last=null;
    for(let i=0;i<=16;i++){
       const t=i/16;
       const p=[start+(side*2.07-start)*t,2.68+.065*t-.65*Math.sin(t*pi),2.75-2.01*t];
       if(last)stick(festival,last,p,.016,ink);
       if(i%2){
          cyl(festival,p[0],p[1]-.058,p[2],.034,.092,ink);
          glow(p[0],p[1]-.133,p[2],.93);
          ball(festival,p[0],p[1]-.133,p[2],.09,bulb,1,1.2,1,true);
       }
       last=p;
    }
 }
 lights.push(point(festival,-1.82,1.99,2.37,1.8,4.5),point(festival,2.42,2.05,1.63,2.25,4.8));
 // A tiny ginger cat waits on the path.
 const cat=put(common,new T.Group(),1.15,.126,2.47);cat.rotation.y=-.28;
 ball(cat,0,.282,0,.241,0xf27e20,.95,1.31,.89,true);
 ball(cat,0,.263,.133,.168,cream,.88,1.25,.52,true);
 ball(cat,0,.59,.022,.267,0xff922a,1.02,.92,.90,true);
 for(const x of [-1,1]){
   cyl(cat,x*.172,.796,0,.012,.21,0xf0781d,9,5).rotation.z=-.255*x;
   ball(cat,x*.104,.604,.239,.031,ink,.78,1.35,1,true);
   ball(cat,x*.101,.065,.14,.09,cream,1.1,.7,1.3,true);
 }
 ball(cat,0,.527,.253,.043,0x643124,1,.73,.52,true);
 const tail=new T.CatmullRomCurve3([new T.Vector3(.16,.09,0),new T.Vector3(.37,.18,-.04),new T.Vector3(.481,.39,-.10),new T.Vector3(.422,.48,-.09)]);
 shape(cat,new T.TubeGeometry(tail,12,.061,8,false),0xe66d1a,0,0,0);
 ball(cat,.422,.48,-.09,.066,cream);
 // Batch repeated primitives by restoration stage, retaining their local material colors.
 scene.updateMatrixWorld(true);
 for(const stage of stages){
   const batches=new Map();
   stage.traverse(node=>{
     if(!node.isMesh||!node.material.isMeshLambertMaterial)return;
     const list=batches.get(node.geometry)||[];list.push(node);batches.set(node.geometry,list);
   });
   for(const [geometry,items] of batches){
     if(items.length<3)continue;
     const m=new T.InstancedMesh(geometry,new T.MeshLambertMaterial({color:0xffffff}),items.length);
     items.forEach((node,i)=>{m.setMatrixAt(i,node.matrixWorld);m.setColorAt(i,node.material.color);node.removeFromParent()});
     m.castShadow=m.receiveShadow=true;stage.add(m);
   }
 }
 let angle=.42,pitch=.50,width=1200,height=800,level=0,night=false;
 function draw(){
   camera.position.set(22*Math.sin(angle)*Math.cos(pitch),1.56+22*Math.sin(pitch),22*Math.cos(angle)*Math.cos(pitch));
   camera.lookAt(0,1.56,0);
   for(const halo of glows){halo.visible=night;halo.quaternion.copy(camera.quaternion)}
   const view=Math.max(10.1+(pitch-.50)*4.05,13.65*height/width);
   camera.top=view/2;camera.bottom=-view/2;camera.right=view/2*width/height;camera.left=-camera.right;
   camera.updateProjectionMatrix();renderer.render(scene,camera);
 }
 function show(n,after){
    level=n;night=after;
    garden.visible=n>=1;seats.visible=n>=2;festival.visible=n>=3;repair.visible=n<2;
    scene.background=new T.Color(night?0x373d72:0xffe6bb);
    sky.color.set(night?0x7797ff:0xfff7de);sky.groundColor.set(night?0xbe78b7:0xf6d4b0);sky.intensity=night?1.15:1.69;
    sun.color.set(night?0x908cff:0xffebc7);sun.intensity=night?1.1:2.27;
    rim.color.set(night?0xff8848:0xfff1be);rim.intensity=night?1.75:.7;
    glass.emissiveIntensity=night?1.66:0;glass.color.set(night?0x44301f:0x437476);
    lights.forEach(l=>l.intensity=night?l.userData.brightness:0);
    bulb.color.set(night?0xffef9d:0xfffaea);
    draw();
 }
 show(0,false);
 return {
   show,
   size(w,h){if(!w||!h)return;width=w;height=h;renderer.setSize(w,h,false);draw()},
   rotate(dx,dy){angle-=dx*.008;pitch=Math.min(.83,Math.max(.24,pitch+dy*.006));draw()},
   reset(){angle=.42;pitch=.5;draw()}
 };
};
