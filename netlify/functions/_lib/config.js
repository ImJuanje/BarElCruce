import { store, json, getConfig } from './db.js';

/*
  Plano de mesas y ajustes del restaurante (store "config", clave "main").
  GET  /p/<slug>/api/config            → { settings, tables }
  POST /p/<slug>/api/config            { settings?, tables? }  (lo que no se mande, se conserva)
*/
const ZONAS = ['salon', 'bar', 'terraza'];
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const hoy = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

function validarAjustes(s, prev) {
  const out = { ...prev };
  const reglas = { price: [0, 500], hours: [0, 168], aforo: [1, 500] };
  for (const [k, [lo, hi]] of Object.entries(reglas)) {
    if (s[k] === undefined) continue;
    const v = num(s[k], lo, hi);
    if (v === null) return { error: `Valor no válido en «${k}» (entre ${lo} y ${hi}).` };
    out[k] = k === 'price' ? Math.round(v * 100) / 100 : Math.round(v);
  }
  for (const k of ['salonC', 'barC', 'terr']) if (s[k] !== undefined) out[k] = s[k] === true;
  return { ok: out };
}

function validarMesas(ts) {
  if (!Array.isArray(ts) || !ts.length || ts.length > 60) return { error: 'El plano debe tener entre 1 y 60 mesas.' };
  const ids = new Set(), nombres = new Set(), out = [];
  for (const t of ts) {
    const id = num(t?.id, 1, 9999), n = String(t?.n ?? '').trim().slice(0, 10);
    const cap = num(t?.cap, 1, 30), min = num(t?.min, 1, 30), x = num(t?.x, 0, 600), y = num(t?.y, 0, 400);
    if (!Number.isInteger(id) || ids.has(id)) return { error: 'Hay mesas con identificador repetido o no válido.' };
    if (!n) return { error: 'Todas las mesas necesitan nombre.' };
    if (nombres.has(n.toLowerCase())) return { error: `Hay dos mesas llamadas «${n}».` };
    if (!ZONAS.includes(t.z)) return { error: `La mesa ${n} no tiene una zona válida.` };
    if (!Number.isInteger(cap) || !Number.isInteger(min) || min > cap) return { error: `La capacidad de ${n} no es válida (mínimo ≤ máximo, de 1 a 30).` };
    if (x === null || y === null) return { error: `La posición de ${n} no es válida.` };
    ids.add(id); nombres.add(n.toLowerCase());
    out.push({ id, n, z: t.z, x: Math.round(x), y: Math.round(y), cap, min, ...(t.v ? { v: true } : {}) });
  }
  return { ok: out };
}

// Mesas que tienen reservas activas de hoy en adelante (no se pueden borrar)
async function mesasConReservas(ids) {
  if (!ids.length) return [];
  const { blobs } = await store('slots').list({}), h = hoy(), quitar = new Set(ids), usadas = new Set();
  for (const { key } of blobs) {
    const [fecha, , mesa] = key.split('/');
    if (fecha >= h && quitar.has(+mesa)) usadas.add(+mesa);
  }
  return [...usadas];
}

export async function adminConfig(req) {
  const cfg = await getConfig();
  if (req.method === 'GET') return json({ settings: cfg.settings, tables: cfg.tables });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  if (!(req.headers.get('content-type') || '').includes('application/json')) return json({ error: 'Petición no válida.' }, 415);
  const b = await req.json().catch(() => null);
  if (!b) return json({ error: 'Petición no válida.' }, 400);

  const nueva = { settings: cfg.settings, tables: cfg.tables };
  if (b.settings) {
    const r = validarAjustes(b.settings, cfg.settings);
    if (r.error) return json({ error: r.error }, 400);
    nueva.settings = r.ok;
  }
  if (b.tables) {
    const r = validarMesas(b.tables);
    if (r.error) return json({ error: r.error }, 400);
    const quedan = new Set(r.ok.map(t => t.id));
    const borradas = cfg.tables.filter(t => !quedan.has(t.id));
    const ocupadas = await mesasConReservas(borradas.map(t => t.id));
    if (ocupadas.length) {
      const nom = ocupadas.map(id => cfg.tables.find(t => t.id === id).n).join(', ');
      return json({ error: `No puedes eliminar ${nom}: tiene reservas de hoy en adelante. Muévelas o cancélalas antes.` }, 409);
    }
    nueva.tables = r.ok;
  }
  await store('config').setJSON('main', { ...cfg, ...nueva, updated: Date.now() });
  return json(nueva);
}
