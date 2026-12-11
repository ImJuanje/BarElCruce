import { store, json, getConfig, reservasDelDia, paxUsed, saveReserva } from './_lib/db.js';
import { reservaUrl } from './_lib/reserva.js';
import { validate } from './_lib/rules.js';

const clean = (v, max) => String(v ?? '').trim().slice(0, max);

// POST /api/reservations  → crea la reserva en estado "pend" (pendiente de pago)
export default async req => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const raw = await req.json().catch(() => null);
  if (!raw) return json({ error: 'Petición no válida.' }, 400);

  const b = {
    fecha: clean(raw.fecha, 10), turno: clean(raw.turno, 10), hora: clean(raw.hora, 5),
    n: Number(raw.n), mesas: Array.isArray(raw.mesas) ? raw.mesas.map(Number) : [],
    nombre: clean(raw.nombre, 80), telefono: clean(raw.telefono, 20), email: clean(raw.email, 120),
    obs: clean(raw.obs, 300), consentimiento: raw.consentimiento === true
  };

  const cfg = await getConfig();
  const used = paxUsed(await reservasDelDia(b.fecha), b.turno);
  const err = validate(b, cfg, used);
  if (err) return json({ error: err }, 400);

  // Bloqueo atómico: una clave por mesa; onlyIfNew falla si otra reserva la cogió antes
  const id = crypto.randomUUID(), slots = store('slots'), taken = [];
  for (const m of b.mesas) {
    const key = `${b.fecha}/${b.turno}/${m}`;
    const r = await slots.setJSON(key, { id }, { onlyIfNew: true });
    if (!r.modified) {
      await Promise.all(taken.map(k => slots.delete(k)));
      return json({ error: 'Esa mesa acaba de ser reservada. Elige otra.' }, 409);
    }
    taken.push(key);
  }

  const reserva = {
    id, token: crypto.randomUUID(), d: b.fecha, t: b.turno, h: b.hora, n: b.n, m: b.mesas,
    nom: b.nombre, tel: b.telefono, email: b.email, obs: b.obs,
    paid: 0, ref: 0, e: 'pend', consent: { ok: true, at: Date.now() }, created: Date.now()
  };
  await saveReserva(reserva);

  // Segunda comprobación de aforo: si dos reservas entraron a la vez y entre las dos se pasan, la última se retira
  if (paxUsed(await reservasDelDia(b.fecha), b.turno) > cfg.settings.aforo) {
    await store('res').delete(`${b.fecha}/${id}`);
    await Promise.all(taken.map(k => slots.delete(k)));
    return json({ error: 'Se acaba de completar el turno. Prueba otra hora o fecha.' }, 409);
  }
  await store('tokens').setJSON(reserva.token, { d: b.fecha, id });
  return json({ id, token: reserva.token, url: reservaUrl(req, reserva.token), deposito: b.n * cfg.settings.price }, 201);
};
export const config = { path: '/api/reservations' };
