'use strict';
const toggle=document.querySelector('#nav-toggle'),menu=document.querySelector('#nav-menu');
function showMenu(open) {
  menu.classList.toggle('active',open);
  toggle.classList.toggle('active',open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'Close navigation':'Open navigation');
  document.body.style.overflow=open?'hidden':'';
  if(open)menu.querySelector('a').focus({preventScroll:true});
}
toggle.onclick=()=>showMenu(!menu.classList.contains('active'));
menu.onclick=()=>showMenu(false);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&menu.classList.contains('active')){showMenu(false);toggle.focus()}
});
matchMedia('(max-width:768px)').addEventListener('change',()=>showMenu(false));

// A still is enough for browsing. Only fetch the original motion on interest.
for (const video of document.querySelectorAll('video[data-preview]')) {
  const card = video.closest('a');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  function update() {
    const preview = visible && !document.hidden && !reduced.matches && !navigator.connection?.saveData &&
      (card.matches(':hover,:focus-visible') || matchMedia('(hover:none)').matches);
    if (!preview) { video.pause(); return; }
    if (!video.src) video.src = video.dataset.preview;
    video.play().catch(() => {}); // The poster remains on autoplay-restricted devices.
  }
  new IntersectionObserver(([item]) => {
    visible = item.intersectionRatio >= .65;
    update();
  }, {threshold:[0,.65]}).observe(video);
  for (const type of ['pointerenter','pointerleave','focus','blur']) card.addEventListener(type,update);
  document.addEventListener('visibilitychange',update);
  reduced.addEventListener('change',update);
}
