<p align="center">
	<a href="README.md"><img src="https://img.shields.io/badge/README-Espa%C3%B1ol-2563B8" alt="Leer en español" /></a> · <b>English</b>
</p>

<p align="center">
	<img src="docs/logo.png" alt="Claude Code Utility logo" width="140" />
</p>

<h1 align="center">Claude-utility-streamdesk</h1>

<p align="center">
	<a href="https://github.com/FranciscoFdez05/Claude-utility-streamdesk/releases/latest"><img src="https://img.shields.io/badge/version-0.9.0-2563B8" alt="Version 0.9.0" /></a>
	<img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4" alt="Windows 10 and 11" />
	<img src="https://img.shields.io/badge/Linux-with%20OpenDeck-FCC624" alt="Linux with OpenDeck" />
	<img src="https://img.shields.io/badge/Stream%20Deck-7.1%2B-14181D" alt="Stream Deck 7.1 or later" />
	<img src="https://img.shields.io/badge/OpenDeck-compatible-3ECF7A" alt="Works with OpenDeck" />
	<img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" />
</p>

Monitor your Claude Code sessions and approve or deny their permissions from a Stream Deck, with Elgato's own software or with [OpenDeck](https://github.com/nekename/OpenDeck). It is not an official Anthropic or Elgato product.

<p align="center">
	<img src="docs/preview.png" alt="Keys, in Spanish: finished session, pending question, approve, deny, session overview and session usage" width="700" />
</p>

## ✨ Features ✨

| Action | What it does |
|---|---|
| **Status light** | Whole key in one color, depending on what Claude needs |
| **Status** | Color and text for the state of the active session, and the tool in use |
| **Approve** and **Deny** | Answer the permission shown on the key, with the tool and a summary |
| **Always allow** | Approves and stops asking during the session. Disabled by default |
| **Switch session** | Add several keys and each one controls a different session. It also works with a dial |
| **Notice** | Blinks when a turn ends or Claude is waiting for you, until you press it |
| **Mode and model** | Permission mode and model of the active session |
| **Session overview** | How many sessions are in each color. Pressing it goes to the most urgent |
| **Background agents** | Agents and processes that are still running, with their description and elapsed time. Pressing it shows the next one |
| **Turn timer** | Duration of the current turn, or of the last one |
| **Session usage** and **Weekly usage** | Ring with the percentage used of each limit of your plan. Pressing it refreshes it |

- The usual prompt still appears in the terminal: you can answer in either place.
- If you do not answer in time, the plugin replies without a decision. It never approves or denies by default.
- The plugin runs on your machine, with no telemetry. The usage keys ask Claude Code, which checks your account.
- The keys use Spanish or English, following the language of the program.

## 🖥 Requirements

- **Claude Code 2.1.345 or later**, recommended. Versions from 2.1.63 work, but without the model (2.1.345) or the interrupt event (2.1.335).
- **Node.js 20.5.1 or later** on the system, to install the hooks and to use OpenDeck.
- One of these programs:

| System | Elgato software | OpenDeck |
|---|---|---|
| Windows 10/11 | Stream Deck 7.1 or later | Yes |
| Linux | Does not exist | Yes |

## 📦 Installation guide ⚙

Install the plugin in your program first, and then the hooks.

