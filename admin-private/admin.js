/* ---------- Admin (se sirve solo con sesión, ver netlify/functions/panel.js) ---------- */
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function rb(){}/* la landing es otra página: aquí no hay formulario que repintar */
/* ---------- Datos del servidor (Netlify Blobs) ---------- */
const api=(p,body)=>fetch(BASE+'/api/'+p,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})
 .then(async r=>{const j=await r.json().catch(()=>({}));if(r.status==401){location.reload();throw new Error('Sesión caducada')}if(!r.ok)throw new Error(j.error||'Error del servidor');return j});
const srv=()=>true;/* todas las reservas, incluidas las manuales, viven en Netlify Blobs */
const upd=x=>{const i=R.findIndex(r=>r.id==x.id);i<0?R.push(x):R[i]=x};
async function cargar(desde,hasta=desde){
 const j=await api(`reservas?desde=${desde}&hasta=${hasta}`);
 R=R.filter(r=>!srv(r)||r.d<desde||r.d>hasta).concat(j.reservas)}
/* ---------- Plano y ajustes guardados en el servidor ---------- */
let mesasOcultas=[],guardado={mesas:'',ajustes:''},tGuardar={};
async function cargarConfig(){
 try{const j=await api('config');
  T=j.tables.filter(t=>Z[t.z]);mesasOcultas=j.tables.filter(t=>!Z[t.z]);/* p. ej. terraza: el editor no la pinta, pero no se borra */
  Object.assign(S,j.settings);nid=Math.max(nid,...j.tables.map(t=>t.id));
  guardado={mesas:JSON.stringify(T),ajustes:JSON.stringify(S)};
  if(mo.hidden&&(A.tab=='mapa'||A.tab=='aj'||A.tab=='st'))rp()}
 catch(e){toast('No se pudo cargar el plano: '+e.message)}}
function guardar(tipo){clearTimeout(tGuardar[tipo]);tGuardar[tipo]=setTimeout(async()=>{
 const datos=tipo=='mesas'?JSON.stringify(T):JSON.stringify(S);if(datos==guardado[tipo])return;
 try{await api('config',tipo=='mesas'?{tables:[...T,...mesasOcultas]}:{settings:{price:S.price,hours:S.hours,aforo:S.aforo,salonC:!!S.salonC,barC:!!S.barC}});
  guardado[tipo]=datos;toast(tipo=='mesas'?'Plano guardado ✓':'Ajustes guardados ✓')}
 catch(e){toast(e.message);await cargarConfig()}},700)}
let nMod=0,MODS=new Set();/* solicitudes pendientes: contador de la pestaña y marca en el día */
const setMods=rows=>{const n=rows.length,ids=rows.map(x=>x.reservaId).join();if(n!=nMod||ids!=[...MODS].join()){nMod=n;MODS=new Set(rows.map(x=>x.reservaId));pintaNav();if(A.tab=='dia'&&mo.hidden)rp()}};
async function refrescar(){
 try{await cargar(D(-2),D(4));if(A.d<D(-2)||A.d>D(4))await cargar(A.d)}
 catch(e){return toast('No se pudieron cargar las reservas: '+e.message)}
 api('modificaciones').then(j=>setMods(j.solicitudes||[])).catch(()=>{});
 if(!mo.hidden||document.activeElement?.matches('input'))return;
 if(A.tab=='dia'||A.tab=='st')rp();else if(A.tab=='mod')cargarModificaciones()}
