import { json, getConfig, findByToken, saveReserva, liberarMesas, PEND_MIN } from './_lib/db.js';
import { vistaPublica, activa } from './_lib/reserva.js';
import { crearSolicitud, estadoSolicitud, cerrarSolicitudPendiente } from './_lib/modificaciones.js';

/*
  Zona del cliente, accesible solo con el enlace personal de su reserva.
  GET  /api/reserva/<token>          → estado y datos de la reserva
  POST /api/reserva/<token>/cancel   → cancela; con reintegro solo si se hace dentro del plazo
  GET  /api/reserva/<token>/modificacion → estado de la última solicitud de cambio
  POST /api/reserva/<token>/modificacion → pide un cambio (no modifica la reserva)
  El token es un UUID aleatorio (no adivinable). Cualquier fallo responde igual (404) para no
  revelar si un token existe.
*/
const noStore = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
const out = (data, status = 200) => {
  const r = json(data, status);
  Object.entries(noStore).forEach(([k, v]) => r.headers.set(k, v));
  return r;
};

export default async req => {
  const [, , token, accion] = new URL(req.url).pathname.split('/').filter(Boolean);
  const r = await findByToken(token);
  if (!r) return out({ error: 'Reserva no encontrada.' }, 404);
  const cfg = await getConfig();

  if (req.method === 'GET' && !accion) return out(vistaPublica(r, cfg));

  if (req.method === 'GET' && accion === 'modificacion') return out({ solicitud: await estadoSolicitud(r) });

  if (req.method === 'POST' && accion === 'modificacion') {
    const raw = await req.json().catch(() => null);
    if (!raw) return out({ error: 'Petición no válida.' }, 400);
    const result = await crearSolicitud(r, raw);
    Object.entries(noStore).forEach(([k, v]) => result.headers.set(k, v));
    return result;
  }

  if (req.method === 'POST' && accion === 'cancel') {
    if (r.e === 'canc') return out(vistaPublica(r, cfg));            // idempotente
    const now = Date.now(), v = vistaPublica(r, cfg, now);
    if (!activa(r) || !v.cancelable) return out({ error: 'Esta reserva ya no se puede cancelar.' }, 409);

    const reintegro = v.reintegrable;
    r.e = 'canc';
    r.ref = reintegro ? r.paid : 0;
    r.canc = { at: now, reintegro, importe: r.ref, por: 'cliente' };
    if (r.ref > 0) r.refPend = true;                                  // pendiente de devolver en la pasarela
    await saveReserva(r);

    // Libera las mesas y cierra la solicitud de cambio que hubiera pendiente
    await liberarMesas(r);
    await cerrarSolicitudPendiente(r.id);
    return out(vistaPublica(r, cfg, now));
  }
  // PAGO SIMULADO: el navegador avisa de que la pasarela ficticia aprobó el cobro.
  // Con la pasarela real esto lo hará SU WEBHOOK (verificado en servidor) y este bloque se borra.
  if (req.method === 'POST' && accion === 'pago') {
    if (r.e === 'conf') return out(vistaPublica(r, cfg));
    if (r.e !== 'pend') return out({ error: 'Esta reserva ya no admite pago.' }, 409);
    if (Date.now() - (r.created || 0) > PEND_MIN * 60e3) {          // se acabó el tiempo para pagar
      r.e = 'canc'; r.canc = { at: Date.now(), reintegro: false, importe: 0, por: 'caducada' };
      await saveReserva(r); await liberarMesas(r);
      return out({ error: `Han pasado más de ${PEND_MIN} minutos y la mesa se ha liberado. Vuelve a reservar.` }, 409);
    }
    const p = await req.json().catch(() => ({}));
    Object.assign(r, {
      e: 'conf', paid: r.n * cfg.settings.price, paidAt: Date.now(),
      pm: String(p.metodo || '').slice(0, 10), pid: String(p.id || '').slice(0, 40)
    });
    await saveReserva(r);
    return out(vistaPublica(r, cfg));
  }
  return out({ error: 'Método no permitido.' }, 405);
};
export const config = { path: '/api/reserva/*' };
