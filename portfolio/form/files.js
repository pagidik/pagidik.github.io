/* One portable file. Any glTF viewer sees the colored geometry. Loftbrush
   also keeps the editable strokes in an optional glTF extras field. */
'use strict';
(() => {
  const C=typeof window==='undefined'?require('./curves.js'):window.Curves;
  const magic=0x46546c67,jsonType=0x4e4f534a,binType=0x004e4942;
  const maxFile=48*1024*1024,maxText=3500000;
  function withinBudget(strokes){
    let count=0;
    for(const s of strokes)count+=s.points.length*s.repeat;
    return strokes.length<=320 && count<=37500;
  }
  function documentOf(strokes){
    return {version:1,strokes:strokes.map(({ink,style,repeat,points})=>({
      ink,style,repeat,points:points.map(p=>p.map(n=>Number(n.toFixed(6))))
    }))};
  }
  function parse(data){
    const fail=()=>{throw new Error('Choose a sketch exported from Loftbrush.')};
    if(data?.version!==1||!Array.isArray(data.strokes)||data.strokes.length>320)fail();
    const strokes=data.strokes.map(s=>{
      if(!s||typeof s.ink!=='string'||!Object.hasOwn(C.inks,s.ink)||
         !['ink','wire','ribbon'].includes(s.style)||![1,2,8].includes(s.repeat)||
         !Array.isArray(s.points)||s.points.length<2||s.points.length>520)fail();
      const points=s.points.map(p=>{
        if(!Array.isArray(p)||p.length!==4||p.some(n=>!Number.isFinite(n)||Math.abs(n)>180)||
           p[3]<=0||p[3]>4)fail();
        return p;
      });
      return {points,ink:s.ink,style:s.style,repeat:s.repeat};
    });
    if(!withinBudget(strokes))fail();
    return strokes;
  }
  async function read(file){
    const fail=()=>{throw new Error('Choose a sketch exported from Loftbrush.')};
    if(file.size>maxFile||file.size<28)fail();
    const header=new DataView(await file.slice(0,20).arrayBuffer());
    const bytes=header.getUint32(12,true);
    if(header.getUint32(0,true)!==magic||header.getUint32(4,true)!==2||header.getUint32(8,true)!==file.size||
       bytes>maxText||bytes>file.size-28||bytes%4||header.getUint32(16,true)!==jsonType)fail();
    // Never follow URLs or deserialize a scene supplied by a file.
    const data=JSON.parse(await file.slice(20,20+bytes).text());
    const binary=new DataView(await file.slice(20+bytes,28+bytes).arrayBuffer());
    const size=binary.getUint32(0,true);
    if(binary.getUint32(4,true)!==binType||!size||size!==file.size-28-bytes||
      data?.asset?.version!=='2.0'||data.buffers?.[0]?.byteLength!==size)fail();
    const strokes=parse(data?.extras?.formwork);
    if(!strokes.length)fail();
    return {strokes,camera:readCamera(data.extras.formwork.camera)};
  }
  function readCamera(data){
    if(!data||!Array.isArray(data.aim)||data.aim.length!==3||
      ![...data.aim,data.pitch,data.yaw,data.span].every(Number.isFinite)||
      data.aim.some(n=>Math.abs(n)>180)||Math.abs(data.pitch)>Math.PI/2||
      Math.abs(data.yaw)>10000||data.span<.1||data.span>480)return null;
    const {aim,pitch,yaw,span,aspect}=data;
    const camera={aim,pitch,yaw,span};
    if(Number.isFinite(aspect)&&aspect>0&&aspect<100)camera.aspect=aspect;
    return camera;
  }
  function glb(strokes,camera){
    if(!strokes.length||!withinBudget(strokes))throw new Error('Check drawing size');
    const parts=strokes.map(s=>C.mesh(s,s.points.length*s.repeat>1000?12:16));
    const points=parts.reduce((n,p)=>n+p.positions.length/3,0);
    const faces=parts.reduce((n,p)=>n+p.indices.length,0);
    const coords=new Float32Array(points*3), normals=new Float32Array(points*3);
    const colors=new Float32Array(points*3), indices=new Uint32Array(faces);
    const min=[Infinity,Infinity,Infinity],max=min.map(v=>-v);
    let base=0,at=0;
    for(const part of parts){
      coords.set(part.positions,base*3);normals.set(part.normals,base*3);colors.set(part.colors,base*3);
      for(const index of part.indices)indices[at++]=base+index;
      base+=part.positions.length/3;
    }
    for(let i=0;i<coords.length;i++){
      min[i%3]=Math.min(min[i%3],coords[i]);max[i%3]=Math.max(max[i%3],coords[i]);
    }
    const buffers=[coords,normals,colors,indices];
    let offset=0;
    const bufferViews=buffers.map(array=>{
      const byteOffset=offset;offset+=array.byteLength;
      return {buffer:0,byteOffset,byteLength:array.byteLength,target:array===indices?34963:34962};
    });
    const metadata={
      asset:{version:'2.0',generator:'Loftbrush'},scene:0,scenes:[{nodes:[0]}],
      nodes:[{mesh:0,scale:[.1,.1,.1],name:'Loftbrush'}],
      meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:3,material:0}]}],
      materials:[{name:'Ink',doubleSided:true,pbrMetallicRoughness:{metallicFactor:.06,roughnessFactor:.34}}],
      buffers:[{byteLength:offset}],bufferViews,
      accessors:[{bufferView:0,componentType:5126,count:points,type:'VEC3',min,max},
        {bufferView:1,componentType:5126,count:points,type:'VEC3'},
        {bufferView:2,componentType:5126,count:points,type:'VEC3'},
        {bufferView:3,componentType:5125,count:faces,type:'SCALAR'}],
      // Keep the original key so saved sketches can travel between versions.
      extras:{formwork:{...documentOf(strokes),camera:readCamera(camera)||undefined}}
    };
    const text=new TextEncoder().encode(JSON.stringify(metadata));
    const json=new Uint8Array((text.length+3)&~3);
    json.fill(32);json.set(text);
    const header=new Uint32Array([magic,2,28+json.length+offset,json.length,jsonType]);
    return new Blob([header,json,new Uint32Array([offset,binType]),...buffers],{type:'model/gltf-binary'});
  }
  const api={read,glb,documentOf,parse,withinBudget,readCamera};
  if(typeof window!=='undefined')window.formFiles=api;else module.exports=api;
})();
