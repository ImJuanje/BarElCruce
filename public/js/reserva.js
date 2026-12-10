/* Página del cliente /reserva/<token>: ver la reserva y cancelarla. */
const app = document.getElementById('app');
const token = location.pathname.split('/').filter(Boolean)[1] || '';
const api = '/api/reserva/' + encodeURIComponent(token);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Europe/Madrid';
const fFecha = s => new Date(s + 'T12:00:00Z').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fLimite = ms => new Date(ms).toLocaleString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: TZ });
const eur = n => (+n || 0).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';
const TEL = '<a href="tel:+34967481002">967 48 10 02</a>';

function vacio(titulo, texto) {
  app.innerHTML = `<div class="vacio"><h1>${esc(titulo)}</h1><p>${texto}</p></div>`;
}

function vista(v, error = '') {
  const pasada = v.estado !== 'canc' && !v.cancelable;
  const est = v.estado === 'canc' ? ['canc', 'Cancelada'] : pasada ? ['pasada', 'Finalizada'] : v.estado === 'pend' ? ['pend', 'Pendiente de pago'] : ['conf', 'Confirmada'];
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
    <p><small>¿Necesitas cambiar algo más (hora, comensales)? Llámanos al ${TEL}.</small></p>
  </section>`;

  const b = document.getElementById('cancelar');
  if (b) b.onclick = () => confirmar(v);
}

function confirmar(v) {
  const aviso = v.reintegrable
    ? `Se cancelará tu reserva y te devolveremos ${eur(v.pagado)}.`
    : v.pagado > 0 ? 'Se cancelará tu reserva y NO se devolverá el depósito (fuera de plazo).' : 'Se cancelará tu reserva.';
  const a = app.querySelector('.acciones');
  a.innerHTML = `<p style="width:100%;margin:0 0 6px"><b>¿Seguro?</b> ${esc(aviso)}</p>
    <button class="btn peligro" id="si">Sí, cancelar</button><button class="btn sec2" id="no">No, mantener</button>`;
  document.getElementById('no').onclick = () => vista(v);
  document.getElementById('si').onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Cancelando…';
    try {
      const r = await fetch(api + '/cancel', { method: 'POST' });
      const d = await r.json();
      if (!r.ok) return vista(v, d.error || 'No se pudo cancelar.');
      vista(d);
    } catch { vista(v, 'Sin conexión. Inténtalo de nuevo.'); }
  };
}

(async () => {
  if (!token) return vacio('Enlace no válido', `Revisa el enlace del email de tu reserva o llámanos al ${TEL}.`);
  try {
    const r = await fetch(api, { cache: 'no-store' });
    if (r.status === 404) return vacio('Reserva no encontrada', `Revisa que el enlace esté completo o llámanos al ${TEL}.`);
    if (!r.ok) throw 0;
    vista(await r.json());
  } catch { vacio('No pudimos cargar tu reserva', `Inténtalo de nuevo en un momento o llámanos al ${TEL}.`); }
})();
