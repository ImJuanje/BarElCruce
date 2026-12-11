
const escL=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- Cliente ---------- */
const RV=[
 ['Astrid O','jul 2026','Excelente paella de marisco, un sabor inigualable.'],
 ['Francisco Javier D','ene 2022','Restaurante súper limpio, se nota en el servicio. Camareros muy profesionales, platos muy bien servidos y calidad-precio excelente.'],
 ['Ivon M','nov 2021','Excelente servicio y comida. Platos con muy buena presentación y precios acordes. Servicio amable y rápido.'],
 ['Mdam','nov 2021','Servicio y platos excelentes, ambiente agradable y todo muy casero, ya sea menú o carta.\nPara repetir.'],
 ['juanluserrano','feb 2019','Sitio de paso o de reunión, para familias o para una copa de vino tranquilo. Trato cercano y aire de casa rural.'],
 ['Rosa Maria L','mar 2018','Buen menú y buena carta con productos mediterráneos y caseros. Sitio bonito y acogedor.']
];

(function(){
 const trk=$('#trk'),pv=$('#pv'),nx=$('#nx'),dots=$('#dots');
 trk.innerHTML=RV.map(r=>`<article class="rv"><div class="st" aria-label="5 de 5 estrellas">★★★★★</div><p>${escL(r[2])}</p><div class="who"><span class="av" aria-hidden="true">${escL(r[0].trim()[0])}</span><div><b>${escL(r[0])}</b><small>Tripadvisor · ${escL(r[1])}</small></div></div></article>`).join('');
 const cards=[...trk.children];
 dots.innerHTML=cards.map((_,i)=>`<button type="button" aria-label="Opinión ${i+1}"></button>`).join('');
 const step=()=>cards[0].offsetWidth+parseFloat(getComputedStyle(trk).columnGap||18);
 const cur=()=>Math.min(cards.length-1,Math.round(trk.scrollLeft/step()));
 const go=i=>trk.scrollTo({left:Math.max(0,Math.min(cards.length-1,i))*step(),behavior:'smooth'});
 const upd=()=>{const i=cur(),end=trk.scrollLeft+trk.clientWidth>=trk.scrollWidth-4;
  pv.disabled=trk.scrollLeft<=2;nx.disabled=end;
  [...dots.children].forEach((d,k)=>d.classList.toggle('on',k==(end?cards.length-1:i)))};
 pv.onclick=()=>{stop();go(cur()-1)};nx.onclick=()=>{stop();go(cur()+1)};
 [...dots.children].forEach((d,k)=>d.onclick=()=>{stop();go(k)});
 trk.addEventListener('scroll',upd,{passive:true});addEventListener('resize',upd);upd();
 /* Avance automático suave; se detiene al interactuar */
 let timer=null;const stop=()=>{clearInterval(timer);timer=null};
 const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
 if(!reduce){const play=()=>{stop();timer=setInterval(()=>{trk.scrollLeft+trk.clientWidth>=trk.scrollWidth-4?go(0):go(cur()+1)},6000)};
  play();const sl=$('.sl');['mouseenter','touchstart','focusin'].forEach(e=>sl.addEventListener(e,stop,{passive:true}));}
})();

/* Disponibilidad sincronizada con Netlify */
let availabilityKey='';
let availabilitySeq=0;
let availabilityReady=false;
let availabilityError='';

function V(){
 const sel=B.sel.map(i=>T.find(t=>t.id==i));
 const sc=sel.reduce((a,t)=>a+t.cap,0);
 const sm=sel.reduce((a,t)=>a+t.min,0);

 if(!availabilityReady){
  return {
   ok:false,
   m:availabilityError||'Consultando disponibilidad de mesas…'
  };
 }

 const full=used(B.d,B.t)+B.n>S.aforo;
 let m;

 if(full)m='Este turno está completo para tantos comensales. Prueba otro turno o fecha.';
 else if(!sel.length)m='Elige una mesa. Para grupos grandes puedes unir varias.';
 else if(B.n<sm)m=`Para ${B.n} comensales esa mesa es demasiado grande; elige otra.`;
 else if(B.n>sc)m=`Faltan ${B.n-sc} plazas: une otra mesa.`;
 else m='Mesa seleccionada: '+sel.map(t=>t.n).join(' + ')+' ✓';

 return {
  ok:!full&&sel.length&&B.n>=sm&&B.n<=sc,
  m
 };
}

