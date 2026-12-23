# Changelog

**Español** · [English](CHANGELOG.en.md)

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones, [SemVer](https://semver.org/lang/es/).

## [0.9.0] - 2026-12-23

### Añadido

- **Agentes en segundo plano**: muestra los agentes y procesos que siguen trabajando, con su descripción y el tiempo que llevan. No hace falta reinstalar los hooks.

## [0.8.0] - 2026-12-22

Primera versión pública.

### Añadido

- **Luz de estado** y **Estado**: muestran si Claude trabaja, ha terminado, te pregunta algo o ha tenido un problema.
- **Aprobar** y **Denegar**: responden a los permisos de Claude Code y muestran la herramienta y un resumen. Denegar también puede detener el turno.
- **Siempre permitir**: deja de preguntar durante la sesión. Desactivada por defecto.
- **Cambiar de sesión** y **Panel de sesiones**: controlan varias sesiones a la vez. Cambiar de sesión funciona también con dial.
- **Avisos**: parpadea cuando termina un turno o Claude te espera.
- **Modo y modelo** y **Cronómetro** de la sesión activa.
- **Uso de la sesión** y **Uso semanal**: porcentaje usado de los límites de tu plan.
- Instalador de hooks, que enseña los cambios antes de aplicarlos y guarda una copia de seguridad.
- Compatible con el software de Elgato en Windows y con OpenDeck en Windows y Linux.
- Teclas en español e inglés.

### Seguridad

- El servidor escucha solo en `127.0.0.1` y exige un token aleatorio.
- Si no respondes a tiempo o algo falla, el plugin no aprueba ni deniega: decides en el terminal.
- Las teclas ocultan los secretos que reconocen en las órdenes.

[0.9.0]: https://github.com/FranciscoFdez05/Claude-utility-streamdesk/releases/tag/0.9.0
[0.8.0]: https://github.com/FranciscoFdez05/Claude-utility-streamdesk/releases/tag/0.8.0
