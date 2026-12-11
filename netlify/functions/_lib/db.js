import { getStore } from '@netlify/blobs';

// Stores: config (mesas+ajustes) · slots (una clave por mesa/turno/día) · res (reservas por día)
export const store = name => getStore({ name, consistency: 'strong' });
export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const mk = (id, n, z, x, y, cap) => ({ id, n, z, x, y, cap, min: Math.ceil(cap / 2) });
const DEFAULTS = {
  settings: { price: 10, hours: 24, aforo: 60, terr: false },
  tables: [
    mk(1,'S1','salon',30,40,2), mk(2,'S2','salon',130,40,2), mk(3,'S3','salon',230,40,4),
    mk(4,'S4','salon',30,120,4), mk(5,'S5','salon',150,120,4), mk(6,'S6','salon',270,120,6),
    mk(7,'S7','salon',30,200,8), mk(8,'S8','salon',170,200,10), mk(9,'S9','salon',300,200,4),
    mk(10,'B1','bar',440,40,2), mk(11,'B2','bar',510,40,2), mk(12,'B3','bar',440,120,2), mk(13,'B4','bar',510,120,2),
    mk(14,'T1','terraza',30,320,4), mk(15,'T2','terraza',150,320,4), mk(16,'T3','terraza',270,320,6)
  ]
};

export async function getConfig() {
  const s = store('config');
  let c = await s.get('main', { type: 'json' });
  if (!c) { await s.setJSON('main', DEFAULTS, { onlyIfNew: true }); c = DEFAULTS; }
  return c;
}

export async function dayReservations(fecha) {
  const s = store('res');
  const { blobs } = await s.list({ prefix: `${fecha}/` });
  const all = await Promise.all(blobs.map(b => s.get(b.key, { type: 'json' })));
  return all.filter(Boolean);
}

// Índice token → reserva (el enlace del cliente solo trae el token; las reservas se guardan por día/id)
export async function findByToken(token) {
  if (!/^[0-9a-f-]{36}$/i.test(String(token || ''))) return null;
  const ref = await store('tokens').get(token, { type: 'json' });
  if (!ref) return null;
  const r = await store('res').get(`${ref.d}/${ref.id}`, { type: 'json' });
  return r && r.token === token ? r : null;
}
export const saveReserva = r => store('res').setJSON(`${r.d}/${r.id}`, r);

export const paxUsed =(rs, turno) =>
  rs.filter(r => r.t === turno && r.e !== 'canc').reduce((a, r) => a + r.n, 0);

// Libera las mesas de una reserva (solo las claves que siguen siendo suyas)
export async function liberarMesas(r) {
  const s = store('slots');
  await Promise.all(r.m.map(async m => {
    const k = `${r.d}/${r.t}/${m}`, v = await s.get(k, { type: 'json' });
    if (v?.id === r.id) await s.delete(k);
  }));
}

// Reservas sin pagar que llevan más de PEND_MIN minutos: caducan y sueltan sus mesas.
// Se llama "en perezoso" desde todo lo que lee ocupación de un día (disponibilidad, alta, panel, cambios).
export const PEND_MIN = 15;
export async function reservasDelDia(fecha) {
  const rs = await dayReservations(fecha), lim = Date.now() - PEND_MIN * 60e3;
  await Promise.all(rs.filter(r => r.e === 'pend' && (r.created || 0) < lim).map(async r => {
    r.e = 'canc';
    r.canc = { at: Date.now(), reintegro: false, importe: 0, por: 'caducada' };
    await saveReserva(r);
    await liberarMesas(r);
  }));
  return rs;
}
