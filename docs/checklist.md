# Checklist manual

Repite la lista en cada combinación: **Windows + Elgato**, **Windows + OpenDeck** y **Linux + OpenDeck**. Cierra los demás programas de Stream Deck antes de empezar.

## Instalación

- [ ] Instala el archivo `.streamDeckPlugin`. Aparece «Claude Code Utility» con 13 acciones e iconos.
- [ ] Coloca todas las acciones. Sin hooks, todas menos las de uso muestran «Hooks no instalados» y la luz está en rojo.
- [ ] Los ajustes se abren y muestran puerto, espera y token.
- [ ] El botón de copiar el token funciona.
- [ ] Cambia la espera, guarda, reinicia el programa: el valor se conserva.
- [ ] Activa «Siempre permitir» en sus ajustes, reinicia: sigue activada.

## Hooks, en un proyecto de ejemplo

- [ ] `npm run hooks:install -- --settings <proyecto>/.claude/settings.local.json` enseña los cambios y pide confirmación.
- [ ] Repetir la orden responde que no hay nada que cambiar.

## Uso con Claude Code en ese proyecto

- [ ] Al enviar un mensaje, Estado pasa a «Trabajando» y Modo muestra el modelo.
- [ ] Pide `touch prueba.txt`. Aprobar y Denegar muestran la orden, y el terminal su aviso.
- [ ] Aprobar ejecuta la orden. Con otra petición, Denegar la rechaza.
- [ ] Responde a otra en el terminal: la tecla se apaga cuando termina la herramienta.
- [ ] Pulsa Esc ante una petición: la tecla se apaga al momento.
- [ ] La luz pasa por azul, amarillo parpadeante y verde. El cronómetro avanza y se para al terminar.
- [ ] Pide un agente y una orden en segundo plano: Agentes en segundo plano muestra los dos al pulsarla, y se apaga cuando terminan.
- [ ] Con «Parar a Claude» activado, Denegar se llama «Parar» y detiene el turno.
- [ ] Con dos sesiones, el panel cuenta las dos y al pulsarlo va a la más urgente.
- [ ] Con dos teclas de sesión y dos sesiones, cada una muestra la suya. Al pulsarla se enmarca y Estado cambia a esa sesión.
- [ ] Con dos sesiones pidiendo permiso, cada pulsación responde solo a la que se ve.
- [ ] Avisos parpadea al terminar el turno y se apaga al pulsarla.
- [ ] Uso de la sesión y Uso semanal muestran los mismos porcentajes que `/usage`.
- [ ] Con dial: girarlo cambia de sesión y la pantalla muestra el proyecto y la posición.

## Fallos

- [ ] Cierra el programa con Claude Code abierto: sigue funcionando y pide permiso en el terminal.
- [ ] Abre Elgato y OpenDeck a la vez en Windows: el segundo muestra «Puerto ocupado» y se recupera al cerrar el primero.

## Desinstalación

- [ ] `npm run hooks:uninstall -- --settings <ruta>` deja el archivo como estaba.
