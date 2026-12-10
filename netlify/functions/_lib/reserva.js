// Lógica compartida de la reserva del cliente: enlace, plazo de cancelación y vista pública.
// Los futuros emails (confirmación, recordatorio, cancelaciones) deben usar estas mismas funciones.

const TZ = 'Europe/Madrid';

// Enlace personal de la reserva. SITE_URL (opcional) manda; si no, la URL que Netlify da al sitio.
export const reservaUrl = (req, token) =>
  `${(process.env.SITE_URL || process.env.URL || new URL(req.url).origin).replace(/\/$/, '')}/reserva/${token}`;

// Instante (ms UTC) de "YYYY-MM-DD" + "HH:MM" en hora de Madrid, con horario de verano.
export function madridEpoch(fecha, hora) {
  const [y, m, d] = fecha.split('-').map(Number), [hh, mm] = hora.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric'
  }).formatToParts(new Date(guess));
  const g = t => +p.find(x => x.type === t).value;
  const asLocal = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
  return guess - (asLocal - guess);
}

// Plazo: cancelación con reintegro hasta `hours` h antes de la hora de la reserva.
export const plazo = (r, cfg) => {
  const inicio = madridEpoch(r.d, r.h);
  return { inicio, limite: inicio - (cfg.settings.hours ?? 24) * 3600e3 };
};
export const activa = r => r.e === 'pend' || r.e === 'conf';

// Qué ve el cliente (sin id interno ni datos de otros)
export function vistaPublica(r, cfg, now = Date.now()) {
  const { inicio, limite } = plazo(r, cfg);
  const cancelable = activa(r) && now < inicio;
  return {
    estado: r.e, fecha: r.d, turno: r.t, hora: r.h, comensales: r.n, nombre: r.nom, obs: r.obs || '',
    mesas: r.m.map(id => cfg.tables.find(t => t.id === id)?.n).filter(Boolean),
    pagado: r.paid, reintegrado: r.ref,
    cancelable, reintegrable: cancelable && r.paid > 0 && now <= limite,
    limite, horasPlazo: cfg.settings.hours ?? 24,
    cancelada: r.canc ? { at: r.canc.at, reintegro: r.canc.reintegro } : null
  };
}
