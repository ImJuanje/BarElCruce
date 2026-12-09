# Restaurante El Cruce · reservas (v1)

Estado: demo troceada, funciona igual que el index.html original (datos en memoria).

```
public/
  index.html          estructura (cliente + admin)
  css/base.css        variables, reset, barra demo, botones, inputs
  css/cliente.css     hero, galería, reseñas, reserva, footer
  css/admin.css       panel admin + impresión
  js/data.js          estado, mesas, reservas de ejemplo, utilidades
  js/map.js           mapa SVG de mesas
  js/cliente.js       reseñas + flujo de reserva
  js/admin.js         panel (día, mapa, ajustes, estadísticas) + arrastrar mesas
  js/main.js          arranque y alternar vistas
  img/                salon.png, cana.png, servilleta.png (pendientes)
netlify/functions/    backend con Netlify Functions + Blobs (availability, reservations; faltan payments y admin)
netlify.toml
```

Orden de scripts (importa, comparten ámbito global): data, map, cliente, admin, main.

Pendiente para v1: ver desglose en el chat (disponibilidad en servidor, pago real, login admin, emails, escapar HTML, legal).