function dia(){
 const ds=[-2,-1,0,1,2,3,4].map(D);
 let h=`<div class="days noprint">${ds.map(d=>{const n=['comida','cena'].reduce((a,t)=>a+used(d,t),0);return `<button class="day${A.d==d?' on':''}" data-a="day:${d}">${fmt(d)}<br><small>${n} comensales</small></button>`}).join('')}</div><div class="dh"><h2>Sala · ${fmt(A.d)}</h2><label class="noprint dsel">Ir a otra fecha <input type="date" id="dsel" value="${A.d}"></label></div>`;
 for(const t of ['comida','cena']){
  const rows=R.filter(r=>r.d==A.d&&r.t==t).sort((a,b)=>a.h.localeCompare(b.h));
  h+=`<h3>${t=='comida'?'Comida':'Cena'} · ${used(A.d,t)}/${S.aforo} comensales</h3><div class="tw"><table><tr><th>Hora</th><th>Mesa</th><th>Pax</th><th>Cliente</th><th>Depósito</th><th>Estado</th><th class="noprint"></th></tr>`;
  h+=rows.length?rows.map(r=>`<tr><td data-l="Hora">${r.h}</td><td data-l="Mesa">${r.m.length?esc(r.m.map(tn).join('+')):'—'}</td><td data-l="Pax">${r.n}</td><td data-l="Cliente"><b>${esc(r.nom)}</b> · ${esc(r.tel)}${r.obs?'<br><i>'+esc(r.obs)+'</i>':''}</td><td data-l="Depósito">${r.paid?r.paid+' € pagado':'sin depósito'}${r.ref?'<br>devuelto '+r.ref+' €':''}</td><td data-l="Estado"><span class="st ${r.e}">${r.canc?.por=='caducada'?'Sin pagar (caducada)':ES[r.e]}</span>${MODS.has(r.id)?' <button class="st mod-flag" data-a="tab:mod">Cambio pedido</button>':''}${r.modificada?' <span class="st mod-done" title="Modificada a petición del cliente">Modificada</span>':''}</td><td class="noprint">${r.e=='canc'?'':`<button class="mini" data-a="e:${r.id}:lleg">Llegó</button> <button class="mini" data-a="e:${r.id}:nosh">No-show</button> <button class="mini" data-a="e:${r.id}:canc">Cancelar</button>`}${r.paid-r.ref>0?`<br><input type="number" id="rf${r.id}" value="${r.paid-r.ref}" min="0" max="${r.paid-r.ref}" style="width:80px;margin-top:4px"> <button class="mini" data-a="rf:${r.id}">Devolver €</button>`:''}</td></tr>`).join(''):'<tr><td colspan="7">Sin reservas</td></tr>';
  h+='</table></div>'}
 h+=`<div class="noprint"><button class="btn" onclick="window.print()">Imprimir vista del día</button></div>`;
 return h}
function aj(){return `<div class="fm" style="max-width:420px"><label>Precio de reserva por comensal (€)<input type="number" data-k="price" value="${S.price}" min="0"></label><br><label>Horas de antelación para cancelar sin sanción<input type="number" data-k="hours" value="${S.hours}" min="0"></label><br><label>Aforo máximo por turno (comensales)<input type="number" data-k="aforo" value="${S.aforo}" min="1"></label><br><label class="chk"><input type="checkbox" data-k="salonC" ${S.salonC?'checked':''}><span>Cerrar salón (no se admiten reservas)</span></label><label class="chk"><input type="checkbox" data-k="barC" ${S.barC?'checked':''}><span>Cerrar bar (no se admiten reservas)</span></label></div>`}
function st(){
 const rs_=R.filter(r=>r.e!='canc'),pax=rs_.reduce((a,r)=>a+r.n,0),turnos=new Set(rs_.map(r=>r.d+r.t)).size||1;
 const ing=R.reduce((a,r)=>a+r.paid-r.ref,0);
 return `<div class="cards"><div class="card"><b>${rs_.length}</b>reservas activas</div><div class="card"><b>${pax}</b>comensales</div><div class="card"><b>${Math.round(pax/(turnos*S.aforo)*100)}%</b>ocupación media por turno</div><div class="card"><b>${R.filter(r=>r.e=='nosh').length}</b>no-shows</div><div class="card"><b>${ing} €</b>depósitos netos cobrados</div></div>`}
