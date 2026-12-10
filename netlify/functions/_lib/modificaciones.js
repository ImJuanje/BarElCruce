
import {
  store, json, getConfig, dayReservations, paxUsed,
  saveReserva, findByToken
} from './db.js';
import { validate, HO } from './rules.js';

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const solicitudes = () => store('modificaciones');

export async function consultarSolicitud(token) {
  const { blobs } = await solicitudes().list();
  const all = await Promise.all(
    blobs.map(b => solicitudes().get(b.key, { type: 'json' }))
  );
  return all.find(x => x?.token === token && x.estado === 'pendiente') || null;
}

export async function crearSolicitud(token, raw) {
  const r = await findByToken(token);
  if (!r || r.e === 'canc') return json({ error: 'Reserva no disponible.' }, 404);

  const actual = await consultarSolicitud(token);
  if (actual) return json({ error: 'Ya tienes una solicitud pendiente.' }, 409);

  const cambios = {
    fecha: clean(raw.fecha, 10),
    turno: clean(raw.turno, 10),
    hora: clean(raw.hora, 5),
    n: Number(raw.comensales),
    obs: clean(raw.obs, 300)
  };

  if (!DIA.test(cambios.fecha) || cambios.fecha < new Date().toISOString().slice(0, 10))
    return json({ error: 'La fecha solicitada no es válida.' }, 400);
  if (!HO[cambios.turno] || !HO[cambios.turno].includes(cambios.hora))
    return json({ error: 'El turno o la hora no son válidos.' }, 400);
  if (!Number.isInteger(cambios.n) || cambios.n < 1 || cambios.n > 20)
    return json({ error: 'El número de comensales no es válido.' }, 400);

  const id = crypto.randomUUID();
  const solicitud = {
    id, token, reservaId: r.id, fechaOriginal: r.d,
    original: { fecha: r.d, turno: r.t, hora: r.h, comensales: r.n, mesas: r.m },
    cambios, estado: 'pendiente', creada: Date.now()
  };

  await solicitudes().setJSON(id, solicitud);
  return json({ ok: true, solicitud: { id, estado: solicitud.estado } }, 201);
}

function buscarMesas(cfg, fecha, turno, n, reservaId) {
  const disponibles = cfg.tables.filter(t => {
    if (t.z === 'terraza' && !cfg.settings.terr) return false;
    if (cfg.settings[`${t.z}C`]) return false;
    return true;
  });

  const slots = store('slots');
  return (async () => {
    const libres = [];
    for (const t of disponibles) {
      const key = `${fecha}/${turno}/${t.id}`;
      const ocupado = await slots.get(key, { type: 'json' });
      if (!ocupado || ocupado.id === reservaId) libres.push(t);
    }

    const grupos = {};
    for (const t of libres) (grupos[t.z] ||= []).push(t);

    let mejor = null;
    for (const mesas of Object.values(grupos)) {
      const orden = [...mesas].sort((a, b) => a.cap - b.cap);
      const elegir = (desde, elegidas, cap, min) => {
        if (min <= n && cap >= n) {
          const exceso = cap - n;
          if (!mejor || elegidas.length < mejor.length ||
              (elegidas.length === mejor.length && exceso < mejor.exceso)) {
            mejor = { ids: elegidas.map(t => t.id), exceso };
          }
          return;
        }
        if (cap >= n || elegidas.length >= 5) return;
        for (let i = desde; i < orden.length; i++) {
          elegir(i + 1, [...elegidas, orden[i]],
            cap + orden[i].cap, min + orden[i].min);
        }
      };
      elegir(0, [], 0, 0);
    }
    return mejor?.ids || null;
  })();
}

export async function adminModificaciones(req, [id, accion]) {
  const s = solicitudes();

  if (req.method === 'GET' && !id) {
    const { blobs } = await s.list();
    const all = await Promise.all(blobs.map(b => s.get(b.key, { type: 'json' })));
    return json({
      solicitudes: all.filter(x => x?.estado === 'pendiente')
        .sort((a, b) => a.creada - b.creada)
    });
  }

  if (req.method !== 'POST' || !id || !['aceptar', 'rechazar'].includes(accion))
    return json({ error: 'No encontrado.' }, 404);

  const solicitud = await s.get(id, { type: 'json' });
  if (!solicitud || solicitud.estado !== 'pendiente')
    return json({ error: 'La solicitud ya no está pendiente.' }, 409);

  const r = await findByToken(solicitud.token);
  if (!r || r.id !== solicitud.reservaId || r.e === 'canc')
    return json({ error: 'La reserva original ya no está disponible.' }, 409);

  if (accion === 'rechazar') {
    solicitud.estado = 'rechazada';
    solicitud.resuelta = Date.now();
    await s.setJSON(id, solicitud);
    return json({ ok: true, estado: solicitud.estado });
  }

  const cfg = await getConfig();
  const c = solicitud.cambios;
  const reservasDia = await dayReservations(c.fecha);
  const usados = paxUsed(reservasDia, c.turno) -
    (r.d === c.fecha && r.t === c.turno && r.e !== 'canc' ? r.n : 0);

  const propuesta = {
    fecha: c.fecha, turno: c.turno, hora: c.hora, n: c.n,
    mesas: [1], nombre: r.nom, telefono: r.tel,
    consentimiento: true
  };
  if (usados + c.n > cfg.settings.aforo)
    return json({ error: 'No hay aforo suficiente en ese turno.' }, 409);

  const mesas = await buscarMesas(cfg, c.fecha, c.turno, c.n, r.id);
  if (!mesas) return json({ error: 'No hay una combinación de mesas disponible para ese grupo.' }, 409);

  propuesta.mesas = mesas;
  const error = validate(propuesta, cfg, usados);
  if (error) return json({ error }, 409);

  const slots = store('slots');
  const antiguas = { d: r.d, t: r.t, m: [...r.m] };
  const nuevas = [];
  try {
    for (const mesa of mesas) {
      const key = `${c.fecha}/${c.turno}/${mesa}`;
      const ocupado = await slots.get(key, { type: 'json' });
      if (ocupado?.id === r.id) continue;

      const result = await slots.setJSON(key, { id: r.id }, { onlyIfNew: true });
      if (!result.modified) throw new Error('Una mesa acaba de ocuparse. Actualiza las solicitudes e inténtalo de nuevo.');
      nuevas.push(key);
    }

    r.d = c.fecha;
    r.t = c.turno;
    r.h = c.hora;
    r.n = c.n;
    r.m = mesas;
    r.obs = c.obs || r.obs;
    r.modificada = Date.now();

    await saveReserva(r);

    if (antiguas.d !== r.d) {
      await store('res').delete(`${antiguas.d}/${r.id}`);
      if (r.token) await store('tokens').setJSON(r.token, { d: r.d, id: r.id });
    }

    for (const mesa of antiguas.m) {
      if (r.d === antiguas.d && r.t === antiguas.t && mesas.includes(mesa)) continue;
      const key = `${antiguas.d}/${antiguas.t}/${mesa}`;
      const v = await slots.get(key, { type: 'json' });
      if (v?.id === r.id) await slots.delete(key);
    }

    solicitud.estado = 'aceptada';
    solicitud.resuelta = Date.now();
    solicitud.mesasAsignadas = mesas;
    await s.setJSON(id, solicitud);

    const { token, ...reservaPublica } = r;
    return json({ ok: true, estado: solicitud.estado, reserva: reservaPublica });
  } catch (e) {
    await Promise.all(nuevas.map(k => slots.delete(k)));
    return json({ error: e.message || 'No se pudo aplicar la modificación.' }, 409);
  }
}
