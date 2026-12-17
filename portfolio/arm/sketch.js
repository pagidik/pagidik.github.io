'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const arm=document.querySelector('studio-arm');
  const status=text=>{$('status').textContent=text};
  const dialog=$('help-panel');
  $('about').onclick=()=>dialog.showModal();
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  if(!customElements.get('studio-arm')){
    status('Open this folder in a browser with JavaScript enabled to draw.');
    return;
  }
  const activate=(key,value)=>{
    arm.setAttribute(key,value);
    document.querySelectorAll('[data-'+key+']').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset[key]===value)));
  };
  const choose=tool=>{
    activate('tool',tool);
    const hints={
      pen:'Drag across a surface to leave a mark.',
      orbit:arm.renderer?'Drag or use the arrow keys to turn the arm.':'Drag sideways to step through 16 angles.',
      pan:'Drag to move the model. Reset centers it again.'
    };
    status(hints[tool]);
  };
  const selectMode=mode=>{
    activate('mode',mode);
    status({solid:'Back together. Your marks stay on the model.',drawing:'Line drawing. Try black ink for contrast.',exploded:'Eleven pieces. Drag with Rotate to see the gaps.'}[mode]);
  };
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>selectMode(b.dataset.mode));
  document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>choose(b.dataset.tool));
  document.querySelectorAll('[data-color]').forEach(b=>{
     b.style.setProperty('--swatch',b.dataset.color);
     b.innerHTML='<svg aria-hidden="true"><use href="#check"/></svg>';
     b.onclick=()=>{
       activate('color',b.dataset.color);choose('pen');
       status(b.getAttribute('aria-label')+' selected. Draw on the arm or mug.');
     };
  });
  $('in').onclick=()=>arm.changeZoom(+(arm.zoom+.2).toFixed(2));
  $('out').onclick=()=>arm.changeZoom(+(arm.zoom-.2).toFixed(2));
  $('reset').onclick=()=>{arm.resetView();status('View reset.')};
  arm.addEventListener('viewchange',({detail:{zoom}})=>{
    $('factor').textContent=Math.round(zoom*100)+'%';
    $('in').disabled=zoom>=2.4;$('out').disabled=zoom<=.7;
  });
  arm.addEventListener('inkchange',({detail:{strokes,undo,redo}})=>{
    $('undo-btn').disabled=!undo;$('redo-btn').disabled=!redo;$('clear').disabled=!strokes;
    $('sample').hidden=strokes>0;
    if(!strokes)status('No marks on the model.');
    else if(strokes===1)status(arm.mode==='exploded'?'1 mark. Choose Solid to bring the parts together.':'1 mark. Choose Exploded to follow it.');
    else status(strokes+' marks. Choose Rotate to turn the arm.');
  });
  arm.addEventListener('inkmiss',()=>status('Start a stroke on the arm or on the mug.'));
  $('sample').onclick=()=>{
    arm.example();
    activate('tool','orbit');
    if(arm.mode!=='exploded'){
      status('The mug has a check mark. Try Exploded.');
      document.querySelector('[data-mode="exploded"]').focus({preventScroll:true});
    }else status('The mug has a check mark. Try Solid.');
  };
  $('undo-btn').onclick=()=>arm.undo();
  $('redo-btn').onclick=()=>arm.redo();
  $('clear').onclick=()=>arm.clearInk();
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||dialog.open||e.altKey||arm.drag)return;
    const key=e.key.toLowerCase();
    if(e.metaKey||e.ctrlKey){
      if(key==='z'||key==='y'){e.preventDefault();key==='y'||e.shiftKey?arm.redo():arm.undo()}
      return;
    }
    if(key==='d')choose('pen');
    else if(key==='p')choose('pan');
    else if(key==='r')choose('orbit');
    else if(key==='home')$('reset').click();
    else if(key==='+'||key==='=')$('in').click();
    else if(key==='-')$('out').click();
    else return;
    e.preventDefault();
  });
  const engine=()=>{
    $('save').hidden=!arm.renderer;
    if(!arm.renderer){
      $('limits').textContent='This browser is using a 16-angle turntable. Drag sideways to rotate. Your ink lasts until you reload.';
      status('Turntable mode. Draw, then rotate sideways.');
    }
  };
  engine();arm.addEventListener('armready',engine);
  $('save').onclick=()=>{
    if(!arm.renderer)return;
    arm.amt=arm.dest;arm.setPose();arm.paint(performance.now());
    const exportCanvas=document.createElement('canvas');
    exportCanvas.width=arm.canvas.width;exportCanvas.height=arm.canvas.height;
    const c=exportCanvas.getContext('2d');
    c.fillStyle='#f8f7f2';c.fillRect(0,0,exportCanvas.width,exportCanvas.height);
    c.drawImage(arm.canvas,0,0);
    exportCanvas.toBlob(blob=>{
      if(!blob){status('Could not export this view.');return}
      const a=document.createElement('a'),url=URL.createObjectURL(blob);
      a.download='Loftbrush-'+arm.mode+'.png';a.href=url;a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);status('PNG ready. Check your browser downloads.');
    });
  };
})();