function re(){$('#emapw').innerHTML=mapSVG('e');const t=T.find(x=>x.id==A.sel);
 $('#ef').innerHTML=t?`<label>Nombre<input data-f="n" value="${esc(t.n)}"></label><label>Capacidad máx.<input data-f="cap" type="number" min="1" value="${t.cap}"></label><label>Capacidad mín.<input data-f="min" type="number" min="1" value="${t.min}"></label><div class="ori"><span>Orientación</span><div class="seg" role="group" aria-label="Orientación de la mesa"><button data-a="o:h" class="${t.v?'':'on'}" aria-pressed="${!t.v}">↔ Horizontal</button><button data-a="o:v" class="${t.v?'on':''}" aria-pressed="${!!t.v}">↕ Vertical</button></div></div><span>Zona: <b>${Z[t.z].n}</b></span><button class="mini" data-a="del">Eliminar mesa</button>`:'<span>Pulsa una mesa para moverla, girarla o editarla.</span>'}

const TU={comida:'Comida',cena:'Cena'};
const fila=(l,a,b)=>`<tr${a!=b?' class="mod-diff"':''}><th>${l}</th><td>${a}</td><td>${b}</td></tr>`;
async function cargarModificaciones(){
 const box=$('#mod-list');if(!box)return;
 if(!box.children.length)box.innerHTML='<p>Cargando solicitudes…</p>';
 try{
  const rows=(await api('modificaciones')).solicitudes||[];
  setMods(rows);
  if(!rows.length){box.innerHTML='<p class="mod-empty">No hay solicitudes pendientes.</p>';return}
  box.innerHTML=rows.map(s=>{const o=s.original,c=s.cambios;
   return `<article class="mod-card">
    <div class="mod-card-head"><div><span class="mod-tag">Pendiente</span>
     <h3>${esc(s.nombre||'Cliente')}</h3>
     <small>${esc(s.telefono||'')} · Pedida el ${new Date(s.creada).toLocaleString('es-ES',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small></div></div>
    <div class="tw"><table class="mod-compare"><tr><th></th><th>Reserva actual</th><th>Cambio solicitado</th></tr>
     ${fila('Fecha',fmt(o.fecha),fmt(c.fecha))}${fila('Turno',TU[o.turno],TU[c.turno])}${fila('Hora',esc(o.hora),esc(c.hora))}
     ${fila('Comensales',o.comensales,c.n)}${fila('Observaciones',esc(o.obs||'—'),esc(c.obs||'—'))}
     <tr><th>Mesas</th><td>${esc((o.mesas||[]).map(tn).join(' + '))}</td><td class="mod-auto">Se asignan solas al aceptar</td></tr></table></div>
    ${s.pagado>0&&c.n!=o.comensales?`<p class="mod-auto">Depósito pagado: ${s.pagado} € (por ${o.comensales} comensales). Ajusta la diferencia en sala.</p>`:''}
    <div class="mod-card-actions">
     <button class="mini" data-a="mod:aceptar:${esc(s.reservaId)}">Aceptar</button>
     <button class="mini mod-reject" data-a="mod:rechazar:${esc(s.reservaId)}">Rechazar</button></div>
   </article>`}).join('')
 }catch(e){box.innerHTML=`<p class="err">No se pudieron cargar las solicitudes: ${esc(e.message)}</p>`}}

function rp(){const p=$('#ap');
 if(A.tab=='dia')p.innerHTML=dia();
 else if(A.tab=='mapa'){p.innerHTML='<h2>Mapa de mesas</h2><p>Arrastra las mesas para reorganizar el local y gíralas en horizontal o vertical. Se guarda solo y es lo que ve el cliente al reservar. No se puede eliminar una mesa con reservas de hoy en adelante.</p><div id="emapw"></div><div id="ef"></div><button class="mini" data-a="add">+ Añadir mesa</button>';re()}
 else if(A.tab=='aj')p.innerHTML='<h2>Ajustes</h2>'+aj();
 else if(A.tab=='mod'){p.innerHTML='<h2>Solicitudes de cambio</h2><p>El cliente propone el cambio desde su enlace. Al aceptar, el servidor comprueba aforo y mesas, las asigna y libera las anteriores. Al rechazar, la reserva no cambia.</p><div id="mod-list"></div>';cargarModificaciones()}
 else p.innerHTML='<h2>Estadísticas</h2>'+st()}
