
/* Página del cliente /reserva/<token>: ver, cancelar y solicitar cambios. */
const app = document.getElementById('app');
const token = location.pathname.split('/').filter(Boolean)[1] || '';
const api = '/api/reserva/' + encodeURIComponent(token);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const TZ = 'Europe/Madrid';
const HO = {
  comida: ['13:00', '13:30', '14:00', '14:30', '15:00'],
  cena: ['20:30', '21:00', '21:30', '22:00']
};
const hoy = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
const fFecha = s => new Date(s + 'T12:00:00Z').toLocaleDateString('es-ES', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
});
const fLimite = ms => new Date(ms).toLocaleString('es-ES', {
  weekday: 'long', day: 'numeric', month: 'long',
  hour: '2-digit', minute: '2-digit', timeZone: TZ
});
const eur = n => (+n || 0).toLocaleString('es-ES', {
  minimumFractionDigits: 0, maximumFractionDigits: 2
}) + ' €';
const TEL = '<a href="tel:+34967481002">967 48 10 02</a>';
let reservaActual = null;
let solicitudActual = null;

function vacio(titulo, texto) {
  app.innerHTML = `<div class="vacio"><h1>${esc(titulo)}</h1><p>${texto}</p></div>`;
}

function bloqueSolicitud(v) {
  const puede = v.estado === 'conf' && v.cancelable;
  const otra = puede ? '<button class="btn sec2" id="nueva-mod">Solicitar otro cambio</button>' : '';
  if (solicitudActual?.estado === 'pendiente') {
    const c = solicitudActual.cambios;
    return `<section class="mod-box">
      <h2>Solicitud de cambio enviada</h2>
      <p>Hemos recibido tu propuesta. Hasta que el restaurante la acepte, tu reserva sigue como aparece arriba.</p>
      ${c ? `<p><b>Has pedido:</b> ${esc(fFecha(c.fecha))}, ${c.turno === 'cena' ? 'cena' : 'comida'} a las ${esc(c.hora)}, ${c.n} comensales.</p>` : ''}
      <span class="mod-status pending">Pendiente de revisión</span>
    </section>`;
  }
  if (solicitudActual?.estado === 'aceptada') {
    return `<section class="mod-box">
      <h2>Modificación aceptada</h2>
      <p>El restaurante ha aceptado tu solicitud. Los datos que aparecen arriba corresponden a tu reserva actualizada.</p>
      <span class="mod-status accepted">Aceptada</span>
      ${otra}
    </section>`;
  }
  if (solicitudActual?.estado === 'rechazada') {
    return `<section class="mod-box">
      <h2>Solicitud no aceptada</h2>
      <p>El restaurante no ha podido aceptar los cambios. Tu reserva original se mantiene.</p>
      <span class="mod-status rejected">Rechazada</span>
      ${otra}
    </section>`;
  }
  if (!puede) return '';

  return `<section class="mod-box" id="mod-box">
    <h2>¿Necesitas cambiar tu reserva?</h2>
    <p>Puedes pedir otra fecha, turno, hora, número de comensales u observaciones. El restaurante te confirmará si es posible y te asignará mesa.</p>
    <button class="btn sec2" id="abrir-mod">Solicitar modificación</button>
    <form id="form-mod" hidden>
      <label>Fecha
        <input type="date" name="fecha" min="${hoy()}" value="${esc(v.fecha)}" required>
      </label>
      <label>Turno
        <select name="turno">
          <option value="comida" ${v.turno === 'comida' ? 'selected' : ''}>Comida</option>
          <option value="cena" ${v.turno === 'cena' ? 'selected' : ''}>Cena</option>
        </select>
      </label>
      <label>Hora
        <select name="hora">${HO[v.turno].map(h =>
          `<option value="${h}" ${h === v.hora ? 'selected' : ''}>${h}</option>`
        ).join('')}</select>
      </label>
      <label>Comensales
        <input type="number" name="comensales" min="1" max="20" value="${v.comensales}" required>
      </label>
      <label>Observaciones (opcional)
        <textarea name="obs" maxlength="300" rows="3" placeholder="Alergias, trona, celebración…">${esc(v.obs)}</textarea>
      </label>
      <p class="mod-hint" id="mod-hint" aria-live="polite"></p>
      <p class="mod-help">Enviar esta solicitud no cambia tu reserva actual. Espera la respuesta del restaurante.</p>
      <div class="mod-actions">
        <button type="button" class="btn sec2" id="cerrar-mod">Volver</button>
        <button type="submit" class="btn" id="enviar-mod">Enviar solicitud</button>
      </div>
      <p class="err" id="mod-error" role="alert"></p>
    </form>
  </section>`;
}

