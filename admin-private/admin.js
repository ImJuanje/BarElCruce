/* ---------- Admin (se sirve solo con sesión, ver netlify/functions/panel.js) ---------- */
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function rb(){}/* la landing es otra página: aquí no hay formulario que repintar */
function dia(){
 const ds=[-2,-1,0,1,2,3,4].map(D);
 let h=`<div class="days noprint">${ds.map(d=>{const n=['comida','cena'].reduce((a,t)=>a+used(d,t),0);return `<button class="day${A.d==d?' on':''}" data-a="day:${d}">${fmt(d)}<br><small>${n} comensales</small></button>`}).join('')}</div><h2 style="margin-top:0">Sala · ${fmt(A.d)}</h2>`;
 for(const t of ['comida','cena']){
  const rows=R.filter(r=>r.d==A.d&&r.t==t).sort((a,b)=>a.h.localeCompare(b.h));
  h+=`<h3>${t=='comida'?'Comida':'Cena'} · ${used(A.d,t)}/${S.aforo} comensales</h3><table><tr><th>Hora</th><th>Mesa</th><th>Pax</th><th>Cliente</th><th>Depósito</th><th>Estado</th><th class="noprint"></th></tr>`;
  h+=rows.length?rows.map(r=>`<tr><td>${r.h}</td><td>${r.m.length?esc(r.m.map(tn).join('+')):'—'}</td><td>${r.n}</td><td><b>${esc(r.nom)}</b> · ${esc(r.tel)}${r.obs?'<br><i>'+esc(r.obs)+'</i>':''}</td><td>${r.paid?r.paid+' € pagado':'sin depósito'}${r.ref?'<br>devuelto '+r.ref+' €':''}</td><td><span class="st ${r.e}">${ES[r.e]}</span></td><td class="noprint">${r.e=='canc'?'':`<button class="mini" data-a="e:${r.id}:lleg">Llegó</button> <button class="mini" data-a="e:${r.id}:nosh">No-show</button> <button class="mini" data-a="e:${r.id}:canc">Cancelar</button>`}${r.paid-r.ref>0?`<br><input type="number" id="rf${r.id}" value="${r.paid-r.ref}" min="0" max="${r.paid-r.ref}" style="width:80px;margin-top:4px"> <button class="mini" data-a="rf:${r.id}">Devolver €</button>`:''}</td></tr>`).join(''):'<tr><td colspan="7">Sin reservas</td></tr>';
  h+='</table>'}
 h+=`<div class="noprint"><button class="btn" onclick="window.print()">Imprimir vista del día</button></div>
 <details class="noprint fm" style="margin-top:16px"><summary><b>+ Reserva manual (teléfono / barra, sin depósito)</b></summary><div class="row"><label>Nombre<input id="mnom"></label><label>Comensales<input id="mn" type="number" value="2" min="1"></label><label>Turno<select id="mt"><option value="comida">Comida</option><option value="cena">Cena</option></select></label><label>Hora<input id="mh" value="14:00"></label><label>Mesa<select id="mm">${T.filter(t=>!isOff(t)).map(t=>`<option value="${t.id}">${esc(t.n)} (${t.min}-${t.cap})</option>`).join('')}</select></label></div><button class="mini" data-a="man">Guardar reserva</button></details>`;
 return h}
function aj(){return `<div class="fm" style="max-width:420px"><label>Precio de reserva por comensal (€)<input type="number" data-k="price" value="${S.price}" min="0"></label><br><label>Horas de antelación para cancelar sin sanción<input type="number" data-k="hours" value="${S.hours}" min="0"></label><br><label>Aforo máximo por turno (comensales)<input type="number" data-k="aforo" value="${S.aforo}" min="1"></label><br><label class="chk"><input type="checkbox" data-k="terr" ${S.terr?'checked':''}><span>Terraza abierta</span></label></div>`}
function st(){
 const rs_=R.filter(r=>r.e!='canc'),pax=rs_.reduce((a,r)=>a+r.n,0),turnos=new Set(rs_.map(r=>r.d+r.t)).size||1;
 const ing=R.reduce((a,r)=>a+r.paid-r.ref,0);
 return `<div class="cards"><div class="card"><b>${rs_.length}</b>reservas activas</div><div class="card"><b>${pax}</b>comensales</div><div class="card"><b>${Math.round(pax/(turnos*S.aforo)*100)}%</b>ocupación media por turno</div><div class="card"><b>${R.filter(r=>r.e=='nosh').length}</b>no-shows</div><div class="card"><b>${ing} €</b>depósitos netos cobrados</div></div>`}
