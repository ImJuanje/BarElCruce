import { store, json, getConfig, reservasDelDia, paxUsed, saveReserva, findByToken, liberarMesas } from './db.js';
import { validate, HO } from './rules.js';
import { madridEpoch } from './reserva.js';

/*
  Solicitudes de modificación (el cliente pide, el restaurante decide).
  Store "modificaciones":
    pend/<reservaId>              → la solicitud pendiente (máx. 1 por reserva; onlyIfNew lo garantiza)
    hist/<reservaId>/<ts>         → solicitudes resueltas: aceptada | rechazada | cancelada
    lock/<reservaId>              → candado mientras se acepta/rechaza (evita doble aceptación)
*/
const DIA = /^\d{4}-\d{2}-\d{2}$/, UUID = /^[0-9a-f-]{36}$/i;
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const st = () => store('modificaciones');
const sinToken = ({ token, ...x }) => x;

async function archivar(sol, estado, extra = {}) {
  const s = st(), fin = Date.now();
  await s.setJSON(`hist/${sol.reservaId}/${String(fin).padStart(15, '0')}`, { ...sol, ...extra, estado, resuelta: fin });
  await s.delete(`pend/${sol.reservaId}`);
}

// ---------- Cliente ----------
export async function estadoSolicitud(r) {
  const s = st(), p = await s.get(`pend/${r.id}`, { type: 'json' });
  if (p) return { estado: 'pendiente', creada: p.creada, cambios: p.cambios };
  const { blobs } = await s.list({ prefix: `hist/${r.id}/` });
  if (!blobs.length) return null;
  const u = await s.get(blobs.map(b => b.key).sort().at(-1), { type: 'json' });
  return u && { estado: u.estado, creada: u.creada, resuelta: u.resuelta };
}

export async function crearSolicitud(r, raw) {
  if (r.e !== 'conf' || madridEpoch(r.d, r.h) <= Date.now())
    return json({ error: 'Esta reserva ya no admite cambios. Llámanos si necesitas algo.' }, 409);

  const c = {
    fecha: clean(raw.fecha, 10), turno: clean(raw.turno, 10), hora: clean(raw.hora, 5),
    n: Number(raw.comensales), obs: clean(raw.obs, 300)
  };
  if (!DIA.test(c.fecha)) return json({ error: 'La fecha no es válida.' }, 400);
  if (!HO[c.turno]?.includes(c.hora)) return json({ error: 'El turno o la hora no son válidos.' }, 400);
  if (madridEpoch(c.fecha, c.hora) <= Date.now()) return json({ error: 'Esa fecha y hora ya han pasado.' }, 400);
  if (!Number.isInteger(c.n) || c.n < 1 || c.n > 20) return json({ error: 'El número de comensales no es válido.' }, 400);
  if (c.fecha === r.d && c.turno === r.t && c.hora === r.h && c.n === r.n && c.obs === (r.obs || ''))
    return json({ error: 'No has cambiado nada respecto a tu reserva.' }, 400);

  const sol = {
    id: r.id, reservaId: r.id, token: r.token, creada: Date.now(), estado: 'pendiente',
    nombre: r.nom, telefono: r.tel, pagado: r.paid - r.ref,
    original: { fecha: r.d, turno: r.t, hora: r.h, comensales: r.n, mesas: [...r.m], obs: r.obs || '' },
    cambios: c
  };
  const { modified } = await st().setJSON(`pend/${r.id}`, sol, { onlyIfNew: true });
  if (!modified) return json({ error: 'Ya tienes una solicitud pendiente de revisar.' }, 409);
  return json({ ok: true, estado: 'pendiente' }, 201);
}

// Al cancelar la reserva (cliente o panel) se cierra su solicitud pendiente
export async function cerrarSolicitudPendiente(reservaId) {
  const p = await st().get(`pend/${reservaId}`, { type: 'json' });
  if (p) await archivar(p, 'cancelada', { motivo: 'Reserva cancelada' });
}

// ---------- Asignación automática de mesas ----------
function elegirMesas(cfg, n, libres, originales) {
  const abierta = t => !cfg.settings[`${t.z}C`] && (t.z !== 'terraza' || cfg.settings.terr);
  const disp = cfg.tables.filter(t => abierta(t) && libres.has(t.id));
  const cabe = ms => { const cap = ms.reduce((a, t) => a + t.cap, 0), min = ms.reduce((a, t) => a + t.min, 0); return min <= n && n <= cap; };

  // 1) Si sus mesas de siempre siguen libres y sirven, se las queda
  const prev = originales.map(id => disp.find(t => t.id === id));
  if (prev.length && prev.every(Boolean) && new Set(prev.map(t => t.z)).size === 1 && cabe(prev)) return [...originales];

  // 2) Combinación de una misma zona con menos mesas y menos sillas vacías
  let mejor = null;
  const zonas = {};
  disp.forEach(t => (zonas[t.z] ||= []).push(t));
  for (const ms of Object.values(zonas)) {
    const orden = [...ms].sort((a, b) => a.cap - b.cap);
    const buscar = (i, el, cap) => {
      if (mejor && el.length > mejor.ids.length) return;
      if (cap >= n) {
        if (cabe(el)) {
          const exc = cap - n;
          if (!mejor || el.length < mejor.ids.length || exc < mejor.exc) mejor = { ids: el.map(t => t.id), exc };
        }
        return;
      }
      if (el.length >= 4) return;
      for (let k = i; k < orden.length; k++) buscar(k + 1, [...el, orden[k]], cap + orden[k].cap);
    };
    buscar(0, [], 0);
  }
  return mejor?.ids || null;
}