Download `com.franciscofdez05.claudecode-utility-streamdesk.streamDeckPlugin` from the [latest release](https://github.com/FranciscoFdez05/Claude-utility-streamdesk/releases/latest). The changes in each version are in the [changelog](CHANGELOG.en.md).

If you prefer to build the package into `dist/` from source, with Node.js 20.19 or later:

```sh
npm install
npm run pack
```

### Windows with the Elgato software

1. Double-click the `.streamDeckPlugin` file and accept the installation.
2. Drag the "Claude Code Utility" actions onto your keys.

### Windows with OpenDeck

1. Install Node.js and check that `node --version` works in a new terminal.
2. In OpenDeck, open **Plugins** and install the `.streamDeckPlugin` file.
3. Close the Elgato software: only one program can use the device and the plugin port.

### Linux with OpenDeck

1. Install OpenDeck and its udev rules following [its guide](https://github.com/nekename/OpenDeck#linux).
2. Install Node.js on the system. With nvm or fnm, OpenDeck may not find it: link `node` into a system path. With Flatpak, it also has to be installed outside the sandbox.
3. In OpenDeck, open **Plugins** and install the `.streamDeckPlugin` file.

### Connect Claude Code to the plugin (hooks)

Installing the plugin is not enough: Claude Code has to be told to report what it is doing. This is done with **hooks**, which send each event to this address:

```text
http://127.0.0.1:41837/claude-utility-streamdesk/hooks
```

**It is not a command or a web page**: you do not run it in a terminal or open it in a browser. It is the local address where the plugin listens while Stream Deck or OpenDeck is open. It goes in the Claude Code settings, together with a secret token, and the installer writes it for you.

#### Automatic installation (recommended)

1. Open Stream Deck or OpenDeck with the plugin installed and place an action on a key.
2. In the settings of that action, press **Install the hooks** and copy the command. It looks like this, with the path on your computer:

   ```sh
   node "PLUGIN_PATH/bin/hooksCli.js" install
   ```

3. Paste it in a terminal, review the changes it shows and answer `y` to accept them.
4. Open a new Claude Code session and send a message. The **Status light** key should turn blue.

The installer keeps your other hooks and saves a backup next to the original file. It writes to `~/.claude/settings.json` (`%USERPROFILE%\.claude\settings.json` on Windows) or to the folder in `CLAUDE_CONFIG_DIR`.

If you work from the repository, after `npm run build` you can use:

```sh
npm run hooks:install
npm run hooks:uninstall
```

To try it in a single project, add the path:

```sh
npm run hooks:install -- --settings path/to/project/.claude/settings.local.json
```

Uninstall the hooks before removing the plugin.

> The settings file will contain the plugin token. Do not publish it, not even in a dotfiles repository.

#### Manual installation

Only if you cannot use the installer:

1. In the settings of any action, copy the **Token**.
2. Back up `~/.claude/settings.json` and open it. If it does not exist, create it.
3. Add the block below and replace every `YOUR_TOKEN` with the copied token. If you already have a `hooks` section, add these events inside it instead of duplicating it.
4. If you use another port, also change `41837` in every address.

<details>
<summary>Show the full configuration</summary>

```json
{
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "PreToolUse": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "PermissionRequest": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3610, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "PostToolUse": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "PostToolUseFailure": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "Notification": [{ "matcher": "permission_prompt|idle_prompt", "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "Stop": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "StopFailure": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "SubagentStop": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "Interrupt": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "Elicitation": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "ElicitationResult": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 3, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }],
    "SessionEnd": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:41837/claude-utility-streamdesk/hooks", "timeout": 1, "headers": { "X-Claude-Utility-Token": "YOUR_TOKEN" } }] }]
  }
}
```

`Interrupt` requires Claude Code 2.1.335 or later: remove that line on older versions.

</details>

#### Check that it works

With Stream Deck or OpenDeck open, run the following. It does not change anything.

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

| Result | Meaning |
|---|---|
| `405` | **Correct**: the plugin is running and accepts the token. It only rejects the method, because hooks use `POST` and this test uses `GET` |
| `401` | The plugin is running, but the token is missing or not valid |
| `403` | The address is not exactly `127.0.0.1` with the plugin port. `localhost` does not work |
| `404` | The path is misspelled |
| `000` | Nothing is listening: open Stream Deck or OpenDeck and check the port |

This checks the plugin, not the hooks. If you get `405` and the keys do not react, look at **Status** in the action settings: it should say "Server running, hooks installed". Also check that your Claude Code settings do not have `disableAllHooks` on, or an `allowedHttpHookUrls` that leaves out `http://127.0.0.1:*`.

## 📋 Usage guide 🕹

1. Open Claude Code and send a message. The session appears then, not when you open it.
2. When Claude asks for permission, **Approve** and **Deny** light up with the request.
3. If there are several, they are handled in order. The key acts only on the request it shows, and ignores presses during the first half second.

**Read the yellow number.** `+13` means that 13 characters are not shown. A key cannot display a long command: if you do not recognize it, check it in the terminal.

<p align="center">
	<img src="docs/keys.png" alt="All the plugin keys in different states, in Spanish" width="480" />
</p>

### Several sessions at once

Add as many **Switch session** keys as sessions you use. Each one shows the state of its session and keeps it until it ends.

- Pressing a key makes its session the active one, with a white frame. **Approve**, **Deny**, **Status** and the others act on it.
- If it was already active, the key changes to another session that no key shows.
- With a single key, or with a dial, you go through all the sessions.

### Colors of the light

| Color | Meaning |
|---|---|
| 🟢 Green | It has finished or is waiting for your next message |
| 🔵 Blue | It is working |
| 🟡 Yellow | It is asking you a question or for permission |
| 🔴 Red | The turn ended with an error, or the plugin has a problem |
| ⚪ Gray | There are no sessions |

The light watches all sessions and shows the most urgent one, in this order: yellow, red, blue and green. Yellow and red blink. Pressing it makes that session the active one. A failed command does not turn it red, because Claude usually fixes it and goes on.

### Plan usage

This is the same data as `/usage`: the current 5-hour session and the week with all models. The ring is blue, yellow from 70% and red from 90%.

While any of these keys is visible, the plugin runs `claude -p /usage` every 2 minutes. It uses no messages and does not need the hooks. It shows "No data" if `claude` is not found, if you are not signed in with a subscription, or if your version does not support it (tested with 2.1.354).

### Settings

| Setting | Default | Notes |
|---|---|---|
| Port | 41837 | If you change it, reinstall the hooks |
| Wait | 300 s | How long a permission stays available on the key |
| Token | Random | Created on first start |
| Summary | On | Turn it off to keep commands off the key |
| Stop Claude | Off | On **Deny**: it also stops the turn. The key is then called "Stop" |
| All sessions | On | On **Status light**: turn it off to watch only the active one |
| All sessions | On | On **Background agents**: turn it off to see only those of the active one |
| Show text | On | On **Status light**: turn it off to see only the color |
| Blink | On | On **Status light** and **Notice** |

### Always allow: the risk

In Bash and PowerShell it authorizes only the exact command, and it is not offered if the command contains `*`. For other tools it authorizes **the whole tool**: with `Write`, for example, Claude can write files without asking until the session ends. Enable it only if you accept that.

### Messages on the keys

| Message | What to do |
|---|---|
| Port in use | Close the other program that uses it, or change the port and reinstall the hooks |
| Server not started | Restart the program and check the `logs` folder of the plugin |
| Hooks not installed | Follow the hook installation steps |
| Reinstall the hooks | The port has changed |
| Invalid token | Reinstall the hooks |
| Answer in the terminal | The request needs an answer that a key cannot give, or it has expired |

### Known limitations

- **With the plugin closed**, Claude Code is not blocked, but it shows `hook failed` notices in the terminal. This is how `http` hooks behave.
- If you answer in the terminal, the key may keep showing the request until the tool finishes. Pressing it does not change your answer.
- In `claude -p` runs with nobody to answer, a permission waits for the key until the time runs out.
- The "Waiting for you" notice arrives after a minute, and only in terminal or background sessions.
- If an agent or process finishes while Claude is working, the key may keep showing it until the turn ends. The time counts from when the plugin first sees it.
- Claude can only be stopped when denying a permission, not at any moment. Focusing the terminal is not included.

### Threat model

Approving a permission means letting Claude run something on your machine.

| Threat | Protection |
|---|---|
| Another machine on the network | The server listens only on `127.0.0.1` |
| A website open in your browser | Requests with `Origin`, with another `Host` or without the token are rejected |
| Another program without access to your files | Random 256-bit token, checked before reading the body |
| Approving the wrong request | One identifier per request, and the key answers only the one it shows |
| Misleading commands or secrets on screen | Invisible characters are removed, recognizable secrets are hidden and missing text is indicated |
| Failures or delays | Reply without a decision: the usual Claude Code prompt continues |

**What it does not cover:** a program already running as your user can read the token in `~/.claude-utility-streamdesk/config.json` or change your settings. Anyone with physical access to the keys can press them. Secret detection is based on patterns and can fail.

The plugin does not read or store conversations. Each decision is written to `~/.claude-utility-streamdesk/audit.log` with its date, session, tool and result, without the command.

## 🤝 Contributing 🤝

Issues and pull requests are welcome. Before sending changes:

```sh
npm run build
npm run typecheck
npm run lint
npm test
npm run validate
```

Variables use camelCase and comments use `//`. The [manual checklist](docs/checklist.md) (in Spanish) covers what the tests cannot check.

## 📜 License

[MIT](LICENSE). Includes [sdpi-components](https://sdpi-components.dev) (MIT). The state model is inspired by [agentsd](https://github.com/paultyng/agentsd), by Paul Tyng (MIT); none of its code was copied.

---

<p align="center">Developed with ❤ by <a href="https://github.com/FranciscoFdez05">Francisco</a></p>