const IC={
 dia:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 mapa:'<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
 mod:'<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="9"/>',
 aj:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
 st:'<path d="M5 21V11M12 21V4M19 21v-7"/>'};
const NAV=[['dia','Día y reservas','Día'],['mapa','Mapa de mesas','Mapa'],['aj','Ajustes','Ajustes'],['st','Estadísticas','Datos'],['mod','Solicitudes de cambio','Cambios']];
function pintaNav(){
 $('#nav').innerHTML=NAV.map(([k,l,s])=>{const b=k=='mod'&&nMod?`<span class="mod-badge" aria-label="${nMod} pendientes">${nMod}</span>`:'';return `<button class="${A.tab==k?'on':''}" data-a="tab:${k}"${A.tab==k?' aria-current="page"':''}><svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg><span class="lg">${l}</span><span class="sh">${s}</span>${b}</button>`}).join('')}
function ra(){pintaNav();rp()}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');if(!b)return;const p=b.dataset.a.split(':');
 if(p[0]=='mod'){const[,accion,id]=p;
  if(!id||!confirm(accion=='aceptar'?'¿Aceptar el cambio? Se actualizará la reserva y se reasignarán las mesas.':'¿Rechazar la solicitud? La reserva se queda como está.'))return;
  b.closest('.mod-card').querySelectorAll('button').forEach(x=>x.disabled=true);
  return api(`modificaciones/${id}/${accion}`,{}).then(async j=>{
   toast(accion=='aceptar'?`Cambio aceptado · mesa ${j.reserva.m.map(tn).join(' + ')}`:'Solicitud rechazada');
   await refrescar();await cargarModificaciones()})
  .catch(async e=>{toast(e.message);await cargarModificaciones()})}
 if(p[0]=='tab'){A.tab=p[1];window.scrollTo(0,0);return ra()}
 if(p[0]=='day'){A.d=p[1];return rp()}
 if(p[0]=='e'){const r=R.find(x=>x.id==p[1]);
  if(!srv(r)){r.e=p[2];return rp()}
  b.disabled=true;return api(`reservas/${r.id}/estado`,{d:r.d,e:p[2]}).then(j=>{upd(j.reserva);rp()}).catch(e=>{b.disabled=false;toast(e.message)})}
 if(p[0]=='rf'){const r=R.find(x=>x.id==p[1]),v=Math.max(0,Math.min(r.paid-r.ref,+document.getElementById('rf'+r.id).value||0));
  if(!srv(r)){r.ref+=v;return rp()}
  if(!v)return;b.disabled=true;return api(`reservas/${r.id}/devolver`,{d:r.d,importe:v}).then(j=>{upd(j.reserva);rp();toast(`Devolución de ${v} € anotada (pendiente en la pasarela)`)}).catch(e=>{b.disabled=false;toast(e.message)})}
 if(p[0]=='o'){const t=T.find(x=>x.id==A.sel);if(t){t.v=p[1]=='v';fit(t);guardar('mesas')}return re()}
 if(p[0]=='add'){T.push({id:++nid,n:'N'+nid,z:'salon',x:20,y:20,cap:4,min:2});A.sel=nid;guardar('mesas');return re()}
 if(p[0]=='del'){const t=T.find(x=>x.id==A.sel);if(!t||!confirm(`¿Eliminar la mesa ${t.n}?`))return;T=T.filter(x=>x.id!=A.sel);A.sel=null;guardar('mesas');return re()}});
$('#adm').addEventListener('change',e=>{if(e.target.id=='dsel'){A.d=e.target.value||D(0);rp();if(A.d<D(-2)||A.d>D(4))cargar(A.d).then(rp).catch(x=>toast(x.message))}});
$('#adm').addEventListener('input',e=>{
 const k=e.target.dataset.k,f=e.target.dataset.f;
 if(k){S[k]=e.target.type=='checkbox'?e.target.checked:Math.max(0,+e.target.value);rb();guardar('ajustes')}
 if(f){const t=T.find(x=>x.id==A.sel);t[f]=f=='n'?e.target.value:Math.max(1,+e.target.value||1);$('#emapw').innerHTML=mapSVG('e');guardar('mesas')}});
