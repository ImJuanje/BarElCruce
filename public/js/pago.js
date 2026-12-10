/* Pasarela de pago FICTICIA (demo). Nada sale del navegador y no se guarda ningún dato de tarjeta.
   Para conectar la real basta con sustituir Pasarela.cobrar; la interfaz (abrirPago) no cambia. */
const METODOS={tarjeta:'Tarjeta',bizum:'Bizum',gpay:'Google Pay',apay:'Apple Pay'};

const Pasarela={
 /* Contrato: cobrar({metodo,importe,concepto,datos}) → Promise<{ok:true,id}|{ok:false,error}>
    Versión real: POST /api/payments (el servidor crea el cobro) → pasarela / Bizum / hoja de Google o Apple Pay
    → confirmación por webhook, que pasa la reserva de 'pend' a 'conf'.
    Con tarjeta real NO se tocan números de tarjeta en nuestro código (campos alojados o redirección de la pasarela). */
 cobrar({metodo,datos={}}){
  const ms={tarjeta:1600,bizum:2800,gpay:1300,apay:1300}[metodo]||1500;
  return new Promise(r=>setTimeout(()=>{
   if(metodo=='tarjeta'&&(datos.num||'').endsWith('0002'))return r({ok:false,error:'Tarjeta rechazada por el banco (simulado). Prueba con otra.'});
   if(metodo=='bizum'&&(datos.tel||'').endsWith('000'))return r({ok:false,error:'El pago no se aprobó en Bizum (simulado). Inténtalo de nuevo.'});
   r({ok:true,id:'SIM-'+Math.random().toString(36).slice(2,8).toUpperCase()})},ms))}};

/* ---------- Interfaz del pago ---------- */
const pg=$('#pg');let P=null,pgFocus=null;
const pgEsc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const luhn=n=>{let s=0,d=false;for(let i=n.length-1;i>=0;i--){let x=+n[i];if(d){x*=2;if(x>9)x-=9}s+=x;d=!d}return n.length>=13&&s%10==0};
const expOk=v=>{const m=/^(\d\d)\/(\d\d)$/.exec(v);if(!m)return false;const mm=+m[1],yy=2000+ +m[2],n=new Date();return mm>=1&&mm<=12&&(yy>n.getFullYear()||(yy==n.getFullYear()&&mm>=n.getMonth()+1))};
const grp4=s=>s.replace(/(.{4})/g,'$1 ').trim(),grp3=s=>s.replace(/(\d{3})(?=\d)/g,'$1 ');
function pgValid(){const d=P.d;
 if(P.m=='tarjeta')return luhn(d.num)&&expOk(d.exp)&&/^\d{3,4}$/.test(d.cvc)&&d.tit.trim().length>2;
 if(P.m=='bizum')return /^[67]\d{8}$/.test(d.tel);
 return true}
const pgLabel=()=>({tarjeta:`Pagar ${P.imp} €`,bizum:'Pedir pago por Bizum',gpay:'Pagar con Google Pay',apay:'Pagar con Apple Pay'}[P.m]);
function pgPanel(){const d=P.d;
 if(P.m=='tarjeta')return `<label>Número de tarjeta<input id="pn" inputmode="numeric" autocomplete="cc-number" placeholder="1234 5678 9012 3456" value="${grp4(d.num)}"></label>
  <div class="row"><label>Caducidad<input id="pe" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/AA" maxlength="5" value="${pgEsc(d.exp)}"></label><label>CVC<input id="pc" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4" value="${pgEsc(d.cvc)}"></label></div>
  <label>Titular<input id="pt" autocomplete="cc-name" value="${pgEsc(d.tit)}"></label>
  <p class="hint">Pruebas: 4242 4242 4242 4242 se aprueba; una tarjeta válida acabada en 0002 se rechaza.</p>`;
 if(P.m=='bizum')return `<label>Móvil asociado a Bizum<input id="pb" type="tel" inputmode="tel" autocomplete="tel" placeholder="612 345 678" value="${grp3(d.tel)}"></label>
  <p class="hint">Te llegará una solicitud de pago a la app de tu banco; apruébala para confirmar la reserva.</p>
  <p class="hint">Pruebas: cualquier móvil válido se aprueba; uno acabado en 000 se rechaza.</p>`;
 const n=METODOS[P.m];
 return `<p>Pagas con la tarjeta guardada en tu cuenta de ${n}, sin escribir datos. En la versión real se abrirá la hoja de pago de ${n}.</p>${P.m=='apay'?'<p class="hint">Apple Pay solo se mostrará en dispositivos y navegadores compatibles.</p>':''}`}
