'use strict';
// The same STEP tessellations drive the viewer and its low-graphics stills.
window.inspectPlate=(canvas,cover=false)=>{
 const T=window.Room3D;
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
 if(!gl)return null;
 const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(1);
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFShadowMap;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-100,100,65,-65,.1,1400);
 const environment=new T.RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
 scene.environment=pmrem.fromScene(environment,.04).texture;
 scene.environmentIntensity=.62;
 environment.dispose();pmrem.dispose();
 const light=new T.DirectionalLight(0xfff5e8,1.85);
 light.position.set(-105,100,194);light.castShadow=true;
 light.shadow.mapSize.set(1024,1024);
 Object.assign(light.shadow.camera,{left:-156,right:156,top:156,bottom:-156,near:.1,far:460});
 light.shadow.normalBias=.23;light.shadow.bias=-.00024;light.shadow.radius=9;
 scene.add(light,new T.HemisphereLight(0xffffff,0x9eb7d0,.74));
 const floor=new T.Mesh(new T.PlaneGeometry(1100,1100),new T.ShadowMaterial({color:0x162c47,opacity:.26}));
 floor.position.z=cover?-49:-11;floor.receiveShadow=true;scene.add(floor);
 const group=new T.Group();scene.add(group);
 const decode=(s,type)=>new type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
 const grain=new Uint8Array(128*1024*4);
 let seed=981;
 function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 for(let y=0;y<1024;y++){
   const base=193+random()*40;
   for(let x=0;x<128;x++){
     const i=4*(y*128+x);grain[i]=grain[i+1]=grain[i+2]=base+random()*20;grain[i+3]=255;
   }
 }
 const satin=new T.DataTexture(grain,128,1024);satin.generateMipmaps=true;satin.minFilter=T.LinearMipmapLinearFilter;satin.magFilter=T.LinearFilter;satin.needsUpdate=true;
 function shape(key,finish){
   const [coords,tris]=window.plateExamples[key].mesh;
   const p=Float32Array.from(decode(coords,Int16Array),v=>v/320),index=decode(tris,Uint16Array);
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(new T.BufferAttribute(index,1));g.computeVertexNormals();
   const colors=new Float32Array(p.length),uv=new Float32Array(p.length*2/3),normal=g.attributes.normal.array;
   for(let i=0,j=0;i<p.length;i+=3,j+=2){
     const x=p[i],y=p[i+1],z=p[i+2],n=normal[i+2],top=n>.99,edge=Math.abs(x)>55||Math.abs(y)>38;
     const gloss=top?(z>5.8?1:.42):Math.abs(n)>.45?1.18:edge?.74:.27+z*.022;
     colors[i]=colors[i+1]=colors[i+2]=gloss;
     uv[j]=x/120+.5;uv[j+1]=y/86+.5;
   }
   g.setAttribute('color',new T.BufferAttribute(colors,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));
   const m=new T.Mesh(g,new T.MeshStandardMaterial({map:satin,color:finish,metalness:.56,roughness:.43,vertexColors:true}));
   m.castShadow=m.receiveShadow=true;group.add(m);return m;
 }
 const samples=Object.keys(window.plateExamples).map((k,i)=>{
   const obj=shape(k,cover?[0x365577,0xff5c18,0x9aaebe][i]:0x91a3b4);
   if(cover){obj.position.set((i-1)*-28,(i-1)*-6,(i-1)*30);obj.rotation.z=(i-1)*-.045}
   return obj;
 });
 let turn=.6,elevation=.65,part='A',width,height;
 function render(){
   samples.forEach((s,i)=>s.visible=cover||String.fromCharCode(65+i)===part);
   const d=cover?260:230,angle=cover?.45:turn,pitch=cover?.61:elevation;
   camera.up.set(0,0,1);
   camera.position.set(d*Math.sin(angle)*Math.cos(pitch),-d*Math.cos(angle)*Math.cos(pitch),d*Math.sin(pitch));
   camera.lookAt(0,0,0);
   const span=cover?179:Math.max(131,165*height/width);
   camera.top=span/2;camera.bottom=-span/2;camera.right=span/2*width/height;camera.left=-camera.right;
   camera.updateProjectionMatrix();renderer.render(scene,camera);
 }
 return {
   size(w,h){if(!w||!h)return;width=w;height=h;renderer.setSize(w,h,false);render()},
   show(key){part=key;render()},
   rotate(dx,dy){turn-=dx*.011;elevation=Math.min(1.554,Math.max(.075,elevation+dy*.009));render()},
   reset(){turn=.6;elevation=.65;render()}
 };
};