/* deja la mesa dentro del plano y de su zona: la zona es la que contiene su centro (si cae entre zonas, conserva la anterior) */
function fit(t){const cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 t.x=cl(t.x,0,600-TW(t));t.y=cl(t.y,0,290-TH(t));
 const cx=t.x+TW(t)/2,cy=t.y+TH(t)/2;for(const k in Z){const z=Z[k];if(cx>=z.x&&cx<=z.x+z.w&&cy>=z.y&&cy<=z.y+z.h)t.z=k}
 const z=Z[t.z],mx=z.x+z.w-TW(t),my=z.y+z.h-TH(t);
 if(mx>=z.x)t.x=cl(t.x,z.x,mx);if(my>=z.y)t.y=cl(t.y,z.y,my)}
/* arrastrar mesas en el editor; la zona se asigna según dónde se suelta */
let dr=null;
const pt=e=>{const s=$('#mape'),p=s.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(s.getScreenCTM().inverse())};
document.addEventListener('pointerdown',e=>{const g=e.target.closest('#mape g.tb');if(!g)return;const t=T.find(x=>x.id==+g.dataset.id),p=pt(e);A.sel=t.id;dr={t,dx:p.x-t.x,dy:p.y-t.y};re()});
document.addEventListener('pointermove',e=>{if(!dr)return;const p=pt(e),t=dr.t;
 t.x=Math.round((p.x-dr.dx)/10)*10;t.y=Math.round((p.y-dr.dy)/10)*10;fit(t);
 $('#emapw').innerHTML=mapSVG('e')});
document.addEventListener('pointerup',()=>{if(dr){dr=null;re();guardar('mesas');B.sel=B.sel.filter(i=>T.some(t=>t.id==i));rb()}});


/* ---------- Reserva manual (modal) ---------- */
let M={d:D(0),t:'comida',h:'14:00',n:2,sel:[]},lastFocus=null;
const mo=$('#mo');
function VM(){const sel=M.sel.map(i=>T.find(t=>t.id==i)),sc=sel.reduce((a,t)=>a+t.cap,0),sm=sel.reduce((a,t)=>a+t.min,0);
 const u=used(M.d,M.t),full=u+M.n>S.aforo;let m;
 if(full)m=`Aforo superado en este turno (${u}/${S.aforo} comensales ya reservados). Prueba otro turno o fecha.`;
 else if(!sel.length)m='Toca una mesa del plano. Para grupos grandes puedes unir varias de la misma zona.';
 else if(M.n<sm)m=`Para ${M.n} comensales esa mesa es demasiado grande; elige otra.`;
 else if(M.n>sc)m=`Faltan ${M.n-sc} plazas: une otra mesa.`;
 else m='Mesa seleccionada: '+sel.map(t=>t.n).join(' + ')+' ✓';
 return{ok:!full&&!!sel.length&&M.n>=sm&&M.n<=sc,m}}
function mdyn(){const v=VM();
 $('#mdyn').innerHTML=`<div class="chips">${['comida','cena'].map(t=>`<button type="button" class="chip${M.t==t?' on':''}" data-m="t:${t}">${t=='comida'?'Comida':'Cena'}</button>`).join('')}</div>
 <div class="chips">${HO[M.t].map(h=>`<button type="button" class="chip${M.h==h?' on':''}" data-m="h:${h}">${h}</button>`).join('')}</div>
 <div class="step">Comensales <button type="button" data-m="n:-1" aria-label="Menos">−</button><b>${M.n}</b><button type="button" data-m="n:1" aria-label="Más">+</button></div>
 <h4 class="msh">2 · Mesa</h4>${mapSVG('m')}<p class="msg" role="status">${v.m}</p>`;
 $('#msave').disabled=!(v.ok&&$('#mnom').value.trim())}
