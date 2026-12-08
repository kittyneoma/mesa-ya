# Changelog

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el versionado sigue [SemVer](https://semver.org/lang/es/).

## [1.2.0] - 2026-12-07
### Agregado
- Asistente de reservas con IA: busqueda de restaurantes en lenguaje natural (`POST /api/assistant/search`) con la API de Claude.
- Notificaciones push (Web Push con claves VAPID, service worker y tabla `push_subscriptions`) para reservas nuevas, confirmadas y canceladas.
- Pruebas automatizadas de restaurantes, mesas, menu, reservas, asistente y notificaciones: de 24 a 126 pruebas en 7 suites.
- Plan de despliegue (Vercel, Render y Supabase) y plan de mantenimiento en la documentacion final.
### Seguridad
- El asistente valida la salida del modelo con lista blanca, limita el texto a 300 caracteres y no envia datos personales a la API.
- Limite por IP y por hora para el asistente (visitantes y usuarios por separado) y tope diario global.
- Las suscripciones push solo aceptan endpoints HTTPS de servicios conocidos (evita SSRF).
### Cambiado
- La cobertura de pruebas del backend sube de ~43 % a 80 % de sentencias.

## [1.1.0] - 2026-11-25
### Seguridad
- Corregido control de acceso roto: solo el dueño del restaurante puede modificar o eliminar mesas y platillos.
- Agregados helmet, limite de peticiones, CORS restringido y limite de tamaño del cuerpo JSON.
- Se dejo de registrar en consola el cuerpo del registro (contenía contraseñas).
- Se valida el rol permitido al registrarse.
- bcrypt actualizado a 6.x (elimina vulnerabilidades de dependencias).
### Corregido
- El conteo de platillos del menu devolvia `undefined` (error de escritura en `length`).
### Agregado
- Pruebas automatizadas con Jest y Supertest.
- Dockerfile para backend y frontend, y docker-compose.
- Pipeline de CI en GitHub Actions.

## [1.0.0] - 2026-11-18
- Primera version: autenticacion, restaurantes, mesas, menus y reservas.