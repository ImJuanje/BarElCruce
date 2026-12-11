# Restaurante El Cruce · reservas (v1)

Estado: demo troceada, la landing funciona con datos en memoria. El panel admin ya NO está en la landing: vive en una ruta privada con login.

```
public/                     lo único que se publica (landing de cliente)
  index.html                estructura (solo cliente)
  css/base.css              variables, reset, botones, inputs
  css/pago.css              modal de pago
  css/cliente.css           hero, galería, slider de opiniones, carta/QR, reserva, footer (+ estilos del mapa y tabs que reutiliza el panel)
  js/data.js                estado, mesas, utilidades (sin reservas de ejemplo)
  js/map.js                 mapa SVG de mesas
  reserva.html              zona del cliente: /reserva/<token> (ver reserva y cancelar)
  css/reserva.css, js/reserva.js
  js/pago.js                pasarela de pago FICTICIA (tarjeta, Bizum, Google Pay, Apple Pay) + modal; la real solo sustituye Pasarela.cobrar
  js/cliente.js             slider de opiniones + flujo de reserva
  js/qrcode.js              librería qrcode-generator 1.4.4 (MIT, Kazuhiko Arase); genera el QR de la carta
  js/main.js                arranque de la landing + QR de la carta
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

Orden de scripts de la landing (comparten ámbito global): data, map, pago, qrcode, cliente, main.

Zonas: salón y bar (la terraza no admite reservas y se ha quitado del plano). En Ajustes hay «Cerrar salón» y «Cerrar bar» (`salonC` / `barC`): con la zona cerrada sus mesas salen en gris y no se pueden reservar (cliente, reserva manual y servidor).

Mesas: cada una tiene `x, y, cap, min, z` y `v` opcional (`true` = vertical). Al conectar la API, hay que guardar y devolver `v` junto al resto.

## Reservas de la landing → panel

Flujo: `POST /api/reservations` (crea `pend` y bloquea mesas) → pago → `POST /api/reserva/<token>/pago` (pasa a `conf`). Si el cliente cierra el pago, se llama a `/cancel` y se liberan las mesas.
⚠️ `/pago` es SOLO para la pasarela simulada: cualquiera con el token podría confirmar sin pagar. Con la pasarela real se borra y lo hace el webhook.
El panel carga del servidor los días −2…+4 (y la fecha que elijas), refresca cada minuto y guarda Llegó / No-show / Cancelar / Devolver. Las reservas a mano se crean mediante la API privada del panel y se guardan en el mismo store `res` de Netlify Blobs que las reservas de la landing; también bloquean sus mesas en `slots` y permanecen tras refrescar.



## Novedades (11-12 dic 2026)

- **Reservas reales en Blobs**: la landing crea la reserva antes del pago (bloquea mesa), se confirma al pagar y se cancela sola si se cierra el pago.
- **Disponibilidad en directo** en la landing: mesas, precio y zonas cerradas vienen del servidor; refresco cada 45 s.
- **Caducidad** de reservas sin pagar a los 15 min y **doble comprobación de aforo**.
- **Solicitudes de cambio**: el cliente pide, el panel acepta o rechaza; al aceptar se reasignan mesas solas.
- **Panel**: pestaña «Cambios» con contador, marcas «Cambio pedido», «Modificada» y «Sin pagar (caducada)».
- **Plano y ajustes** del panel guardados en Blobs con autoguardado y validación.
- Arreglados errores que tumbaban la página del cliente y el panel (imports duplicados, sintaxis rota).
- Probado con Blobs simulado: flujo servidor completo e interfaz de landing, cliente y panel en navegador simulado.

## Solicitudes de cambio (cliente → panel)

- El cliente, desde `/reserva/<token>`, pide otra fecha, turno, hora, comensales u observaciones. **No cambia nada** hasta que el restaurante acepta. Ve un aviso orientativo de si hay sitio (si el turno está lleno, no le deja enviar).
- Una sola solicitud pendiente por reserva. Store `modificaciones`: `pend/<idReserva>`, histórico en `hist/<idReserva>/<ts>`, `lock/<idReserva>` mientras se procesa.
- Panel → pestaña **Cambios** (contador rojo). En la vista del día, la reserva lleva la marca «Cambio pedido» y, tras aceptar, «Modificada».
- **Aceptar**: el servidor comprueba aforo y zonas cerradas, mantiene sus mesas si siguen valiendo o busca la mejor combinación de una zona, bloquea las nuevas, guarda y libera las antiguas. **Rechazar**: la reserva no cambia.
- Cancelar la reserva (cliente o panel) cierra la solicitud pendiente.

API cliente: `GET|POST /api/reserva/<token>/modificacion` · API panel: `GET /p/<slug>/api/modificaciones`, `POST …/modificaciones/<idReserva>/aceptar|rechazar`.

## Ocupación

- Las reservas **sin pagar caducan a los 15 min** (`PEND_MIN` en `_lib/db.js`) y sueltan la mesa. Se hace al consultar disponibilidad, reservar, cargar el panel o aceptar un cambio. Pagar fuera de plazo da 409.
- Tras crear una reserva se recomprueba el aforo; si dos entraron a la vez y se pasan, la segunda se retira.
- La landing toma mesas y ajustes del servidor, refresca la ocupación cada 45 s y al volver a la pestaña, y quita de la selección una mesa que se haya ocupado.

## Plano y ajustes

El plano de mesas y los ajustes (precio, horas de cancelación, aforo, cerrar salón/bar) se guardan en Blobs (`config/main`) solos, 0,7 s después de cada cambio en el panel. La landing los recibe en `/api/availability`. El servidor valida todo y no deja eliminar una mesa con reservas de hoy en adelante. Las mesas de zonas que el editor no pinta (terraza) se conservan. Código en `_lib/config.js`.

## Carta y QR

- **Enlace corto `/carta`**: regla de redirección (302) en `netlify.toml` hacia la carta online (ahora `https://cartapremiumappxpand.netlify.app/`). Se enlaza desde el botón «Ver la carta» del hero, la sección «Nuestra carta» y el pie.
- **El QR apunta a `<dominio>/carta`, no a la carta real.** Para cambiar la dirección de la carta (p. ej. cuando se edite desde el panel) basta con cambiar `to` en esa regla; el QR impreso no caduca.
- El QR se genera en el navegador con el dominio desde el que se visita la web (`js/main.js`) y se puede bajar en SVG con «Descargar QR». **Descargarlo desde el dominio definitivo**, no desde una vista previa de Netlify, porque el dominio queda grabado en el QR.
- Idea pendiente: guardar la URL de la carta en los ajustes (`config/main`) y que `/carta` la lea de ahí, para cambiarla desde el panel sin tocar código.

## Slider de opiniones

Carrusel horizontal de reseñas (`#trk` en `index.html`, datos `RV` y lógica en `js/cliente.js`, estilos en `css/cliente.css`): flechas que se desactivan en los extremos, puntos indicadores, avance automático cada 6 s que se detiene al interactuar (y no arranca con «reducir movimiento»), y bordes difuminados. Para añadir una opinión, añadir una fila a `RV`.

## Pendiente para v1

- Pago real (y borrar el endpoint `/pago` simulado; lo hará el webhook de la pasarela).
- Diferencia de depósito si un cambio sube los comensales (ahora solo se avisa en la tarjeta del panel).
- Emails de aviso (reserva, solicitud recibida, aceptada/rechazada).
- Textos legales.
- Cambiar la URL de la carta desde el panel (ver «Carta y QR»).

## Entrega

- PDF de formación para el restaurante (uso del panel: reservas del día, reservas a mano, solicitudes de cambio, plano y ajustes; qué ve el cliente).