// ---------- Panel ----------
async function conCandado(id, fn) {
  const s = st(), k = `lock/${id}`;
  let { modified } = await s.setJSON(k, { at: Date.now() }, { onlyIfNew: true });
  if (!modified) {
    const l = await s.get(k, { type: 'json' });
    if (l && Date.now() - l.at < 60e3) return json({ error: 'Esta solicitud ya se está procesando.' }, 409);
    await s.setJSON(k, { at: Date.now() });              // candado caducado (fallo anterior)
  }
  try { return await fn(); } finally { await s.delete(k).catch(() => {}); }
}

export async function adminModificaciones(req, [id, accion]) {
  const s = st();

  if (req.method === 'GET' && !id) {
    const { blobs } = await s.list({ prefix: 'pend/' });
    const rows = (await Promise.all(blobs.map(b => s.get(b.key, { type: 'json' })))).filter(Boolean);
    return json({ solicitudes: rows.sort((a, b) => a.creada - b.creada).map(sinToken) });
  }

  if (req.method !== 'POST' || !UUID.test(id || '') || !['aceptar', 'rechazar'].includes(accion))
    return json({ error: 'Ruta no encontrada.' }, 404);

  return conCandado(id, async () => {
    const sol = await s.get(`pend/${id}`, { type: 'json' });
    if (!sol) return json({ error: 'La solicitud ya no está pendiente.' }, 409);

    if (accion === 'rechazar') { await archivar(sol, 'rechazada'); return json({ ok: true, estado: 'rechazada' }); }

    const r = await findByToken(sol.token);
    if (!r || r.e !== 'conf') {
      await archivar(sol, 'cancelada', { motivo: 'La reserva ya no está activa' });
      return json({ error: 'La reserva ya no está activa; la solicitud se ha cerrado.' }, 409);
    }
    const c = sol.cambios, cfg = await getConfig();
    if (madridEpoch(c.fecha, c.hora) <= Date.now()) return json({ error: 'La fecha solicitada ya ha pasado. Recházala.' }, 409);

    // Aforo: se descuenta la propia reserva si se queda en el mismo turno
    const mismoTurno = r.d === c.fecha && r.t === c.turno;
    const usados = paxUsed(await reservasDelDia(c.fecha), c.turno) - (mismoTurno ? r.n : 0);

    // Mesas libres en el turno destino (las suyas cuentan como libres)
    const slots = store('slots'), libres = new Set();
    await Promise.all(cfg.tables.map(async t => {
      const v = await slots.get(`${c.fecha}/${c.turno}/${t.id}`, { type: 'json' });
      if (!v || v.id === r.id) libres.add(t.id);
    }));
    const mesas = elegirMesas(cfg, c.n, libres, mismoTurno ? r.m : []);
    if (!mesas) return json({ error: `No hay mesas libres para ${c.n} comensales en ese turno.` }, 409);

    const error = validate({ fecha: c.fecha, turno: c.turno, hora: c.hora, n: c.n, mesas,
      nombre: r.nom, telefono: r.tel, consentimiento: true }, cfg, usados);
    if (error) return json({ error }, 409);

    // 1) Bloquear las mesas nuevas
    const tomadas = [];
    const soltar = () => Promise.all(tomadas.map(async k => {
      const v = await slots.get(k, { type: 'json' }); if (v?.id === r.id) await slots.delete(k);
    }));
    for (const m of mesas) {
      const k = `${c.fecha}/${c.turno}/${m}`;
      if (mismoTurno && r.m.includes(m)) continue;
      const { modified } = await slots.setJSON(k, { id: r.id }, { onlyIfNew: true });
      if (!modified) { await soltar(); return json({ error: 'Una mesa se acaba de ocupar. Vuelve a intentarlo.' }, 409); }
      tomadas.push(k);
    }

    // 2) Guardar la reserva nueva (si falla aquí, se deshace todo y la original queda intacta)
    const antes = { ...r, m: [...r.m] };
    const nueva = { ...r, d: c.fecha, t: c.turno, h: c.hora, n: c.n, m: mesas, obs: c.obs, modificada: Date.now() };
    try {
      await saveReserva(nueva);
      if (antes.d !== nueva.d) await store('tokens').setJSON(r.token, { d: nueva.d, id: r.id });
    } catch (e) {
      if (antes.d !== nueva.d) await store('res').delete(`${nueva.d}/${r.id}`).catch(() => {});
      await soltar().catch(() => {});
      return json({ error: 'No se pudo guardar el cambio. La reserva original no se ha tocado.' }, 500);
    }

    // 3) Limpieza: la reserva ya está actualizada; esto no se deshace
    try {
      if (antes.d !== nueva.d) await store('res').delete(`${antes.d}/${r.id}`);
      await liberarMesas({ ...antes, m: antes.m.filter(m => !(mismoTurno && mesas.includes(m))) });
      await archivar(sol, 'aceptada', { mesasAsignadas: mesas });
    } catch (e) { console.error('modificación aplicada, limpieza incompleta', id, e); }

    return json({ ok: true, estado: 'aceptada', reserva: sinToken(nueva) });
  });
}
