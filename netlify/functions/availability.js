import { store, json, reservasDelDia, paxUsed, getConfig } from './_lib/db.js';

// GET /api/availability?fecha=YYYY-MM-DD&turno=comida|cena
export default async req => {
  const u = new URL(req.url), fecha = u.searchParams.get('fecha'), turno = u.searchParams.get('turno');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '') || !['comida', 'cena'].includes(turno))
    return json({ error: 'Parámetros no válidos.' }, 400);
  // Primero caducan las reservas sin pagar; después se leen las mesas ocupadas
  const [cfg, rs] = await Promise.all([getConfig(), reservasDelDia(fecha)]);
  const slots = await store('slots').list({ prefix: `${fecha}/${turno}/` });
  const r = json({
    ocupadas: slots.blobs.map(b => +b.key.split('/').pop()),
    comensales: paxUsed(rs, turno),
    aforo: cfg.settings.aforo,
    mesas: cfg.tables,
    cerrado: { salon: !!cfg.settings.salonC, bar: !!cfg.settings.barC },
    precio: cfg.settings.price
  });
  r.headers.set('cache-control', 'no-store');   // la ocupación nunca se cachea
  return r;
};
export const config = { path: '/api/availability' };