function vista(v, error = '') {
  reservaActual = v;
  const pasada = v.estado !== 'canc' && !v.cancelable;
  const est = v.estado === 'canc' ? ['canc', 'Cancelada']
    : pasada ? ['pasada', 'Finalizada']
    : v.estado === 'pend' ? ['pend', 'Pendiente de pago']
    : ['conf', 'Confirmada'];

  let nota = '', acc = '';
  if (v.estado === 'canc') {
    nota = v.cancelada?.reintegro
      ? `<div class="nota ok">Reserva cancelada. Te devolveremos el depósito de <b>${eur(v.reintegrado)}</b> al mismo medio de pago (puede tardar unos días hábiles en aparecer).</div>`
      : `<div class="nota">Reserva cancelada${v.pagado > 0 ? '. Al cancelar fuera de plazo, el depósito no se devuelve.' : '.'}</div>`;
  } else if (v.cancelable) {
    nota = v.reintegrable
      ? `<div class="nota">Puedes cancelar <b>con devolución del depósito (${eur(v.pagado)})</b> hasta el <b>${esc(fLimite(v.limite))}</b> (${v.horasPlazo} h antes).</div>`
      : v.pagado > 0
        ? `<div class="nota">El plazo de cancelación gratuita (${v.horasPlazo} h antes) ya ha pasado. Si cancelas ahora, <b>no se devuelve el depósito</b>.</div>`
        : '';
    acc = `<div class="acciones"><button class="btn sec2" id="cancelar">Cancelar reserva</button></div>`;
  } else {
    nota = `<div class="nota">Esta reserva ya ha pasado. ¡Gracias por visitarnos!</div>`;
  }

  app.innerHTML = `<section class="card">
    <span class="estado ${est[0]}">${est[1]}</span>
    <h1>${esc(fFecha(v.fecha))}</h1>
    <p class="hora">${esc(v.hora)} h · ${v.turno === 'cena' ? 'Cena' : 'Comida'}</p>
    <dl>
      <dt>A nombre de</dt><dd>${esc(v.nombre)}</dd>
      <dt>Comensales</dt><dd>${v.comensales}</dd>
      ${v.mesas.length ? `<dt>Mesa</dt><dd>${esc(v.mesas.join(' + '))}</dd>` : ''}
      ${v.pagado > 0 ? `<dt>Depósito pagado</dt><dd>${eur(v.pagado)}</dd>` : ''}
      ${v.obs ? `<dt>Observaciones</dt><dd>${esc(v.obs)}</dd>` : ''}
    </dl>
    ${nota}${acc}
    <p class="err" role="alert">${esc(error)}</p>
    ${bloqueSolicitud(v)}
    <p><small>¿Necesitas ayuda? Llámanos al ${TEL}.</small></p>
  </section>`;

  const cancelar = document.getElementById('cancelar');
  if (cancelar) cancelar.onclick = () => confirmar(v);

  const abrir = () => {
    const form = document.getElementById('form-mod');
    if (!form) return;
    form.hidden = false;
    document.getElementById('abrir-mod')?.setAttribute('hidden', '');
    form.querySelector('[name="fecha"]').focus();
  };
  document.getElementById('abrir-mod')?.addEventListener('click', abrir);
  document.getElementById('nueva-mod')?.addEventListener('click', () => {
    solicitudActual = null;
    vista(v);
    abrir();
  });
  document.getElementById('cerrar-mod')?.addEventListener('click', () => {
    document.getElementById('form-mod').hidden = true;
    document.getElementById('abrir-mod')?.removeAttribute('hidden');
  });

  const form = document.getElementById('form-mod');
  if (form) {
    form.querySelector('[name="turno"]').addEventListener('change', e => {
      const horas = HO[e.target.value];
      form.querySelector('[name="hora"]').innerHTML =
        horas.map(h => `<option value="${h}">${h}</option>`).join('');
    });
    form.addEventListener('submit', enviarSolicitud);
    form.addEventListener('change', () => comprobarHueco(form, v));
    form.querySelector('[name="comensales"]').addEventListener('input', () => comprobarHueco(form, v));
    comprobarHueco(form, v);
  }
}

/* Orientativo: consulta la ocupación del turno pedido (su propia reserva cuenta como libre).
   La decisión final y la asignación de mesa las hace el servidor al aceptar. */