function openM(){
 lastFocus=document.activeElement;
 M={d:A.d>=D(0)?A.d:D(0),t:'comida',h:HO.comida[1],n:2,sel:[]};
 mo.innerHTML=`<div class="md" role="dialog" aria-modal="true" aria-labelledby="mt" tabindex="-1">
  <header><h3 id="mt">Reservar a mano</h3><button type="button" class="x" data-m="close" aria-label="Cerrar">×</button></header>
  <div class="mb">
   <h4 class="msh">1 · Cuándo y cuántos</h4>
   <label class="fm">Fecha <input type="date" id="md" min="${D(0)}" value="${M.d}"></label>
   <div id="mdyn"></div>
   <h4 class="msh">3 · Cliente</h4>
   <div class="row"><label class="fm">Nombre <input id="mnom" autocomplete="off"></label><label class="fm">Teléfono <input id="mtel" type="tel" autocomplete="off"></label></div>
   <label class="fm">Observaciones <textarea id="mobs" placeholder="Alergias, tronas, cumpleaños…"></textarea></label>
   <p class="hint">Reserva sin depósito (teléfono o barra).</p>
  </div>
  <footer><button type="button" class="mini" data-m="close">Cancelar</button><button type="button" class="btn" id="msave" data-m="save" disabled>Guardar reserva</button></footer></div>`;
 mo.hidden=false;document.body.classList.add('lock');mdyn();mo.querySelector('.md').focus()}
function closeM(){mo.hidden=true;mo.innerHTML='';document.body.classList.remove('lock');if(lastFocus&&lastFocus.focus)lastFocus.focus()}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),3000)}
async function saveM(){const v=VM(),nom=$('#mnom').value.trim();if(!v.ok||!nom)return;
 const btn=$('#msave'),payload={fecha:M.d,turno:M.t,hora:M.h,n:M.n,mesas:[...M.sel],nombre:nom,telefono:$('#mtel').value.trim(),obs:$('#mobs').value.trim()};
 btn.disabled=true;btn.textContent='Guardando…';
 try{const j=await api('reservas',payload);upd(j.reserva);
  const f=fmt(M.d)+' · '+M.h;A.d=M.d;A.tab='dia';closeM();ra();toast('Reserva guardada · '+f)}
 catch(e){btn.disabled=false;btn.textContent='Guardar reserva';try{await cargar(M.d);mdyn()}catch{}toast('No se pudo guardar la reserva: '+e.message)}}
document.addEventListener('click',e=>{
 if(e.target===mo)return closeM();
 const b=e.target.closest('[data-m]');
 if(b){const[k,...vs]=b.dataset.m.split(':'),v=vs.join(':');
  if(k=='open')return openM();
  if(k=='close')return closeM();
  if(k=='save')return saveM();
  if(k=='t'){M.t=v;M.h=HO[v][1];M.sel=[]}
  if(k=='h')M.h=v;
  if(k=='n')M.n=Math.max(1,Math.min(20,M.n+ +v));
  return mdyn()}
 const g=e.target.closest('#mapm g.tb');
 if(g&&!g.classList.contains('busy')){const id=+g.dataset.id,t=T.find(x=>x.id==id);
  if(M.sel.includes(id))M.sel=M.sel.filter(x=>x!=id);
  else if(M.sel.length&&T.find(x=>x.id==M.sel[0]).z!=t.z)M.sel=[id];
  else M.sel.push(id);
  mdyn()}});
mo.addEventListener('input',e=>{
 if(e.target.id=='md'){M.d=e.target.value||D(0);M.sel=[];cargar(M.d).then(mdyn).catch(x=>toast('No se pudieron consultar las mesas: '+x.message));return}
 if(e.target.id=='mnom')mdyn()});
document.addEventListener('keydown',e=>{
 if(mo.hidden)return;
 if(e.key=='Escape')return closeM();
 if(e.key!='Tab')return;
 const f=[...mo.querySelectorAll('button:not([disabled]),input,textarea')].filter(x=>x.offsetParent);
 if(!f.length)return;const i=f.indexOf(document.activeElement);
 if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}
 else if(!e.shiftKey&&i==f.length-1){e.preventDefault();f[0].focus()}});

ra();cargarConfig();refrescar();setInterval(refrescar,60000);/* recarga cada minuto: entran las reservas nuevas de la landing */
