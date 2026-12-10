import { store, json, dayReservations, saveReserva, liberarMesas } from './db.js';

/*
  API privada del panel. Solo se llega desde panel.js con sesión válida:
  GET  /p/<slug>/api/reservas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD   (máx. 62 días)
  POST /p/<slug>/api/reservas/<id>/estado    { d, e: 'lleg'|'nosh'|'canc' }
  POST /p/<slug>/api/reservas/<id>/devolver  { d, importe }
*/
const DIA = /^\d{4}-\d{2}-\d{2}$/, UUID = /^[0-9a-f-]{36}$/i;
const sig = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const limpia = ({ token, ...r }) => r;   // el panel no necesita el token del cliente

export async function adminApi(req, [recurso, id, accion]) {
  if (recurso !== 'reservas') return json({ error: 'No encontrado.' }, 404);

  if (req.method === 'GET' && !id) {
    const u = new URL(req.url), desde = u.searchParams.get('desde'), hasta = u.searchParams.get('hasta') || desde;
    if (!DIA.test(desde || '') || !DIA.test(hasta || '') || hasta < desde) return json({ error: 'Fechas no válidas.' }, 400);
    const dias = [];
    for (let f = desde; f <= hasta && dias.length < 62; f = sig(f, 1)) dias.push(f);
    const rs = (await Promise.all(dias.map(dayReservations))).flat();
    return json({ desde, hasta: dias.at(-1), reservas: rs.map(limpia) });
  }

  if (req.method === 'POST' && id && accion) {
    if (!(req.headers.get('content-type') || '').includes('application/json')) return json({ error: 'Petición no válida.' }, 415);
    const b = await req.json().catch(() => ({}));
    if (!UUID.test(id) || !DIA.test(b.d || '')) return json({ error: 'Reserva no válida.' }, 400);
    const r = await store('res').get(`${b.d}/${id}`, { type: 'json' });
    if (!r) return json({ error: 'Reserva no encontrada.' }, 404);

    if (accion === 'estado') {
      if (!['lleg', 'nosh', 'canc'].includes(b.e)) return json({ error: 'Estado no válido.' }, 400);
      if (r.e === 'canc') return json({ error: 'La reserva ya está cancelada.' }, 409);
      r.e = b.e;
      if (b.e === 'canc') { r.canc = { at: Date.now(), reintegro: false, importe: 0, por: 'restaurante' }; await liberarMesas(r); }
    } else if (accion === 'devolver') {
      const v = Math.round(+b.importe * 100) / 100, max = r.paid - r.ref;
      if (!(v > 0 && v <= max)) return json({ error: 'Importe no válido.' }, 400);
      r.ref += v; r.refPend = true;                 // la devolución real en la pasarela queda pendiente
    } else return json({ error: 'No encontrado.' }, 404);

    await saveReserva(r);
    return json({ reserva: limpia(r) });
  }
  return json({ error: 'Método no permitido.' }, 405);
}