function pgRender(){
 pg.innerHTML=`<div class="pgd" role="dialog" aria-modal="true" aria-labelledby="pgt" tabindex="-1">
  <div class="pgh"><h3 id="pgt">Pagar ${P.imp} €</h3><button type="button" class="x" data-p="close" aria-label="Cerrar">×</button></div>
  <div class="pgb">
   <div class="pgsum">${pgEsc(P.con)}<br><small>El depósito se descuenta de la cuenta.</small></div>
   <div class="chips" role="group" aria-label="Método de pago">${Object.entries(METODOS).map(([k,l])=>`<button type="button" class="chip${P.m==k?' on':''}" data-p="m:${k}" aria-pressed="${P.m==k}">${l}</button>`).join('')}</div>
   ${pgPanel()}
   <p class="pgs" id="pgs" role="status"></p>
   <p class="hint">Entorno de pruebas: no se realiza ningún cargo.</p>
  </div>
  <div class="pgf"><button type="button" class="mini" data-p="close">Cancelar</button><button type="button" class="btn${P.m=='gpay'||P.m=='apay'?' dk':''}" id="pgb" data-p="pay">${pgLabel()}</button></div></div>`;
 $('#pgb').disabled=!pgValid()}
function pgBusy(b){P.busy=b;pg.querySelectorAll('input,button').forEach(x=>x.disabled=b);if(!b)$('#pgb').disabled=!pgValid()}
async function pgPagar(){
 if(P.busy||!pgValid())return;
 pgBusy(true);const s=$('#pgs');s.className='pgs';
 s.textContent={tarjeta:'Procesando el pago…',bizum:'Solicitud enviada. Esperando aprobación en tu app de Bizum…',gpay:'Confirmando en Google Pay…',apay:'Confirmando en Apple Pay…'}[P.m];
 let r;try{r=await Pasarela.cobrar({metodo:P.m,importe:P.imp,concepto:P.con,datos:{num:P.d.num,tel:P.d.tel}})}
 catch(e){r={ok:false,error:'No se pudo contactar con la pasarela. Inténtalo de nuevo.'}}
 if(r.ok){const cb=P.ok,m=P.m;cerrarPago(true);return cb({metodo:m,id:r.id})}
 pgBusy(false);s.className='pgs err';s.textContent=r.error}
function abrirPago({importe,concepto,onOk,onCancel}){
 pgFocus=document.activeElement;
 P={imp:importe,con:concepto,ok:onOk,cancel:onCancel,m:'tarjeta',busy:false,d:{num:'',exp:'',cvc:'',tit:'',tel:''}};
 pgRender();pg.hidden=false;document.body.classList.add('pglock');pg.querySelector('input,.pgd').focus()}
function cerrarPago(pagado=false){const c=!pagado&&P&&P.cancel;pg.hidden=true;pg.innerHTML='';document.body.classList.remove('pglock');P=null;if(pgFocus&&pgFocus.focus)pgFocus.focus();if(c)c()}
pg.addEventListener('click',e=>{
 if(e.target===pg&&!P.busy)return cerrarPago();
 const b=e.target.closest('[data-p]');if(!b||P.busy)return;
 const[k,v]=b.dataset.p.split(':');
 if(k=='close')return cerrarPago();
 if(k=='pay')return pgPagar();
 if(k=='m'){P.m=v;pgRender();const i=pg.querySelector('.pgb input');if(i)i.focus()}});
pg.addEventListener('input',e=>{
 const i=e.target,v=i.value,d=P.d,dg=n=>v.replace(/\D/g,'').slice(0,n);
 if(i.id=='pn'){d.num=dg(16);i.value=grp4(d.num)}
 else if(i.id=='pe'){const x=dg(4);d.exp=x.length>2?x.slice(0,2)+'/'+x.slice(2):x;i.value=d.exp}
 else if(i.id=='pc'){d.cvc=dg(4);i.value=d.cvc}
 else if(i.id=='pt')d.tit=v;
 else if(i.id=='pb'){d.tel=dg(9);i.value=grp3(d.tel)}
 $('#pgb').disabled=!pgValid()});
document.addEventListener('keydown',e=>{
 if(pg.hidden||!P)return;
 if(e.key=='Escape'&&!P.busy)return cerrarPago();
 if(e.key=='Enter'&&e.target.tagName=='INPUT'){e.preventDefault();return pgPagar()}
 if(e.key!='Tab')return;
 const f=[...pg.querySelectorAll('button:not([disabled]),input:not([disabled])')];
 if(!f.length)return;const i=f.indexOf(document.activeElement);
 if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}
 else if(!e.shiftKey&&i==f.length-1){e.preventDefault();f[0].focus()}});
