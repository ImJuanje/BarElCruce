/* ---------- Cliente ---------- */
const RV=[['Astrid O','jul 2026','Excelente paella de marisco, un sabor inigualable.'],['Francisco Javier D','ene 2022','Restaurante súper limpio, se nota en el servicio. Camareros muy profesionales, platos muy bien servidos y calidad-precio excelente.'],['Ivon M','nov 2021','Excelente servicio y comida. Platos con muy buena presentación y precios acordes. Servicio amable y rápido.'],['Mdam','nov 2021','Servicio y platos excelentes, ambiente agradable y todo muy casero, ya sea menú o carta. Para repetir.'],['juanluserrano','feb 2019','Sitio de paso o de reunión, para familias o para una copa de vino tranquilo. Trato cercano y aire de casa rural.'],['Rosa Maria L','mar 2018','Buen menú y buena carta con productos mediterráneos y caseros. Sitio bonito y acogedor.']];
$('#trk').innerHTML=RV.map(r=>`<article class="rv"><small>${'★'.repeat(5)} · ${r[1]}</small><b>${r[0]}</b><p>${r[2]}</p></article>`).join('');
$('#pv').onclick=()=>$('#trk').scrollBy(-330,0);$('#nx').onclick=()=>$('#trk').scrollBy(330,0);

function rs(){
 const sel=B.sel.map(i=>T.find(t=>t.id==i)),dep=B.n*S.price;
 $('#sum').innerHTML=`<div class="sum"><b>${fmt(B.d)} · ${B.h} · ${B.n} comensales</b><br>Depósito: ${B.n} × ${S.price} € = <b>${dep} €</b>, que se descuenta de la cuenta.<br><small>Cancelación gratuita hasta ${S.hours} h antes. Pasado ese plazo no se devuelve el depósito.</small></div>`;
 $('#pay').textContent=`Pagar ${dep} € y reservar`;
 $('#pay').disabled=!(V().ok&&$('#bn').value.trim()&&$('#bt').value.trim()&&$('#bc').checked)}
function V(){const sel=B.sel.map(i=>T.find(t=>t.id==i)),sc=sel.reduce((a,t)=>a+t.cap,0),sm=sel.reduce((a,t)=>a+t.min,0);
 const full=used(B.d,B.t)+B.n>S.aforo;let m;
 if(full)m='Este turno está completo para tantos comensales. Prueba otro turno o fecha.';
 else if(!sel.length)m='Elige una mesa. Para grupos grandes puedes unir varias.';
 else if(B.n<sm)m=`Para ${B.n} comensales esa mesa es demasiado grande; elige otra.`;
 else if(B.n>sc)m=`Faltan ${B.n-sc} plazas: une otra mesa.`;
 else m='Mesa seleccionada: '+sel.map(t=>t.n).join(' + ')+' ✓';
 return{ok:!full&&sel.length&&B.n>=sm&&B.n<=sc,m}}
function rb(){
 const full=t=>used(B.d,t)+B.n>S.aforo;
 $('#dyn').innerHTML=`<div class="chips">${['comida','cena'].map(t=>`<button class="chip${B.t==t?' on':''}" data-a="t:${t}">${t=='comida'?'Comida':'Cena'}${full(t)?' · completo':''}</button>`).join('')}</div>
 <div class="chips">${HO[B.t].map(h=>`<button class="chip${B.h==h?' on':''}" data-a="h:${h}">${h}</button>`).join('')}</div>
 <div class="step">Comensales <button data-a="n:-1">−</button><b>${B.n}</b><button data-a="n:1">+</button></div>
 <div id="mapw">${mapSVG('c')}</div><p class="msg">${V().m}</p>`;
 rs()}
$('#bd').min=$('#bd').value=D(0);
$('#bd').onchange=e=>{B.d=e.target.value||D(0);B.sel=[];rb()};
$('#bk').addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');
 if(b){const[k,...vs]=b.dataset.a.split(':'),v=vs.join(':');
  if(k=='t'){B.t=v;B.h=HO[v][1];B.sel=[]}
  if(k=='h')B.h=v;
  if(k=='n')B.n=Math.max(1,Math.min(20,B.n+ +v));
  return rb()}
 const g=e.target.closest('g.tb');
 if(g&&!g.classList.contains('busy')){const id=+g.dataset.id,t=T.find(x=>x.id==id);
  if(B.sel.includes(id))B.sel=B.sel.filter(x=>x!=id);
  else if(B.sel.length&&T.find(x=>x.id==B.sel[0]).z!=t.z)B.sel=[id];
  else B.sel.push(id);
  rb()}});
$('#bk').addEventListener('input',rs);
$('#pay').onclick=()=>{
 if(!V().ok)return;
 const dep=B.n*S.price,r={d:B.d,t:B.t,h:B.h,n:B.n,m:[...B.sel],nom:$('#bn').value.trim(),tel:$('#bt').value.trim(),obs:$('#bo').value.trim()};
 abrirPago({importe:dep,concepto:`${fmt(r.d)} · ${r.h} · ${r.n} comensales · mesa ${r.m.map(tn).join(' + ')}`,onOk:p=>{
  R.push({id:++nid,...r,paid:dep,ref:0,e:'conf',pm:p.metodo,pid:p.id});
  $('#ok').innerHTML=`<b>Reserva confirmada</b><br>${fmt(r.d)} · ${r.h} · ${r.n} comensales · mesa ${r.m.map(tn).join(' + ')}.<br>Depósito pagado: ${dep} € con ${METODOS[p.metodo]} (ref. ${p.id}, simulado; se descuenta de la cuenta). Te hemos enviado un email con el enlace para modificar o cancelar (simulado).`;
  B.sel=[];rb()}})};