function re(){$('#emapw').innerHTML=mapSVG('e');const t=T.find(x=>x.id==A.sel);
 $('#ef').innerHTML=t?`<label>Nombre<input data-f="n" value="${esc(t.n)}"></label><label>Capacidad máx.<input data-f="cap" type="number" min="1" value="${t.cap}"></label><label>Capacidad mín.<input data-f="min" type="number" min="1" value="${t.min}"></label><span>Zona: <b>${Z[t.z].n}</b></span><button class="mini" data-a="del">Eliminar mesa</button>`:'<span>Selecciona una mesa para editarla.</span>'}
function rp(){const p=$('#ap');
 if(A.tab=='dia')p.innerHTML=dia();
 else if(A.tab=='mapa'){p.innerHTML='<p>Arrastra las mesas para reorganizar el local. Lo que cambies aquí es lo que ve el cliente en el formulario de reserva.</p><div id="emapw"></div><div id="ef"></div><button class="mini" data-a="add">+ Añadir mesa</button>';re()}
 else if(A.tab=='aj')p.innerHTML=aj();else p.innerHTML=st()}
function ra(){$('#adm').innerHTML=`<div class="tabs">${[['dia','Día y reservas'],['mapa','Mapa de mesas'],['aj','Ajustes'],['st','Estadísticas']].map(([k,l])=>`<button class="${A.tab==k?'on':''}" data-a="tab:${k}">${l}</button>`).join('')}</div><div id="ap"></div>`;rp()}
$('#adm').addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');if(!b)return;const p=b.dataset.a.split(':');
 if(p[0]=='tab'){A.tab=p[1];return ra()}
 if(p[0]=='day'){A.d=p[1];return rp()}
 if(p[0]=='e'){const r=R.find(x=>x.id==p[1]);r.e=p[2];return rp()}
 if(p[0]=='rf'){const r=R.find(x=>x.id==p[1]),v=Math.max(0,Math.min(r.paid-r.ref,+$('#rf'+r.id).value||0));r.ref+=v;return rp()}
 if(p[0]=='man'){const n=+$('#mn').value||1;R.push({id:++nid,d:A.d,t:$('#mt').value,h:$('#mh').value,n,m:[+$('#mm').value],nom:$('#mnom').value||'Sin nombre',tel:'—',obs:'',paid:0,ref:0,e:'conf'});return rp()}
 if(p[0]=='add'){T.push({id:++nid,n:'N'+nid,z:'salon',x:20,y:20,cap:4,min:2});A.sel=nid;return re()}
 if(p[0]=='del'){T=T.filter(t=>t.id!=A.sel);A.sel=null;return re()}});
$('#adm').addEventListener('input',e=>{
 const k=e.target.dataset.k,f=e.target.dataset.f;
 if(k){S[k]=e.target.type=='checkbox'?e.target.checked:Math.max(0,+e.target.value);rb()}
 if(f){const t=T.find(x=>x.id==A.sel);t[f]=f=='n'?e.target.value:Math.max(1,+e.target.value||1);$('#emapw').innerHTML=mapSVG('e')}});
/* arrastrar mesas en el editor; la zona se asigna según dónde se suelta */
let dr=null;
const pt=e=>{const s=$('#mape'),p=s.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(s.getScreenCTM().inverse())};
document.addEventListener('pointerdown',e=>{const g=e.target.closest('#mape g.tb');if(!g)return;const t=T.find(x=>x.id==+g.dataset.id),p=pt(e);A.sel=t.id;dr={t,dx:p.x-t.x,dy:p.y-t.y};re()});
document.addEventListener('pointermove',e=>{if(!dr)return;const p=pt(e),t=dr.t;
 t.x=Math.max(0,Math.min(600-W(t),Math.round((p.x-dr.dx)/10)*10));t.y=Math.max(0,Math.min(360,Math.round((p.y-dr.dy)/10)*10));
 const cx=t.x+W(t)/2,cy=t.y+20;for(const k in Z){const z=Z[k];if(cx>=z.x&&cx<=z.x+z.w&&cy>=z.y&&cy<=z.y+z.h)t.z=k}
 $('#emapw').innerHTML=mapSVG('e')});
document.addEventListener('pointerup',()=>{if(dr){dr=null;re();B.sel=B.sel.filter(i=>T.some(t=>t.id==i));rb()}});

ra();
