# Changelog

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el versionado sigue [SemVer](https://semver.org/lang/es/).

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