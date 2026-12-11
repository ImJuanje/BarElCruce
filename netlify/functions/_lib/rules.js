// Reglas de negocio (misma lógica que la demo, ahora en servidor)
export const HO = {
  comida: ['13:00', '13:30', '14:00', '14:30', '15:00'],
  cena: ['20:30', '21:00', '21:30', '22:00']
};
const today = () => new Date().toISOString().slice(0, 10);

export function validate(b, cfg, usedPax) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.fecha) || b.fecha < today()) return 'Fecha no válida.';
  if (!HO[b.turno]) return 'Turno no válido.';
  if (!HO[b.turno].includes(b.hora)) return 'Hora no válida.';
  if (!Number.isInteger(b.n) || b.n < 1 || b.n > 20) return 'Número de comensales no válido.';
  if (!b.nombre || !b.telefono) return 'Faltan nombre o teléfono.';
  if (b.consentimiento !== true) return 'Debes aceptar la política de privacidad.';
  if (usedPax + b.n > cfg.settings.aforo) return 'Este turno está completo para tantos comensales.';

  const mesas = (b.mesas || []).map(id => cfg.tables.find(t => t.id === id));
  if (!mesas.length || mesas.some(t => !t)) return 'Mesa no válida.';
  if (new Set(b.mesas).size !== b.mesas.length) return 'Mesa repetida.';
  if (mesas.some(t => t.z === 'terraza' && !cfg.settings.terr)) return 'La terraza está cerrada.';
  if (mesas.some(t => cfg.settings[t.z + 'C'])) return 'Esa zona está cerrada.';
  if (new Set(mesas.map(t => t.z)).size > 1) return 'Solo puedes unir mesas de la misma zona.';
  const cap = mesas.reduce((a, t) => a + t.cap, 0), min = mesas.reduce((a, t) => a + t.min, 0);
  if (b.n < min) return 'Esa mesa es demasiado grande para tantos comensales.';
  if (b.n > cap) return 'Faltan plazas: une otra mesa.';
  return null;
}
