/* Orthographic studio. Same surfaces and camera with or without WebGL. */
'use strict';
(() => {
  const {mesh,add,mul,dot,copies,clamp}=window.Curves;
  const doc=document;
  const canvas=()=>doc.createElement('canvas');
  const tau=Math.PI*2;
  const size=(el,w,h)=>{
    if(el.width!==w)el.width=w;
    if(el.height!==h)el.height=h;
  };
  function studio(surface){
    // The sketch and engine can finish in either order, including on retry.
    const T=window.Room3D;
    if(!T)return;
    const context=surface.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if(!context)return;
    const renderer=new T.WebGLRenderer({canvas:surface,context,alpha:true,antialias:true});
    const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,1500);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.06,side:T.DoubleSide});
    const spots=[[-4,7,4,0xfff7e9,2.1],[5,1,3,0xe1ebff,.85],[1,4,-5,0xfff1de,2.6],[-3,-2,-4,0xd4e4ff,.76]];
    scene.add(new T.HemisphereLight(0xfffdff,0xe3d9d4,1.58));
    for(const [x,y,z,hue,strength] of spots){
      const light=new T.DirectionalLight(hue,strength);
      light.position.set(x,y,z);cam.add(light);
      light.target.position.set(0,0,0);cam.add(light.target);
    }
    scene.add(cam);
    const objects=new Map();
    return function render(view,items,w,h){
      if(surface.width!==w||surface.height!==h)renderer.setSize(w,h,false);
      const held=new Set(items);
      for(const [key,m] of objects)if(!held.has(key)){
        scene.remove(m);m.geometry.dispose();objects.delete(key);
      }
      for(const data of items){
        if(objects.has(data))continue;
        const geom=new T.BufferGeometry();
        geom.setAttribute('position',new T.BufferAttribute(data.positions,3));
        geom.setAttribute('normal',new T.BufferAttribute(data.normals,3));
        geom.setAttribute('color',new T.BufferAttribute(data.colors,3));
        geom.setIndex(new T.BufferAttribute(data.indices,1));
        const item=new T.Mesh(geom,paint);
        objects.set(data,item);scene.add(item);
      }
      cam.position.set(...add(view.center,view.front,700));
      cam.up.set(...view.up);cam.lookAt(...view.center);
      cam.left=-view.width*.5/view.scale;cam.right=-cam.left;
      cam.top=view.height*.5/view.scale;cam.bottom=-cam.top;
      cam.updateProjectionMatrix();
      renderer.render(scene,cam);
    };
  }

  // A small depth buffer for devices that can't start a WebGL context.
  // Triangles interpolate the same vertex colors in camera space.
  function raster(surface){
    const ctx=surface.getContext('2d');
    const gamma=new Uint8ClampedArray(4096).map((_,i)=>Math.round(255*Math.pow(i/4095,1/2.2)));
    let image,depth;
    return (view,items,w,h)=>{
      size(surface,w,h);
      if(!image||w!==image.width||h!==image.height){
        image=ctx.createImageData(w,h);depth=new Float32Array(w*h);
      }
      const pixels=image.data;
      depth.fill(-Infinity);pixels.fill(0);
      const {right,up,front,center,scale}=view;
      const sc=w/view.width*scale,cx=w/2-dot(center,right)*sc,cy=h/2+dot(center,up)*sc;
      for(const data of items){
        const {positions:p,normals:n,colors,indices}=data;
        const xyz=data.screen??=new Float32Array(p.length);
        const rgb=data.shade??=new Float32Array(p.length);
        for(let i=0;i<p.length;i+=3){
          const x=p[i],y=p[i+1],z=p[i+2];
          xyz[i]=cx+(x*right[0]+y*right[1]+z*right[2])*sc;
          xyz[i+1]=cy-(x*up[0]+y*up[1]+z*up[2])*sc;
          xyz[i+2]=x*front[0]+y*front[1]+z*front[2];
          const nx=n[i]*right[0]+n[i+1]*right[1]+n[i+2]*right[2];
          const ny=n[i]*up[0]+n[i+1]*up[1]+n[i+2]*up[2];
          const nz=n[i]*front[0]+n[i+1]*front[1]+n[i+2]*front[2];
          const diffuse=.36+.09*ny+Math.max(0,-.32*nx+.67*ny+.42*nz)+Math.max(0,.3*nx+.08*ny+.09*nz);
          const spec=.28*Math.pow(Math.max(0,-.27*nx+.46*ny+.846*nz),40)+.055*(1-Math.abs(nz))**3;
          for(let k=i;k<i+3;k++)rgb[k]=gamma[clamp(Math.round((colors[k]*diffuse+spec)*4095),0,4095)];
        }
        for(let j=0;j<indices.length;j+=3){
          const a=3*indices[j],b=3*indices[j+1],c=3*indices[j+2];
          const x=xyz[a],y=xyz[a+1],bx=xyz[b]-x,by=xyz[b+1]-y,dx=xyz[c]-x,dy=xyz[c+1]-y;
          const det=bx*dy-by*dx;
          if(Math.abs(det)<1e-6)continue;
          const left=Math.max(0,Math.floor(x+Math.min(0,bx,dx))),right=Math.min(w-1,Math.ceil(x+Math.max(0,bx,dx)));
          const top=Math.max(0,Math.floor(y+Math.min(0,by,dy))),bot=Math.min(h-1,Math.ceil(y+Math.max(0,by,dy)));
          for(let v=top;v<=bot;v++)for(let u=left;u<=right;u++){
            const m=((u-x)*dy-(v-y)*dx)/det;
            if(m<0||m>1)continue;
            const t=((v-y)*bx-(u-x)*by)/det;
            if(t<0||t+m>1)continue;
            const s=1-t-m,index=v*w+u;
            const z=s*xyz[a+2]+m*xyz[b+2]+t*xyz[c+2];
            if(z<=depth[index])continue;
            depth[index]=z;
            for(let k=0;k<3;k++)pixels[index*4+k]=s*rgb[a+k]+m*rgb[b+k]+t*rgb[c+k];
            pixels[index*4+3]=255;
          }
        }
      }
      ctx.putImageData(image,0,0);
    };
  }

  // Compress the shadow pass independently of the screen density.
  const shadow=canvas();
  function floor(paper,view,strokes,low,grid,scale){
    const {width:w,height:h,project}=view;
    const ctx=paper.getContext('2d');
    size(paper,Math.round(w*scale),Math.round(h*scale));
    ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h);
    if(grid){
      const unit=2**Math.round(Math.log2(53/view.scale));
      const half=unit*18,focus=project([0,low,0]);
      const fade=ctx.createRadialGradient(focus[0],focus[1],0,focus[0],focus[1],Math.max(w*.51,h*.68));
      fade.addColorStop(0,'#61697339');fade.addColorStop(.65,'#6169731c');fade.addColorStop(1,'#61697300');
      ctx.strokeStyle=fade;
      ctx.globalAlpha=clamp(Math.abs(view.front[1])*8,0,1);
      for(let i=-18;i<=18;i++){
        const p=i*unit;
        ctx.lineWidth=i===0?1.2:.64;ctx.beginPath();
        const line=(a,b)=>{ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1])};
        line(project([p,low,half]),project([p,low,-half]));
        line(project([half,low,p]),project([-half,low,p]));ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
    if(!strokes.length||view.front[1]<-.035)return;
    const small=Math.min(.42,680/w);
    size(shadow,Math.ceil(w*small),Math.ceil(h*small));
    const s=shadow.getContext('2d');
    s.setTransform(small,0,0,small,0,0);
    s.clearRect(0,0,w,h);s.fillStyle='#302226';
    for(const stroke of strokes)for(const pts of copies(stroke)){
      s.beginPath();
      for(let i=0;i<pts.length;i+=2){
        const p=pts[i],height=p[1]-low;
        const q=project([p[0]+height*.07,low,p[2]-height*.08]);
        const r=clamp((p[3]+.06+height*.048)*view.scale,2,150);
        s.moveTo(q[0]+r,q[1]);
        if(view.grounded)s.ellipse(q[0],q[1],r,r*Math.max(.05,Math.abs(view.front[1])),0,0,tau);
        else s.arc(q[0],q[1],r,0,tau);
      }
      s.fill();
    }
    const blur=clamp(view.scale*.245,6,32);
    ctx.save();ctx.globalAlpha=.155*clamp((view.front[1]+.035)*11,0,1);
    if('filter' in ctx){
      ctx.filter='blur('+blur*scale+'px)';ctx.drawImage(shadow,0,0,w,h);
    }else{
      ctx.shadowBlur=blur*scale;ctx.shadowColor='#302226';ctx.shadowOffsetX=w*scale;
      ctx.drawImage(shadow,-w,0,w,h);
    }
    ctx.restore();
  }
  function stage(surface,paper,redraw){
    // Resizing a visible WebGL canvas can leave WebKit presenting a blank
    // layer after export or rotation. Keep rendering separate from display.
    const gpu=canvas(),display=surface.getContext('2d');
    let render,useGL=false;
    try{render=studio(gpu);useGL=!!render}catch{}
    const fallback=()=>{
      render=raster(surface);useGL=false;
      doc.body.dataset.engine='cpu';
    };
    if(useGL){
      doc.body.dataset.engine='webgl';
      gpu.addEventListener('webglcontextlost',()=>{fallback();redraw()},{once:true});
    }else fallback();
    const cache=new WeakMap(),details=new WeakMap();
    function draw(view,strokes,low,grid,moving=false,draft=null,exporting=false){
      const items=strokes.map(s=>{
        // A small round fitting can span hundreds of pixels in a close-up.
        // Only refine its cross-section while the camera is that close.
        const fine=view.closeUp&&s.repeat===1&&s.points.length<110&&s.points.some(p=>p[3]*view.scale>26);
        const bank=fine?details:cache,current=bank.get(s);
        if(current)return current;
        const data=mesh(s,draft===s?8:fine?48:(s.points.length*s.repeat>1000?12:16));
        if(draft!==s)bank.set(s,data);
        return data;
      });
      const area=view.width*view.height;
      const density=Math.min(exporting?4:Math.max(window.devicePixelRatio||1,useGL?1:1.2),
        Math.sqrt((exporting?5500000:useGL?(moving?1500000:3900000):(moving?360000:1800000))/area),
        (exporting?3800:3000)/Math.max(view.width,view.height));
      const w=Math.max(1,Math.round(view.width*density)),h=Math.max(1,Math.round(view.height*density));
      const background=exporting?canvas():paper;
      floor(background,view,strokes,low,grid,density);
      render(view,items,w,h);
      if(exporting){
        const ctx=background.getContext('2d');ctx.resetTransform();
        ctx.globalCompositeOperation='destination-over';
        ctx.fillStyle='#f7f6f1';ctx.fillRect(0,0,w,h);
        ctx.globalCompositeOperation='source-over';
        ctx.drawImage(useGL?gpu:surface,0,0);
        return background;
      }
      if(useGL){
        size(surface,w,h);
        display.globalCompositeOperation='copy';
        display.drawImage(gpu,0,0);
      }
    }
    return draw;
  }
  window.formStage=stage;
})();
