'use strict';
(()=>{
 if(window.parent===window)return;
 // The public pages also work on their own, without the portfolio frame.
 function send(action){window.parent.postMessage('portfolio-'+action,location.origin==='null'?'*':location.origin)}
 document.addEventListener('click',event=>{
   if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
   // Both sketchbook tools share a single history entry in the portfolio.
   const swap=event.target.closest('a[data-sketchbook]');
   if(swap){event.preventDefault();location.replace(swap.href);return}
   const jump=event.target.closest('a[href^="#"]');
   if(jump){
     const dest=document.getElementById(jump.hash.slice(1));
     if(dest){
       event.preventDefault();
       if(!dest.hasAttribute('tabindex'))dest.tabIndex=-1;
       dest.focus({preventScroll:true});dest.scrollIntoView({block:'start'});
     }
     return;
   }
   const link=event.target.closest('a[data-home],a[data-library]');
   if(!link)return;
   event.preventDefault();
   const action=link.hasAttribute('data-library')?'articles':link.dataset.home?.slice(1)||'close';
   send(action);
 });
 window.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||event.defaultPrevented||document.querySelector('dialog[open]'))return;
   event.preventDefault();send('close');
 });
})();
