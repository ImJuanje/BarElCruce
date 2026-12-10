import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { store, json } from './_lib/db.js';
import { adminApi } from './_lib/admin.js';

/*
  Panel de administración privado.
  - Vive en /p/<ADMIN_PATH>: el slug sale de una variable de entorno, no está en el repo.
  - Slug incorrecto => 404 idéntico a cualquier otra ruta inexistente.
  - Con slug correcto hay que iniciar sesión (ADMIN_PASSWORD). Cookie firmada, HttpOnly, 8 h.
  - El código del panel (admin-private/) no está en public/: solo se sirve con sesión válida.
  Variables de entorno (Netlify > Site configuration > Environment variables):
    ADMIN_PATH, ADMIN_PASSWORD, ADMIN_SECRET. Si falta alguna, todo devuelve 404.
*/

const TTL = 8 * 3600 * 1000, MAX_FAILS = 5, LOCK = 15 * 60 * 1000, COOKIE = 'ec_admin';
const FILES = { 'admin.js': 'text/javascript; charset=utf-8', 'admin.css': 'text/css; charset=utf-8' };

const sha = s => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b));
const sign = (secret, v) => createHmac('sha256', secret).update(v).digest('base64url');
const makeToken = secret => { const exp = String(Date.now() + TTL); return `${exp}.${sign(secret, exp)}`; };
const validToken = (secret, t) => {
  const [exp, sig] = String(t || '').split('.');
  return !!exp && !!sig && +exp > Date.now() && same(sig, sign(secret, exp));
};
const getCookie = (req, name) =>
  (req.headers.get('cookie') || '').split(/;\s*/).map(c => c.split('=')).find(([k]) => k === name)?.[1];

const baseHeaders = {
  'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer'
};
const send = (body, status = 200, type = 'text/html; charset=utf-8', extra = {}) =>
  new Response(body, { status, headers: { ...baseHeaders, 'content-type': type, ...extra } });
const notFound = () => send('Not found', 404, 'text/plain; charset=utf-8');
const redirect = (to, extra = {}) => new Response(null, { status: 303, headers: { ...baseHeaders, location: to, ...extra } });

// Antifuerza bruta: 5 fallos => 15 min de bloqueo por IP (se guarda el hash, no la IP)
const mem = new Map();
const getFails = async k => { try { return (await store('auth').get(k, { type: 'json' })) || { n: 0, until: 0 }; } catch { return mem.get(k) || { n: 0, until: 0 }; } };
const setFails = async (k, v) => { try { await store('auth').setJSON(k, v); } catch { mem.set(k, v); } };

const roots = [process.env.LAMBDA_TASK_ROOT, process.cwd()].filter(Boolean);
async function readPrivate(name) {
  for (const r of roots) { try { return await readFile(join(r, 'admin-private', name), 'utf8'); } catch {} }
  throw new Error('No se encuentra admin-private/' + name);
}

const loginPage = (base, err) => `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Acceso</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#faf5ea;font:16px/1.5 Georgia,serif;color:#3a2a22}
form{background:#fff;padding:28px;border-radius:14px;width:min(340px,90vw);box-shadow:0 4px 24px #0001}
h1{font-size:1.3rem;margin:0 0 14px;color:#7a2c35}input,button{font:inherit;width:100%;padding:11px;border-radius:8px;box-sizing:border-box}
input{border:1px solid #cdbfa5;margin-bottom:10px}button{border:0;background:#9c3b45;color:#fff;font-weight:600;cursor:pointer}
.e{color:#9c3b45;font-size:14px;margin:0 0 10px}</style></head><body>
<form method="post" action="${base}/login"><h1>Panel de reservas</h1>
${err === 'lock' ? '<p class="e">Demasiados intentos. Espera unos minutos.</p>' : err ? '<p class="e">Contraseña incorrecta.</p>' : ''}
<input type="password" name="password" placeholder="Contraseña" autocomplete="current-password" required autofocus>
<button>Entrar</button></form></body></html>`;

export default async (req, context) => {
  const { ADMIN_PATH, ADMIN_PASSWORD, ADMIN_SECRET } = process.env;
  if (!ADMIN_PATH || !ADMIN_PASSWORD || !ADMIN_SECRET) return notFound();

  const [, slug, sub = '', ...rest] = new URL(req.url).pathname.split('/').filter(Boolean);
  if (!slug || !same(slug, ADMIN_PATH)) return notFound();

  const base = `/p/${slug}`;
  const authed = validToken(ADMIN_SECRET, getCookie(req, COOKIE));
  const setCookie = (v, age) => `${COOKIE}=${v}; Path=${base}; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

  if (req.method === 'POST' && sub === 'login') {
    const ip = context?.ip || req.headers.get('x-nf-client-connection-ip') || 'unknown';
    const key = createHash('sha256').update(ip).digest('hex').slice(0, 32);
    const f = await getFails(key);
    if (f.until > Date.now()) return send(loginPage(base, 'lock'), 429);

    const form = await req.formData().catch(() => null);
    if (same(String(form?.get('password') ?? ''), ADMIN_PASSWORD)) {
      await setFails(key, { n: 0, until: 0 });
      return redirect(base, { 'set-cookie': setCookie(makeToken(ADMIN_SECRET), TTL / 1000) });
    }
    const n = f.n + 1;
    await setFails(key, n >= MAX_FAILS ? { n: 0, until: Date.now() + LOCK } : { n, until: 0 });
    return send(loginPage(base, 'bad'), 401);
  }
  // API del panel: misma cookie de sesión (SameSite=Strict, ruta /p/<slug>)
  if (sub === 'api') {
    if (!authed) return json({ error: 'Sesión caducada.' }, 401);
    const r = await adminApi(req, rest);
    Object.entries(baseHeaders).forEach(([k, v]) => r.headers.set(k, v));
    return r;
  }
  if (req.method === 'POST' && sub === 'logout') return redirect(base, { 'set-cookie': setCookie('', 0) });
  if (req.method !== 'GET') return notFound();

  if (sub === '') {
    if (!authed) return send(loginPage(base, ''));
    return send((await readPrivate('admin.html')).replaceAll('__BASE__', base));
  }
  if (FILES[sub]) return authed ? send(await readPrivate(sub), 200, FILES[sub]) : notFound();
  return notFound();
};
export const config = { path: '/p/*' };
