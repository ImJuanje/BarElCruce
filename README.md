# Restaurante El Cruce · reservas (v1)

Estado: demo troceada, la landing funciona con datos en memoria. El panel admin ya NO está en la landing: vive en una ruta privada con login.

```
public/                     lo único que se publica (landing de cliente)
  index.html                estructura (solo cliente)
  css/base.css              variables, reset, botones, inputs
  css/pago.css              modal de pago
  css/cliente.css           hero, galería, reseñas, reserva, footer (+ estilos del mapa y tabs que reutiliza el panel)
  js/data.js                estado, mesas, utilidades (sin reservas de ejemplo)
  js/map.js                 mapa SVG de mesas
  reserva.html              zona del cliente: /reserva/<token> (ver reserva y cancelar)
  css/reserva.css, js/reserva.js
  js/pago.js                pasarela de pago FICTICIA (tarjeta, Bizum, Google Pay, Apple Pay) + modal; la real solo sustituye Pasarela.cobrar
  js/cliente.js             reseñas + flujo de reserva
  js/main.js                arranque de la landing
  img/                      salon.png, cana.png, servilleta.png (pendientes)
admin-private/              NO se publica; solo se sirve con sesión válida
  admin.html                shell del panel (menú lateral; en móvil, barra inferior + botón flotante)
  admin.js                  panel (día, mapa con mesas arrastrables y giro horizontal/vertical, ajustes, estadísticas) + modal «Reservar a mano»
  admin.css                 panel + impresión
netlify/functions/
  panel.js                  ruta secreta + login + sirve admin-private/
  reserva.js                GET /api/reserva/<token> y POST /api/reserva/<token>/cancel
  availability.js, reservations.js, _lib/   backend con Netlify Blobs
  _lib/admin.js             API del panel (/p/<slug>/api/reservas…), solo con sesión
netlify.toml
```

## Zona del cliente (enlace por reserva)

Cada reserva tiene un `token` (UUID aleatorio). Su enlace personal es `https://<sitio>/reserva/<token>`; `POST /api/reservations` lo devuelve como `url`, y `reservaUrl(req, token)` (`_lib/reserva.js`) lo genera para los emails. Opcional: variable `SITE_URL` para fijar el dominio.

- Muestra estado, fecha, hora, comensales, mesa y depósito. Páginas `noindex`, sin caché, y un token inexistente da siempre 404.
- Cancelar: con reintegro si falta más de `settings.hours` h para la hora de la reserva (hora de Madrid); si no, sin reintegro. Libera las mesas, guarda `canc: {at, reintegro, importe, por}` y, si hay devolución, `ref = paid` y `refPend = true` (la devolución real en la pasarela queda pendiente de conectar).
- Índice `tokens` (token → día/id) en Netlify Blobs, creado en `reservations.js`. Las reservas creadas antes de este cambio no lo tienen.

Emails previstos (siguiente paso): 1 confirmación, 2 recordatorio, 3 cancelación con reintegro, 4 cancelación sin reintegro. Todos incluirán `reservaUrl`; 3 y 4 se disparan en `reserva.js` según `canc.reintegro`.

## Panel privado

URL: `https://<tu-sitio>/p/<ADMIN_PATH>` (no aparece enlazada en ningún sitio de la landing).

Variables de entorno en Netlify (Site configuration > Environment variables), obligatorias:

| Variable | Qué es | Ejemplo para generarla |
|---|---|---|
| `ADMIN_PATH` | slug secreto de la ruta | `openssl rand -hex 12` |
| `ADMIN_PASSWORD` | contraseña de acceso | una larga, de gestor de contraseñas |
| `ADMIN_SECRET` | clave para firmar la sesión | `openssl rand -hex 32` |

Si falta alguna, la ruta responde 404. Sesión de 8 h (cookie HttpOnly, Secure, SameSite=Strict). 5 contraseñas erróneas = 15 min de bloqueo por IP.

Orden de scripts de la landing (comparten ámbito global): data, map, pago, cliente, main.

Zonas: salón y bar (la terraza no admite reservas y se ha quitado del plano). En Ajustes hay «Cerrar salón» y «Cerrar bar» (`salonC` / `barC`): con la zona cerrada sus mesas salen en gris y no se pueden reservar (cliente, reserva manual y servidor).

Mesas: cada una tiene `x, y, cap, min, z` y `v` opcional (`true` = vertical). Al conectar la API, hay que guardar y devolver `v` junto al resto.

## Reservas de la landing → panel

Flujo: `POST /api/reservations` (crea `pend` y bloquea mesas) → pago → `POST /api/reserva/<token>/pago` (pasa a `conf`). Si el cliente cierra el pago, se llama a `/cancel` y se liberan las mesas.
⚠️ `/pago` es SOLO para la pasarela simulada: cualquiera con el token podría confirmar sin pagar. Con la pasarela real se borra y lo hace el webhook.
El panel carga del servidor los días −2…+4 (y la fecha que elijas), refresca cada minuto y guarda Llegó / No-show / Cancelar / Devolver. Las reservas a mano se crean mediante la API privada del panel y se guardan en el mismo store `res` de Netlify Blobs que las reservas de la landing; también bloquean sus mesas en `slots` y permanecen tras refrescar.

Pendiente para v1: disponibilidad en servidor conectada al front, pago real, persistencia de mesas y ajustes del panel en Blobs, emails, caducidad de reservas pendientes, legal.
