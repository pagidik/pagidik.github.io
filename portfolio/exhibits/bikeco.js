'use strict';
(()=>{
 const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const records=[
   ['Factory chat · 06:42','Final assembly is short on 10-speed rear derailleurs. The estimated time to replenishment is four hours.'],
   ['Procurement email · Alternate quote','A second supplier can deliver 2,000 derailleurs within 24 hours. The price is 8% above the regular unit cost.'],
   ['Quality report · QI-2026-0216','Inspectors found hairline cracks near a weld in 14 of 220 samples. They put lot L-778A on hold and started a second inspection.'],
   ['Sales notes · CR-7782','A customer requested 1,200 commuter bikes by February 18. Shipping after February 20 could trigger a penalty.']
 ];
 all('[data-item]').forEach((b,i)=>b.onclick=()=>{
    all('[data-item]').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));
    $('#origin').textContent=records[i][0];
    $('#record').textContent=records[i][1];
 });
 const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
 const hours=h=>h+' '+(h===1?'hour':'hours');
 let choice='regular',brief='';
 function update(){
   const h=+$('#eta').value,u=+$('#unit').value,d=h-24,premium=u*160;
   $('#time').textContent=$('#regular').textContent=h+' hr';
   $('#price').textContent=money(u);
   $('#eta').setAttribute('aria-valuetext',hours(h));
   $('#unit').setAttribute('aria-valuetext',money(u));
   $('#standard-bar').style.width=h/48*100+'%';
   $('#diff').textContent=d===0?'Same arrival time.':hours(Math.abs(d))+' '+(d>0?'saved.':'later.');
   $('#meaning').textContent=d>0?'The alternate would arrive first. The extra cost per hour saved is '+money(premium/d)+' for the entire order.':d===0?'Both routes arrive in 24 hours. The premium buys no time.':'The regular delivery would beat the alternate. The quote only saves time if the regular delivery takes more than a day.';
   $('#cost').textContent=money(premium)+' extra for 2,000 units.';
   const first=choice==='regular'?'Keep regular supply. Expect the parts in '+hours(h)+' at '+money(u*2000)+' for the batch.':'Use the alternate. Expect the parts in 24 hours at '+money(u*2160)+' for the batch, including the '+money(premium)+' premium.';
   const caveat=choice==='regular'&&d>0?' Confirm the line can absorb the extra '+hours(d)+'.':choice==='alternate'&&d<=0?' Recheck the quote. The premium buys no time.':'';
   const lines=[first+caveat,'Keep lot L-778A on hold while quality checks the welds. A new shipment of derailleurs cannot release those frames.','Confirm the February 18 ship date for 1,200 bikes. Flag the potential penalty after February 20.'];
   $('#notes').replaceChildren(...lines.map(line=>{const li=document.createElement('li');li.textContent=line;return li}));
   brief=['BikeCo / Simulated shift / 16 February 2026','Portfolio example. No order has been placed.','',...lines.map((s,i)=>(i+1)+'. '+s),'','Assumptions','Regular delivery in '+hours(h)+'. Unit price '+money(u)+'. Same batch size. Downtime costs excluded.','','Source summaries',...records.map(r=>r.join(' — '))].join('\n');
 }
 function choose(option){
   choice=option;all('[data-supplier]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.supplier===choice)));update();
 }
 all('[data-supplier]').forEach(b=>b.onclick=()=>choose(b.dataset.supplier));
 $('#eta').oninput=$('#unit').oninput=update;
 $('#reset').onclick=()=>{$('#eta').value=4;$('#unit').value=20;choose('regular')};
 $('#download').onclick=()=>{
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([brief+'\n'],{type:'text/plain;charset=utf-8'}));a.download='BikeCo-sample-shift.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 update();
})();
