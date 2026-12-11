import { store, json, getConfig, reservasDelDia, paxUsed, saveReserva, liberarMesas } from './db.js';
import { validate } from './rules.js';
import { adminModificaciones, cerrarSolicitudPendiente } from './modificaciones.js';
import { adminConfig } from './config.js';

/*
  API privada del panel. Solo se llega desde panel.js con sesión válida:
  GET  /p/<slug>/api/reservas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD   (máx. 62 días)
  POST /p/<slug>/api/reservas/<id>/estado    { d, e: 'lleg'|'nosh'|'canc' }
  POST /p/<slug>/api/reservas/<id>/devolver  { d, importe }
  GET|POST /p/<slug>/api/config              plano de mesas y ajustes (ver config.js)
*/
const DIA = /^\d{4}-\d{2}-\d{2}$/, UUID = /^[0-9a-f-]{36}$/i;
const sig = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const limpia = ({ token, ...r }) => r;   // el panel no necesita el token del cliente

export async function adminApi(req, [recurso, id, accion]) {
  if (recurso === 'config' && !id) return adminConfig(req);
  if (recurso === 'modificaciones') {
    return adminModificaciones(req, [id, accion]);
  }
  if (recurso !== 'reservas') return json({ error: 'No encontrado.' }, 404);

  // Alta de reserva manual desde el panel. Se guarda en el mismo almacén que las online.
  if (req.method === 'POST' && !id) {
    if (!(req.headers.get('content-type') || '').includes('application/json')) return json({ error: 'Petición no válida.' }, 415);
    const raw = await req.json().catch(() => null);
    if (!raw) return json({ error: 'Petición no válida.' }, 400);

    const clean = (v, max) => String(v ?? '').trim().slice(0, max);
    const b = {
      fecha: clean(raw.fecha, 10), turno: clean(raw.turno, 10), hora: clean(raw.hora, 5),
      n: Number(raw.n), mesas: Array.isArray(raw.mesas) ? raw.mesas.map(Number) : [],
      nombre: clean(raw.nombre, 80), telefono: clean(raw.telefono, 20) || '—',
      email: '', obs: clean(raw.obs, 300), consentimiento: true
    };
    const cfg = await getConfig();
    const used = paxUsed(await reservasDelDia(b.fecha), b.turno);
    const error = validate(b, cfg, used);
    if (error) return json({ error }, 400);
    const zonasCerradas = b.mesas.some(id => {
      const mesa = cfg.tables.find(t => t.id === id);
      return mesa && cfg.settings[`${mesa.z}C`];
    });
    if (zonasCerradas) return json({ error: 'La zona seleccionada está cerrada y no admite reservas.' }, 409);

    const idNuevo = crypto.randomUUID(), slots = store('slots'), tomadas = [];
    try {
      for (const mesa of b.mesas) {
        const key = `${b.fecha}/${b.turno}/${mesa}`;
        const result = await slots.setJSON(key, { id: idNuevo }, { onlyIfNew: true });
        if (!result.modified) {
          await Promise.all(tomadas.map(k => slots.delete(k)));
          return json({ error: 'Esa mesa acaba de ser reservada. Actualiza el panel y elige otra.' }, 409);
        }
        tomadas.push(key);
      }
      const reserva = {
        id: idNuevo, d: b.fecha, t: b.turno, h: b.hora, n: b.n, m: b.mesas,
        nom: b.nombre, tel: b.telefono, email: '', obs: b.obs,
        paid: 0, ref: 0, e: 'conf', manual: true, source: 'panel', created: Date.now()
      };
      await saveReserva(reserva);
      return json({ reserva }, 201);
    } catch (e) {
      await Promise.all(tomadas.map(k => slots.delete(k)));
      throw e;
    }
  }

  if (req.method === 'GET' && !id) {
    const u = new URL(req.url), desde = u.searchParams.get('desde'), hasta = u.searchParams.get('hasta') || desde;
    if (!DIA.test(desde || '') || !DIA.test(hasta || '') || hasta < desde) return json({ error: 'Fechas no válidas.' }, 400);
    const dias = [];
    for (let f = desde; f <= hasta && dias.length < 62; f = sig(f, 1)) dias.push(f);
    const rs = (await Promise.all(dias.map(reservasDelDia))).flat();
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
      if (b.e === 'canc') { r.canc = { at: Date.now(), reintegro: false, importe: 0, por: 'restaurante' }; await liberarMesas(r); await cerrarSolicitudPendiente(r.id); }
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
