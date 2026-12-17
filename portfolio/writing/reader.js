'use strict';
(()=>{
  const root=document.documentElement;
  document.addEventListener('DOMContentLoaded',()=>{
    const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
    const sections=all('h2[id]'),targets=all('.contents a'),line=$('#progress');
    if(sections.length){
      const update=()=>{
        let active=-1;
        for(const [i,h] of sections.entries())if(h.getBoundingClientRect().top<innerHeight*.33)active=i;
        targets.forEach((a,i)=>{
           if(i===active)a.setAttribute('aria-current','location');
           else a.removeAttribute('aria-current');
        });
        line.style.transform='scaleX('+Math.min(1,Math.max(0,scrollY/Math.max(1,root.scrollHeight-innerHeight)))+')';
      };
      window.addEventListener('scroll',update,{passive:true});
      new ResizeObserver(update).observe(document.body);update();
    }
    if(!$('#task'))return;
    // Biza et al. (CoRL 2023), Table 2. Percentages for pickup and for
    // the full pick-and-place trial. The fourth pair is the published mean.
    const results=[
      [[96,92],[87.5,83.3],[86.7,83.3],[90.1,86.2]],
      [[64,12],[37.5,37.5],[26.7,20],[42.7,23.2]],
      [[93.3,26.7],[75,33.3],[20,6.7],[62.8,22.2]]
    ];
    function chart(){
      const a=Number($('#task').value),b=Number($('#metric').value);
      all('.bars>div').forEach((d,i)=>{
         const s=results[i][a][b].toFixed(1)+'%';
         d.querySelector('b').textContent=s;d.querySelector('i').style.setProperty('--score',s);
      });
    }
    $('#task').onchange=$('#metric').onchange=chart;
    window.addEventListener('pageshow',chart);chart();
  });
})();
