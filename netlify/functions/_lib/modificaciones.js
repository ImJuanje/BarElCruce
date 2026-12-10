
import {
  store, json, getConfig, dayReservations, paxUsed,
  saveReserva, findByToken
} from './db.js';
import { validate, HO } from './rules.js';

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const solicitudes = () => store('modificaciones');

async function buscarPendiente(token) {
  const s = solicitudes();
  const { blobs } = await s.list();
  const rows = await Promise.all(
    blobs.map(b => s.get(b.key, { type: 'json' }))
  );
  return rows.find(x => x?.token === token && x.estado === 'pendiente') || null;
}

export async function estadoSolicitud(token) {
  const s = solicitudes();
  const { blobs } = await s.list();
  const rows = await Promise.all(
    blobs.map(b => s.get(b.key, { type: 'json' }))
  );
  const r = rows
    .filter(x => x?.token === token)
    .sort((a, b) => b.creada - a.creada)[0];
  return r ? { estado: r.estado, creada: r.creada } : null;
}

export async function crearSolicitud(token, raw) {
  const r = await findByToken(token);
  if (!r || !['conf', 'pend'].includes(r.e))
    return json({ error: 'Esta reserva no admite modificaciones.' }, 409);

  if (await buscarPendiente(token))
    return json({ error: 'Ya existe una solicitud pendiente.' }, 409);

  const cambios = {
    fecha: clean(raw.fecha, 10),
    turno: clean(raw.turno, 10),
    hora: clean(raw.hora, 5),
    n: Number(raw.comensales),
    obs: clean(raw.obs, 300)
  };

  if (!DIA.test(cambios.fecha) ||
      cambios.fecha < new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' }))
    return json({ error: 'La fecha solicitada no es válida.' }, 400);

  if (!HO[cambios.turno] || !HO[cambios.turno].includes(cambios.hora))
    return json({ error: 'El turno o la hora no son válidos.' }, 400);

  if (!Number.isInteger(cambios.n) || cambios.n < 1 || cambios.n > 20)
    return json({ error: 'El número de comensales no es válido.' }, 400);

  const id = crypto.randomUUID();
  await solicitudes().setJSON(id, {
    id,
    token,
    reservaId: r.id,
    original: {
      fecha: r.d, turno: r.t, hora: r.h,
      comensales: r.n, mesas: [...r.m]
    },
    cambios,
    estado: 'pendiente',
    creada: Date.now()
  });

  return json({ ok: true, estado: 'pendiente' }, 201);
}

async function elegirMesas(cfg, fecha, turno, n, reservaId) {
  const slots = store('slots');
  const libres = [];

  for (const mesa of cfg.tables) {
    if (cfg.settings[`${mesa.z}C`]) continue;
    const key = `${fecha}/${turno}/${mesa.id}`;
    const ocupada = await slots.get(key, { type: 'json' });
    if (!ocupada || ocupada.id === reservaId) libres.push(mesa);
  }

  const zonas = {};
  for (const mesa of libres) (zonas[mesa.z] ||= []).push(mesa);

  let mejor = null;
  for (const mesas of Object.values(zonas)) {
    const orden = [...mesas].sort((a, b) => a.cap - b.cap);

    const buscar = (desde, elegidas, cap, min) => {
      if (cap >= n && min <= n) {
        const exceso = cap - n;
        if (!mejor || elegidas.length < mejor.ids.length ||
            (elegidas.length === mejor.ids.length && exceso < mejor.exceso)) {
          mejor = { ids: elegidas.map(x => x.id), exceso };
        }
        return;
      }
      if (cap >= n || elegidas.length >= 6) return;

      for (let i = desde; i < orden.length; i++) {
        buscar(i + 1, [...elegidas, orden[i]],
          cap + orden[i].cap, min + orden[i].min);
      }
    };

    buscar(0, [], 0, 0);
  }

  return mejor?.ids || null;
}

async function liberarPropias(fecha, turno, mesas, id) {
  const slots = store('slots');
  for (const mesa of mesas) {
    const key = `${fecha}/${turno}/${mesa}`;
    const v = await slots.get(key, { type: 'json' });
    if (v?.id === id) await slots.delete(key);
  }
}

export async function adminModificaciones(req, [id, accion]) {
  const s = solicitudes();

  if (req.method === 'GET' && !id) {
    const { blobs } = await s.list();
    const rows = await Promise.all(
      blobs.map(b => s.get(b.key, { type: 'json' }))
    );
    return json({
      solicitudes: rows
        .filter(x => x?.estado === 'pendiente')
        .sort((a, b) => a.creada - b.creada)
        .map(({ token, ...x }) => x)
    });
  }

  if (req.method !== 'POST' || !id ||
      !['aceptar', 'rechazar'].includes(accion))
    return json({ error: 'Ruta no encontrada.' }, 404);

  const solicitud = await s.get(id, { type: 'json' });
  if (!solicitud || solicitud.estado !== 'pendiente')
    return json({ error: 'La solicitud ya no está pendiente.' }, 409);

  const r = await findByToken(solicitud.token);
  if (!r || r.id !== solicitud.reservaId || !['conf', 'pend'].includes(r.e))
    return json({ error: 'La reserva original ya no está disponible.' }, 409);

  if (accion === 'rechazar') {
    solicitud.estado = 'rechazada';
    solicitud.resuelta = Date.now();
    await s.setJSON(id, solicitud);
    return json({ ok: true, estado: solicitud.estado });
  }

  const cfg = await getConfig();
  const c = solicitud.cambios;
  const rs = await dayReservations(c.fecha);
  const usados = paxUsed(rs, c.turno) -
    (r.d === c.fecha && r.t === c.turno ? r.n : 0);

  const mesas = await elegirMesas(cfg, c.fecha, c.turno, c.n, r.id);
  if (!mesas)
    return json({ error: 'No hay mesas disponibles para ese grupo.' }, 409);

  const propuesta = {
    fecha: c.fecha, turno: c.turno, hora: c.hora,
    n: c.n, mesas, nombre: r.nom,
    telefono: r.tel, consentimiento: true
  };

  const error = validate(propuesta, cfg, usados);
  if (error) return json({ error }, 409);

  const anterior = {
    d: r.d, t: r.t, h: r.h, n: r.n,
    m: [...r.m], obs: r.obs
  };
  const nuevas = [];
  const slots = store('slots');
  let guardada = false;

  try {
    for (const mesa of mesas) {
      const key = `${c.fecha}/${c.turno}/${mesa}`;
      const actual = await slots.get(key, { type: 'json' });
      if (actual?.id === r.id) continue;
      if (actual) throw new Error('Una de las mesas acaba de ocuparse.');

      const result = await slots.setJSON(
        key, { id: r.id }, { onlyIfNew: true }
      );
      if (!result.modified)
        throw new Error('Una de las mesas acaba de ocuparse. Actualiza el panel.');
      nuevas.push(key);
    }

    r.d = c.fecha;
    r.t = c.turno;
    r.h = c.hora;
    r.n = c.n;
    r.m = mesas;
    r.obs = c.obs || r.obs || '';
    r.modificada = Date.now();

    await saveReserva(r);
    guardada = true;

    if (anterior.d !== r.d) {
      await store('tokens').setJSON(r.token, { d: r.d, id: r.id });
      await store('res').delete(`${anterior.d}/${r.id}`);
    }

    await liberarPropias(
      anterior.d, anterior.t,
      anterior.m.filter(m => !(anterior.d === r.d &&
        anterior.t === r.t && mesas.includes(m))),
      r.id
    );

    solicitud.estado = 'aceptada';
    solicitud.resuelta = Date.now();
    solicitud.mesasAsignadas = mesas;
    await s.setJSON(id, solicitud);

    const { token, ...reserva } = r;
    return json({ ok: true, estado: 'aceptada', reserva });
  } catch (e) {
    if (guardada) {
      Object.assign(r, anterior);
      await saveReserva(r).catch(() => {});
      if (anterior.d !== c.fecha) {
        await store('res').delete(`${c.fecha}/${r.id}`).catch(() => {});
        await store('tokens').setJSON(r.token, {
          d: anterior.d, id: r.id
        }).catch(() => {});
      }
    }
    await Promise.all(nuevas.map(async key => {
      const v = await slots.get(key, { type: 'json' });
      if (v?.id === r.id) await slots.delete(key);
    }));
    return json({ error: e.message || 'No se pudo aplicar la modificación.' }, 409);
  }
}
