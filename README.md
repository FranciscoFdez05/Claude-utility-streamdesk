<p align="center">
	<b>Español</b> · <a href="README.en.md"><img src="https://img.shields.io/badge/README-English-2563B8" alt="Read in English" /></a>
</p>

<p align="center">
	<img src="docs/logo.png" alt="Logo de Claude Code Utility" width="140" />
</p>

<h1 align="center">Claude-utility-streamdesk</h1>

<p align="center">
	<a href="https://github.com/FranciscoFdez05/Claude-utility-streamdesk/releases/latest"><img src="https://img.shields.io/badge/versi%C3%B3n-0.9.0-2563B8" alt="Versión 0.9.0" /></a>
	<img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4" alt="Windows 10 y 11" />
	<img src="https://img.shields.io/badge/Linux-con%20OpenDeck-FCC624" alt="Linux con OpenDeck" />
	<img src="https://img.shields.io/badge/Stream%20Deck-7.1%2B-14181D" alt="Stream Deck 7.1 o superior" />
	<img src="https://img.shields.io/badge/OpenDeck-compatible-3ECF7A" alt="Compatible con OpenDeck" />
	<img src="https://img.shields.io/badge/licencia-MIT-blue" alt="Licencia MIT" />
</p>

Vigila tus sesiones de Claude Code y aprueba o deniega sus permisos desde un Stream Deck, con el software oficial de Elgato o con [OpenDeck](https://github.com/nekename/OpenDeck). No es un producto oficial de Anthropic ni de Elgato.

<p align="center">
	<img src="docs/preview.png" alt="Teclas: sesión terminada, pregunta pendiente, aprobar, denegar, panel de sesiones y uso de la sesión" width="700" />
</p>

## ✨ Características ✨

| Acción | Qué hace |
|---|---|
| **Luz de estado** | Tecla entera de un color según lo que necesita Claude |
| **Estado** | Color y texto según el estado de la sesión activa, y herramienta en curso |
| **Aprobar** y **Denegar** | Responden al permiso que se ve en la tecla, con la herramienta y un resumen |
| **Siempre permitir** | Aprueba y deja de preguntar durante la sesión. Desactivada por defecto |
| **Cambiar de sesión** | Pon varias teclas y cada una controla una sesión distinta. También funciona con dial |
| **Avisos** | Parpadea cuando termina un turno o Claude te espera, hasta que la pulsas |
| **Modo y modelo** | Modo de permisos y modelo de la sesión activa |
| **Panel de sesiones** | Cuántas sesiones hay de cada color. Al pulsarla, va a la más urgente |
| **Agentes en segundo plano** | Agentes y procesos que siguen trabajando, con su descripción y el tiempo que llevan. Al pulsarla, muestra el siguiente |
| **Cronómetro** | Duración del turno en curso, o del último |
| **Uso de la sesión** y **Uso semanal** | Círculo con el porcentaje usado de cada límite de tu plan. Al pulsarla, se actualiza |

- El aviso normal del terminal sigue apareciendo: puedes responder en cualquiera de los dos sitios.
- Si no respondes a tiempo, el plugin contesta sin decisión. Nunca aprueba ni deniega por defecto.
- El plugin funciona en tu máquina, sin telemetría. Las teclas de uso preguntan a Claude Code, que consulta tu cuenta.

## 🖥 Requisitos

- **Claude Code 2.1.345 o posterior**, recomendado. Con versiones desde la 2.1.63 funciona, pero sin modelo (2.1.345) ni evento de interrupción (2.1.335).
- **Node.js 20.5.1 o posterior** en el sistema, para instalar los hooks y para usar OpenDeck.
- Uno de estos programas:

| Sistema | Software de Elgato | OpenDeck |
|---|---|---|
| Windows 10/11 | Stream Deck 7.1 o posterior | Sí |
| Linux | No existe | Sí |

## 📦 Guía de instalación ⚙

Primero instala el plugin en tu programa y después los hooks.

Descarga `com.franciscofdez05.claudecode-utility-streamdesk.streamDeckPlugin` de la [última versión](https://github.com/FranciscoFdez05/Claude-utility-streamdesk/releases/latest). Los cambios de cada versión están en el [changelog](CHANGELOG.md).

Si prefieres generar el paquete en `dist/` desde el código, con Node.js 20.19 o posterior:

```sh
npm install
npm run pack
```

### Windows con el software de Elgato

1. Haz doble clic en el archivo `.streamDeckPlugin` y acepta la instalación.
2. Arrastra las acciones de «Claude Code Utility» a tus teclas.

### Windows con OpenDeck

1. Instala Node.js y comprueba que `node --version` funciona en un terminal nuevo.
2. En OpenDeck, abre **Plugins** e instala el archivo `.streamDeckPlugin`.
3. Cierra el software de Elgato: solo un programa puede usar el dispositivo y el puerto del plugin.

### Linux con OpenDeck

1. Instala OpenDeck con sus reglas udev siguiendo [su guía](https://github.com/nekename/OpenDeck#linux).
2. Instala Node.js en el sistema. Si usas nvm o fnm, OpenDeck puede no encontrarlo: enlaza `node` en una ruta del sistema. Con Flatpak también tiene que estar instalado fuera del sandbox.
3. En OpenDeck, abre **Plugins** e instala el archivo `.streamDeckPlugin`.

### Conectar Claude Code con el plugin (hooks)

Instalar el plugin no basta: hay que decirle a Claude Code que le avise de lo que hace. Para eso se usan los **hooks**, que envían cada evento a esta dirección:

```text
http://127.0.0.1:41837/claude-utility-streamdesk/hooks
```

**No es una orden ni una página web**: no se ejecuta en el terminal ni se abre en el navegador. Es la dirección local donde escucha el plugin mientras Stream Deck u OpenDeck está abierto. Va en la configuración de Claude Code, junto con un token secreto, y el instalador la escribe por ti.

#### Instalación automática (recomendada)

1. Abre Stream Deck u OpenDeck con el plugin instalado y coloca una acción en una tecla.
2. En los ajustes de esa acción, pulsa **Instalar los hooks** y copia la orden. Tendrá esta forma, con la ruta de tu equipo:

   ```sh
   node "RUTA_DEL_PLUGIN/bin/hooksCli.js" install
   ```

3. Pégala en un terminal, revisa los cambios que enseña y responde `s` para aceptarlos.
4. Abre una sesión nueva de Claude Code y envía un mensaje. La tecla **Luz de estado** debe ponerse azul.

El instalador conserva tus otros hooks y guarda una copia de seguridad junto al archivo original. Escribe en `~/.claude/settings.json` (`%USERPROFILE%\.claude\settings.json` en Windows) o en la carpeta de `CLAUDE_CONFIG_DIR`.

Si trabajas desde el repositorio, tras `npm run build` puedes usar:

```sh
npm run hooks:install
npm run hooks:uninstall
```

Para probarlo en un solo proyecto, añade la ruta:

```sh
npm run hooks:install -- --settings ruta/al/proyecto/.claude/settings.local.json
```

Desinstala los hooks antes de quitar el plugin.

> El archivo de configuración contendrá el token del plugin. No lo publiques, tampoco en un repositorio de dotfiles.

#### Instalación manual

Solo si no puedes usar el instalador:

1. En los ajustes de cualquier acción, copia el **Token**.
2. Haz una copia de `~/.claude/settings.json` y ábrelo. Si no existe, créalo.
3. Añade el bloque siguiente y cambia todos los `TU_TOKEN` por el token copiado. Si ya tienes una sección `hooks`, añade estos eventos dentro de ella, sin duplicarla.
4. Si usas otro puerto, cambia también `41837` en todas las direcciones.

<details>
<summary>Ver la configuración completa</summary>

```json
{
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "PreToolUse": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "PermissionRequest": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3610, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "PostToolUse": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "PostToolUseFailure": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "Notification": [{ "matcher": "permission_prompt|idle_prompt", "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "Stop": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "StopFailure": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "SubagentStop": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "Interrupt": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "Elicitation": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "ElicitationResult": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }],
    "SessionEnd": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 1, "headers": { "X-Claude-Utility-Token": "TU_TOKEN" } }] }]
  }
}
```

`Interrupt` requiere Claude Code 2.1.335 o posterior: quita esa línea si usas una versión anterior.

</details>

#### Comprobar que funciona

Con Stream Deck u OpenDeck abierto, ejecuta lo siguiente. No modifica nada.

Windows (PowerShell):

```powershell
$url = "http://127.0.0.1:41837/claude-utility-streamdesk/hooks"
$token = (Get-Content "$HOME\.claude-utility-streamdesk\config.json" | ConvertFrom-Json).token
curl.exe -s -o NUL -w "%{http_code}\n" -H "X-Claude-Utility-Token: $token" $url
```

Linux:

```sh
url="http://127.0.0.1:41837/claude-utility-streamdesk/hooks"
token=$(sed -n 's/.*"token": "\(.*\)".*/\1/p' ~/.claude-utility-streamdesk/config.json)
curl -s -o /dev/null -w "%{http_code}\n" -H "X-Claude-Utility-Token: $token" "$url"
```

| Resultado | Significado |
|---|---|
| `405` | **Correcto**: el plugin está activo y acepta el token. Solo rechaza el método, porque los hooks usan `POST` y esta prueba usa `GET` |
| `401` | El plugin está activo, pero el token falta o no es válido |
| `403` | La dirección no es exactamente `127.0.0.1` con el puerto del plugin. `localhost` no sirve |
| `404` | La ruta está mal escrita |
| `000` | Nadie escucha: abre Stream Deck u OpenDeck y revisa el puerto |

Esto comprueba el plugin, no los hooks. Si da `405` y las teclas no reaccionan, mira el **Estado** en los ajustes de la acción: debe decir «Servidor activo, hooks instalados». Revisa también que tu configuración de Claude Code no tenga `disableAllHooks` activo ni un `allowedHttpHookUrls` que no incluya `http://127.0.0.1:*`.

## 📋 Guía de uso 🕹

1. Abre Claude Code y envía un mensaje. La sesión aparece entonces, no al abrirla.
2. Cuando Claude pida permiso, **Aprobar** y **Denegar** se encienden con la petición.
3. Si hay varias, se atienden por orden. La tecla solo actúa sobre la petición que muestra e ignora las pulsaciones durante el primer medio segundo.

**Lee el número amarillo.** `+13` significa que quedan 13 caracteres sin mostrar. Una tecla no puede enseñar una orden larga: si no la reconoces, míralo en el terminal.

<p align="center">
	<img src="docs/keys.png" alt="Todas las teclas del plugin en distintos estados" width="480" />
</p>

### Varias sesiones a la vez

Pon tantas teclas de **Cambiar de sesión** como sesiones uses. Cada una muestra el estado de la suya y la conserva hasta que termina.

- Al pulsar una tecla, su sesión pasa a ser la activa, con un marco blanco. **Aprobar**, **Denegar**, **Estado** y las demás actúan sobre ella.
- Si ya era la activa, la tecla cambia a otra sesión que no se vea en ninguna tecla.
- Con una sola tecla, o con un dial, recorres todas las sesiones.

### Colores de la luz

| Color | Significado |
|---|---|
| 🟢 Verde | Ha terminado o espera tu próximo mensaje |
| 🔵 Azul | Está trabajando |
| 🟡 Amarillo | Te hace una pregunta o pide permiso |
| 🔴 Rojo | El turno acabó por un error, o el plugin tiene un problema |
| ⚪ Gris | No hay sesiones |

La luz vigila todas las sesiones y muestra la más urgente, en este orden: amarillo, rojo, azul y verde. Amarillo y rojo parpadean. Al pulsarla, esa sesión pasa a ser la activa. Una orden que falla no la pone en rojo, porque Claude suele corregirla y seguir.

### Uso del plan

Son los mismos datos que `/usage`: la sesión actual de 5 horas y la semana con todos los modelos. El círculo es azul, amarillo desde el 70 % y rojo desde el 90 %.

Mientras alguna de estas teclas está visible, el plugin ejecuta `claude -p /usage` cada 2 minutos. No gasta mensajes ni necesita los hooks. Muestra «Sin datos» si no encuentra `claude`, si no has iniciado sesión con una suscripción o si tu versión no lo admite (probado con la 2.1.354).

### Ajustes

| Ajuste | Por defecto | Notas |
|---|---|---|
| Puerto | 41837 | Si lo cambias, reinstala los hooks |
| Espera | 300 s | Tiempo que un permiso queda disponible en la tecla |
| Token | Aleatorio | Se crea en el primer arranque |
| Resumen | Sí | Quítalo para no mostrar órdenes en la tecla |
| Parar a Claude | No | En **Denegar**: además de denegar, detiene el turno. La tecla pasa a llamarse «Parar» |
| Todas las sesiones | Sí | En **Luz de estado**: quítalo para vigilar solo la activa |
| Todas las sesiones | Sí | En **Agentes en segundo plano**: quítalo para ver solo los de la activa |
| Mostrar texto | Sí | En **Luz de estado**: quítalo para ver solo el color |
| Parpadear | Sí | En **Luz de estado** y **Avisos** |

### Siempre permitir: el riesgo

En Bash y PowerShell autoriza solo la orden exacta, y no se ofrece si contiene `*`. En las demás herramientas autoriza **la herramienta entera**: con `Write`, por ejemplo, Claude podrá escribir archivos sin preguntar hasta que acabe la sesión. Actívala solo si aceptas eso.

### Mensajes en las teclas

| Mensaje | Qué hacer |
|---|---|
| Puerto ocupado | Cierra el otro programa que lo usa, o cambia el puerto y reinstala los hooks |
| Servidor no iniciado | Reinicia el programa y revisa la carpeta `logs` del plugin |
| Hooks no instalados | Sigue los pasos de instalación de hooks |
| Reinstala los hooks | El puerto ha cambiado |
| Token no válido | Reinstala los hooks |
| Responde en el terminal | La petición necesita una respuesta que una tecla no puede dar, o ha caducado |

### Limitaciones conocidas

- **Con el plugin cerrado**, Claude Code no se bloquea, pero muestra avisos `hook failed` en el terminal. Es el comportamiento de los hooks `http`.
- Si respondes en el terminal, la tecla puede seguir mostrando la petición hasta que termine la herramienta. Pulsarla no cambia tu respuesta.
- En ejecuciones `claude -p` sin nadie que responda, un permiso espera a la tecla hasta que venza el tiempo.
- El aviso «Espera tu respuesta» llega al minuto y solo en sesiones de terminal o en segundo plano.
- Si un agente o proceso termina mientras Claude trabaja, la tecla puede seguir mostrándolo hasta que acabe el turno. El tiempo cuenta desde que el plugin lo ve por primera vez.
- Solo se puede parar a Claude al denegar un permiso, no en cualquier momento. Enfocar el terminal no está incluido.

### Modelo de amenazas

Aprobar un permiso equivale a dejar que Claude ejecute algo en tu máquina.

| Amenaza | Protección |
|---|---|
| Otra máquina de la red | El servidor escucha solo en `127.0.0.1` |
| Una web abierta en tu navegador | Se rechazan las peticiones con `Origin` o con otro `Host`, y las que no llevan el token |
| Otro programa sin acceso a tus archivos | Token aleatorio de 256 bits, comprobado antes de leer el cuerpo |
| Aprobar la petición equivocada | Identificador por petición, y la tecla solo responde a la que muestra |
| Órdenes engañosas o secretos en pantalla | Se quitan los caracteres invisibles, se ocultan los secretos reconocibles y se indica lo que falta |
| Fallos o demoras | Respuesta sin decisión: sigue el aviso normal de Claude Code |

**Lo que no cubre:** un programa que ya se ejecuta con tu usuario puede leer el token de `~/.claude-utility-streamdesk/config.json` o cambiar tu configuración. Cualquiera con acceso físico a las teclas puede pulsarlas. La detección de secretos se basa en patrones y puede fallar.

El plugin no lee ni guarda conversaciones. Cada decisión se anota en `~/.claude-utility-streamdesk/audit.log` con fecha, sesión, herramienta y resultado, sin la orden.

## 🤝 Contribuciones 🤝

Las incidencias y los pull requests son bienvenidos. Antes de enviar cambios:

```sh
npm run build
npm run typecheck
npm run lint
npm test
npm run validate
```

Las variables van en camelCase y los comentarios con `//`. La [checklist manual](docs/checklist.md) cubre lo que los tests no pueden comprobar.

## 📜 Licencia

[MIT](LICENSE). Incluye [sdpi-components](https://sdpi-components.dev) (MIT). El modelo de estados se inspira en [agentsd](https://github.com/paultyng/agentsd), de Paul Tyng (MIT); no se ha copiado código suyo.

---

<p align="center">Developed with ❤ by <a href="https://github.com/FranciscoFdez05">Francisco</a></p>