function rs(){
 const dep=B.n*S.price;

 $('#sum').innerHTML=`<div class="sum"><b>${fmt(B.d)} · ${B.h} · ${B.n} comensales</b><br>Depósito: ${B.n} × ${S.price} € = <b>${dep} €</b>, que se descuenta de la cuenta.<br><small>Cancelación gratuita hasta ${S.hours} h antes. Pasado ese plazo no se devuelve el depósito.</small></div>`;

 $('#pay').textContent=`Pagar ${dep} € y reservar`;
 $('#pay').disabled=!(V().ok&&$('#bn').value.trim()&&$('#bt').value.trim()&&$('#bc').checked);
}

/* Consulta las mesas ocupadas directamente en el servidor */
async function syncAvailability(force=false){
 const key=`${B.d}/${B.t}`;

 if(!force&&key===availabilityKey)return;

 availabilityKey=key;
 availabilityReady=false;
 availabilityError='';

 const seq=++availabilitySeq;

 rs();

 const msg=$('#dyn').querySelector('.msg');
 if(msg)msg.textContent='Consultando disponibilidad de mesas…';

 try{
  const response=await fetch(
   `/api/availability?fecha=${encodeURIComponent(B.d)}&turno=${encodeURIComponent(B.t)}`,
   {cache:'no-store'}
  );

  const data=await response.json();

  if(!response.ok){
   throw new Error(data.error||'No se pudo consultar la disponibilidad.');
  }

  // Ignorar respuestas de consultas anteriores.
  if(seq!==availabilitySeq||key!==`${B.d}/${B.t}`)return;

  // El servidor es la fuente de verdad para esta fecha y turno.
  R=R.filter(r=>!(r.d===B.d&&r.t===B.t));

  R.push({
   id:`server-${key}`,
   d:B.d,
   t:B.t,
   e:'conf',
   n:Number(data.comensales)||0,
   m:Array.isArray(data.ocupadas)
    ?data.ocupadas.map(Number).filter(Number.isFinite)
    :[]
  });

  // Mesas del servidor (si el restaurante cambia el plano, el cliente lo ve igual)
  if(Array.isArray(data.mesas)&&data.mesas.length)T=data.mesas.filter(t=>Z[t.z]);

  S.aforo=Number(data.aforo)||S.aforo;
  S.price=Number(data.precio)||S.price;
  S.salonC=!!data.cerrado?.salon;
  S.barC=!!data.cerrado?.bar;

  availabilityReady=true;
  availabilityError='';

  // Si una mesa elegida se ha ocupado o su zona ha cerrado, se quita de la selección
  const busy=busyset(B.d,B.t),antes=B.sel.length;
  B.sel=B.sel.filter(id=>!busy.has(id)&&T.some(t=>t.id==id&&!isOff(t)));
  if(force&&antes&&B.sel.length<antes&&$('#ok'))okMsg('La mesa que habías elegido se acaba de ocupar. Elige otra.',true);

  if(!$('#pg')?.hidden)return;/* no repintar debajo del pago */
  rb();

 }catch(error){
  if(seq!==availabilitySeq)return;

  availabilityReady=false;
  availabilityError='No se pudo comprobar la disponibilidad. Recarga la página e inténtalo de nuevo.';

  console.error('Error consultando disponibilidad:',error);

  const msg=$('#dyn').querySelector('.msg');
  if(msg)msg.textContent=availabilityError;

  rs();
 }
}

function rb(){
 const full=t=>t===B.t&&availabilityReady&&used(B.d,t)+B.n>S.aforo;

 $('#dyn').innerHTML=`<div class="chips">${['comida','cena'].map(t=>`<button class="chip${B.t==t?' on':''}" data-a="t:${t}">${t=='comida'?'Comida':'Cena'}${full(t)?' · completo':''}</button>`).join('')}</div>
 <div class="chips">${HO[B.t].map(h=>`<button class="chip${B.h==h?' on':''}" data-a="h:${h}">${h}</button>`).join('')}</div>
 <div class="step">Comensales <button data-a="n:-1">−</button><b>${B.n}</b><button data-a="n:1">+</button></div>
 <div id="mapw">${mapSVG('c')}</div><p class="msg">${V().m}</p>`;

 rs();
 syncAvailability();
}

$('#bd').min=$('#bd').value=D(0);

$('#bd').onchange=e=>{
 B.d=e.target.value||D(0);
 B.sel=[];
 rb();
};