let huecoSeq = 0;
async function comprobarHueco(form, v) {
  const hint = document.getElementById('mod-hint'), btn = document.getElementById('enviar-mod');
  const fd = new FormData(form), fecha = fd.get('fecha'), turno = fd.get('turno'), n = Number(fd.get('comensales'));
  if (!fecha || !(n >= 1)) { hint.textContent = ''; return; }
  const seq = ++huecoSeq;
  hint.className = 'mod-hint'; hint.textContent = 'Comprobando disponibilidad…';
  try {
    const d = await fetch(`/api/availability?fecha=${encodeURIComponent(fecha)}&turno=${encodeURIComponent(turno)}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject());
    if (seq !== huecoSeq) return;
    const mismo = fecha === v.fecha && turno === v.turno;
    const propias = new Set(mismo ? d.mesas.filter(t => v.mesas.includes(t.n)).map(t => t.id) : []);
    const ocupadas = new Set(d.ocupadas.filter(id => !propias.has(id)));
    const pax = d.comensales - (mismo ? v.comensales : 0);
    const zonas = {};
    d.mesas.filter(t => !ocupadas.has(t.id) && !d.cerrado[t.z] && t.z !== 'terraza')
      .forEach(t => zonas[t.z] = (zonas[t.z] || 0) + t.cap);
    const lleno = pax + n > d.aforo, sinMesa = !Object.values(zonas).some(c => c >= n);
    btn.disabled = lleno;
    if (lleno) { hint.className = 'mod-hint no'; hint.textContent = 'Ese turno está completo para tantos comensales. Prueba otra hora o fecha.'; }
    else if (sinMesa) { hint.className = 'mod-hint warn'; hint.textContent = 'Ahora mismo no vemos mesas libres para ese grupo. Puedes enviarla igualmente y el restaurante lo revisará.'; }
    else { hint.className = 'mod-hint ok'; hint.textContent = 'Hay sitio ahora mismo. El restaurante confirmará el cambio.'; }
  } catch {
    if (seq !== huecoSeq) return;
    btn.disabled = false; hint.textContent = '';
  }
}

async function enviarSolicitud(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const btn = document.getElementById('enviar-mod');
  const error = document.getElementById('mod-error');
  const fd = new FormData(form);
  const payload = {
    fecha: fd.get('fecha'),
    turno: fd.get('turno'),
    hora: fd.get('hora'),
    comensales: Number(fd.get('comensales')),
    obs: fd.get('obs')
  };
  btn.disabled = true;
  btn.textContent = 'Enviando…';
  error.textContent = '';
  try {
    const r = await fetch(api + '/modificacion', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'No se pudo enviar la solicitud.');
    solicitudActual = { estado: 'pendiente', creada: Date.now(),
      cambios: { fecha: payload.fecha, turno: payload.turno, hora: payload.hora, n: payload.comensales } };
    vista(reservaActual);
  } catch (err) {
    error.textContent = err.message || 'Sin conexión. Inténtalo de nuevo.';
    btn.disabled = false;
    btn.textContent = 'Enviar solicitud';
  }
}

function confirmar(v) {
  const aviso = v.reintegrable
    ? `Se cancelará tu reserva y te devolveremos ${eur(v.pagado)}.`
    : v.pagado > 0
      ? 'Se cancelará tu reserva y NO se devolverá el depósito (fuera de plazo).'
      : 'Se cancelará tu reserva.';
  const a = app.querySelector('.acciones');
  a.innerHTML = `<p style="width:100%;margin:0 0 6px"><b>¿Seguro?</b> ${esc(aviso)}</p>
    <button class="btn peligro" id="si">Sí, cancelar</button>
    <button class="btn sec2" id="no">No, mantener</button>`;
  document.getElementById('no').onclick = () => vista(v);
  document.getElementById('si').onclick = async e => {
    e.target.disabled = true;
    e.target.textContent = 'Cancelando…';
    try {
      const r = await fetch(api + '/cancel', { method: 'POST' });
      const d = await r.json();
      if (!r.ok) return vista(v, d.error || 'No se pudo cancelar.');
      solicitudActual = null;
      vista(d);
    } catch {
      vista(v, 'Sin conexión. Inténtalo de nuevo.');
    }
  };
}

(async () => {
  if (!token) return vacio('Enlace no válido', `Revisa el enlace del email de tu reserva o llámanos al ${TEL}.`);
  try {
    const r = await fetch(api, { cache: 'no-store' });
    if (r.status === 404) return vacio('Reserva no encontrada', `Revisa que el enlace esté completo o llámanos al ${TEL}.`);
    if (!r.ok) throw new Error('No se pudo cargar la reserva.');
    const v = await r.json();
    const s = await fetch(api + '/modificacion', { cache: 'no-store' })
      .then(x => x.ok ? x.json() : null).catch(() => null);
    solicitudActual = s?.solicitud?.estado === 'cancelada' ? null : (s?.solicitud || null);
    vista(v);
  } catch {
    vacio('No pudimos cargar tu reserva', `Inténtalo de nuevo en un momento o llámanos al ${TEL}.`);
  }
})();
