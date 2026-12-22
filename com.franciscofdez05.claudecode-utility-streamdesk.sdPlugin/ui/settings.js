// Uses only the documented sdpi-components client, which also works in OpenDeck.
const texts = {
	es: {
		summary: "Resumen", interrupt: "Parar a Claude", allSessions: "Todas las sesiones", showText: "Mostrar texto", enabled: "Activar", blinking: "Parpadear", status: "Estado", port: "Puerto", timeout: "Espera (s)", token: "Token",
		save: "Guardar", copy: "Copiar", copied: "Copiado", copyFailed: "Usa Ctrl+C", help: "Instalar los hooks",
		alwaysWarning: "Claude Code dejará de preguntar durante la sesión: por esa orden exacta en Bash y PowerShell, o por la herramienta entera en las demás.",
		helpIntro: "Ejecuta esta orden en un terminal. Necesita Node.js 20 o posterior, muestra los cambios y pide confirmación:",
		helpNote: "Si cambias el puerto, repite la instalación.",
		listening: "Servidor activo", portInUse: "Puerto ocupado", failed: "Servidor no iniciado", stopped: "Servidor no iniciado",
		installed: "hooks instalados", missing: "hooks no instalados", outdated: "reinstala los hooks", wrongToken: "token no válido, reinstala los hooks",
		invalidValues: "Puerto: 1024-65535. Espera: 10-3600."
	},
	en: {
		summary: "Summary", interrupt: "Stop Claude", allSessions: "All sessions", showText: "Show text", enabled: "Enable", blinking: "Blink", status: "Status", port: "Port", timeout: "Wait (s)", token: "Token",
		save: "Save", copy: "Copy", copied: "Copied", copyFailed: "Use Ctrl+C", help: "Install the hooks",
		alwaysWarning: "Claude Code will stop asking during the session: for that exact command in Bash and PowerShell, or for the whole tool otherwise.",
		helpIntro: "Run this command in a terminal. It needs Node.js 20 or later, shows the changes and asks for confirmation:",
		helpNote: "If you change the port, install them again.",
		listening: "Server running", portInUse: "Port in use", failed: "Server not started", stopped: "Server not started",
		installed: "hooks installed", missing: "hooks not installed", outdated: "reinstall the hooks", wrongToken: "invalid token, reinstall the hooks",
		invalidValues: "Port: 1024-65535. Wait: 10-3600."
	}
};

const client = SDPIComponents.streamDeckClient;
const find = (id) => document.getElementById(id);
let strings = texts.en;

client.sendToPropertyInspector.subscribe(({ payload }) => {
	if (payload?.event === "config") {
		showConfig(payload);
	}
});

find("save").addEventListener("click", () =>
	client.send("sendToPlugin", { event: "saveConfig", port: Number(find("port").value), permissionTimeoutSeconds: Number(find("permissionTimeout").value) })
);
find("toggleHelp").addEventListener("click", () => (find("help").hidden = !find("help").hidden));
find("copyToken").addEventListener("click", (event) => copyFrom(find("token"), event.currentTarget));
find("copyCommand").addEventListener("click", (event) => copyFrom(find("command"), event.currentTarget));

void initialize();

async function initialize() {
	const { info, actionInfo } = await client.getConnectionInfo();
	strings = info.application.language.toLowerCase().startsWith("es") ? texts.es : texts.en;
	document.querySelectorAll("[data-label]").forEach((element) => element.setAttribute("label", strings[element.dataset.label]));
	document.querySelectorAll("[data-text]").forEach((element) => (element.textContent = strings[element.dataset.text]));
	const actionName = actionInfo.action.split(".").at(-1);
	document.querySelectorAll("[data-actions]").forEach((element) => (element.hidden = !element.dataset.actions.split(" ").includes(actionName)));
	await client.send("sendToPlugin", { event: "getConfig" });
}

function showConfig(config) {
	find("port").value = config.port;
	find("permissionTimeout").value = config.permissionTimeoutSeconds;
	find("token").value = config.token;
	find("command").value = `node "${config.installerPath}" install`;
	const status = find("status");
	status.textContent = config.error ? strings[config.error] : `${strings[config.serverStatus]}, ${strings[config.hooksStatus]}`;
	status.className = config.error || config.serverStatus !== "listening" || config.hooksStatus !== "installed" ? "error" : "";
}

// OpenDeck shows this page in an iframe, where the clipboard API may be blocked.
async function copyFrom(field, button) {
	const isSecret = field.type === "password";
	let hasCopied;
	try {
		await navigator.clipboard.writeText(field.value);
		hasCopied = true;
	} catch {
		if (isSecret) {
			field.type = "text";
		}
		field.select();
		hasCopied = document.execCommand("copy");
		if (isSecret && hasCopied) {
			field.type = "password";
		}
	}
	button.textContent = hasCopied ? strings.copied : strings.copyFailed;
	setTimeout(() => (button.textContent = strings.copy), 1500);
}