$('#bk').addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');

 if(b){
  const[k,...vs]=b.dataset.a.split(':');
  const v=vs.join(':');

  if(k=='t'){
   B.t=v;
   B.h=HO[v][1];
   B.sel=[];
  }

  if(k=='h')B.h=v;
  if(k=='n')B.n=Math.max(1,Math.min(20,B.n+ +v));

  return rb();
 }

 const g=e.target.closest('g.tb');

 // No permitir seleccionar mesas hasta tener disponibilidad del servidor.
 if(g&&availabilityReady&&!g.classList.contains('busy')){
  const id=+g.dataset.id;
  const t=T.find(x=>x.id==id);

  if(!t)return;

  if(B.sel.includes(id)){
   B.sel=B.sel.filter(x=>x!=id);
  }else if(B.sel.length&&T.find(x=>x.id==B.sel[0]).z!=t.z){
   B.sel=[id];
  }else{
   B.sel.push(id);
  }

  rb();
 }
});

$('#bk').addEventListener('input',rs);

/* Ocupación siempre fresca: al volver a la pestaña y cada 45 s mientras está visible */
const refrescarDisp=()=>{if(!document.hidden&&!$('#pay').dataset.busy&&$('#pg').hidden)syncAvailability(true)};
document.addEventListener('visibilitychange',refrescarDisp);
setInterval(refrescarDisp,45000);

/* ---------- Creación y pago de reservas ---------- */

/* 1. Se crea la reserva en el servidor y se bloquean las mesas.
   2. Se abre el proceso de pago.
   3. Se confirma la reserva tras el pago.
   Si se cancela el pago, se libera la mesa. */

const postJSON=(url,body)=>fetch(url,{
 method:'POST',
 headers:{'content-type':'application/json'},
 body:JSON.stringify(body||{})
}).then(async r=>{
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(j.error||'No se pudo completar la reserva. Inténtalo de nuevo.');
 return j;
});

function okMsg(html,err){
 $('#ok').innerHTML=html;
 $('#ok').classList.toggle('err',!!err);
}

$('#pay').onclick=async()=>{
 const pay=$('#pay');

 if(!availabilityReady||!V().ok||pay.dataset.busy)return;

 const r={
  d:B.d,
  t:B.t,
  h:B.h,
  n:B.n,
  m:[...B.sel]
 };

 pay.dataset.busy=1;
 pay.disabled=true;
 pay.textContent='Reservando mesa…';
 okMsg('');

 let res;

 try{
  res=await postJSON('/api/reservations',{
   fecha:r.d,
   turno:r.t,
   hora:r.h,
   n:r.n,
   mesas:r.m,
   nombre:$('#bn').value.trim(),
   telefono:$('#bt').value.trim(),
   email:$('#be').value.trim(),
   obs:$('#bo').value.trim(),
   consentimiento:$('#bc').checked
  });
 }catch(e){
  delete pay.dataset.busy;
  okMsg(escL(e.message),true);
  B.sel=[];
  await syncAvailability(true);
  return;
 }

 delete pay.dataset.busy;
 rs();

 const api='/api/reserva/'+encodeURIComponent(res.token);
 const concepto=`${fmt(r.d)} · ${r.h} · ${r.n} comensales · mesa ${r.m.map(tn).join(' + ')}`;

 abrirPago({
  importe:res.deposito,
  concepto,

  onCancel:async()=>{
   await postJSON(api+'/cancel').catch(()=>{});
   await syncAvailability(true);
  },

  onOk:async p=>{
   try{
    await postJSON(api+'/pago',{
     metodo:p.metodo,
     id:p.id
    });
   }catch(e){
    await syncAvailability(true);
    if(/minutos/.test(e.message))return okMsg(escL(e.message),true);
    return okMsg(`El pago se hizo pero no pudimos confirmar la reserva. Llámanos al <a href="tel:+34967481002">967 48 10 02</a> y te la confirmamos (ref. ${escL(p.id)}).`,true);
   }

   await syncAvailability(true);

   okMsg(`<b>Reserva confirmada</b><br>${concepto}.<br>Depósito pagado: ${res.deposito} € con ${METODOS[p.metodo]} (ref. ${escL(p.id)}, simulado; se descuenta de la cuenta).<br>Guarda tu enlace para ver o cancelar la reserva: <a href="${escL(res.url)}">${escL(res.url)}</a>`);

   B.sel=[];
   rb();
  }
 });
};
