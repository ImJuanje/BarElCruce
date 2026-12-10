const escL=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
/* Reserva real: 1) se crea en el servidor (Netlify Blobs) y bloquea las mesas, 2) pago, 3) se confirma.
   Si el cliente cierra el pago sin pagar, se cancela para liberar las mesas. */
const postJSON=(url,body)=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})})
 .then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'No se pudo completar la reserva. Inténtalo de nuevo.');return j});
const okMsg=(html,err)=>{$('#ok').innerHTML=html;$('#ok').classList.toggle('err',!!err)};
$('#pay').onclick=async()=>{
 const pay=$('#pay');
 if(!V().ok||pay.dataset.busy)return;
 const r={d:B.d,t:B.t,h:B.h,n:B.n,m:[...B.sel]};
 pay.dataset.busy=1;pay.disabled=true;pay.textContent='Reservando mesa…';okMsg('');
 let res;
 try{res=await postJSON('/api/reservations',{fecha:r.d,turno:r.t,hora:r.h,n:r.n,mesas:r.m,
  nombre:$('#bn').value.trim(),telefono:$('#bt').value.trim(),email:$('#be').value.trim(),obs:$('#bo').value.trim(),consentimiento:$('#bc').checked})}
 catch(e){delete pay.dataset.busy;okMsg(escL(e.message),true);B.sel=[];return rb()}
 delete pay.dataset.busy;rs();
 const api='/api/reserva/'+encodeURIComponent(res.token),concepto=`${fmt(r.d)} · ${r.h} · ${r.n} comensales · mesa ${r.m.map(tn).join(' + ')}`;
 abrirPago({importe:res.deposito,concepto,
  onCancel:()=>postJSON(api+'/cancel').catch(()=>{}),
  onOk:async p=>{
   try{await postJSON(api+'/pago',{metodo:p.metodo,id:p.id})}
   catch(e){return okMsg(`El pago se hizo pero no pudimos confirmar la reserva. Llámanos al <a href="tel:+34967481002">967 48 10 02</a> y te la confirmamos (ref. ${escL(p.id)}).`,true)}
   R.push({id:res.id,...r,e:'conf'});/* marca las mesas como ocupadas en este navegador */
   okMsg(`<b>Reserva confirmada</b><br>${concepto}.<br>Depósito pagado: ${res.deposito} € con ${METODOS[p.metodo]} (ref. ${escL(p.id)}, simulado; se descuenta de la cuenta).<br>Guarda tu enlace para ver o cancelar la reserva: <a href="${escL(res.url)}">${escL(res.url)}</a>`);
   B.sel=[];rb()}})};
