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
  availability.js, reservations.js, _lib/   backend con Netlify Blobs (faltan payments y admin API)
netlify.toml
```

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

Pendiente para v1: disponibilidad en servidor conectada al front, pago real, API del admin protegida con la misma sesión, emails, caducidad de reservas pendientes, legal.
