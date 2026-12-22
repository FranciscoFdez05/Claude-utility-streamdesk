const es = {
	usage: "Uso: hooksCli.js <install|uninstall> [--settings <ruta>] [--dry-run]",
	failed: "No se ha cambiado nada:",
	noChanges: "No hay nada que cambiar.",
	question: "¿Aplicar estos cambios? [s/N]",
	needsTerminal: "Hace falta un terminal interactivo para confirmar los cambios.",
	cancelled: "Cancelado. No se ha cambiado nada.",
	backup: "Copia de seguridad:",
	installed: "Hooks instalados. Este archivo contiene ahora el token del plugin: no lo publiques.",
	uninstalled: "Hooks desinstalados.",
	versionTooOld: "Claude Code 2.1.63 o posterior es necesario para los hooks http.",
	withoutInterrupt: "Sin el evento Interrupt: requiere Claude Code 2.1.335 y no se ha podido confirmar esa versión.",
	blockers: {
		disableAllHooks: "Aviso: disableAllHooks está activo, así que los hooks no se ejecutarán.",
		allowedHttpHookUrls: "Aviso: allowedHttpHookUrls está definido; añade http://127.0.0.1:* a la lista.",
		sandbox: "Aviso: el sandbox está activo; añade 127.0.0.1 a sandbox.network.allowedDomains."
	}
};

export type CliStrings = typeof es;

const en: CliStrings = {
	usage: "Usage: hooksCli.js <install|uninstall> [--settings <path>] [--dry-run]",
	failed: "Nothing was changed:",
	noChanges: "Nothing to change.",
	question: "Apply these changes? [y/N]",
	needsTerminal: "An interactive terminal is needed to confirm the changes.",
	cancelled: "Cancelled. Nothing was changed.",
	backup: "Backup:",
	installed: "Hooks installed. This file now contains the plugin token: do not publish it.",
	uninstalled: "Hooks uninstalled.",
	versionTooOld: "Claude Code 2.1.63 or later is required for http hooks.",
	withoutInterrupt: "Without the Interrupt event: it needs Claude Code 2.1.335 and that version could not be confirmed.",
	blockers: {
		disableAllHooks: "Warning: disableAllHooks is on, so the hooks will not run.",
		allowedHttpHookUrls: "Warning: allowedHttpHookUrls is defined; add http://127.0.0.1:* to the list.",
		sandbox: "Warning: the sandbox is on; add 127.0.0.1 to sandbox.network.allowedDomains."
	}
};

export function getCliStrings(locale: string): CliStrings {
	return locale.toLowerCase().startsWith("es") ? es : en;
}
