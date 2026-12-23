import streamDeck from "@elgato/streamdeck";
import { BackgroundAction, LightAction, ModeAction, NoticeAction, OverviewAction, SessionAction, StatusAction, TimerAction } from "./actions/infoActions";
import { KeyRenderer } from "./actions/keyRenderer";
import { AlwaysAllowAction, ApproveAction, DenyAction } from "./actions/permissionAction";
import { SessionUsageAction, WeekUsageAction } from "./actions/usageAction";
import { AuditLog } from "./config/auditLog";
import { ConfigStore } from "./config/configStore";
import { PluginController } from "./pluginController";
import { getStrings } from "./render/strings";
import { SessionManager } from "./sessions/sessionManager";
import { UsageMonitor } from "./usage/usageMonitor";
import { readUsage } from "./usage/usageReader";

// "debug" and "trace" write every message to the log, including the token sent to the
// Property Inspector, so the level must stay at "info".
streamDeck.logger.setLevel("info");

const configStore = new ConfigStore();
const auditLog = new AuditLog(configStore.dataDir);
const manager = new SessionManager((entry) => {
	try {
		auditLog.record(entry);
	} catch (error) {
		streamDeck.logger.error("The decision could not be written to the audit log", error);
	}
});
const renderer = new KeyRenderer(manager, getStrings(streamDeck.info.application.language));
const controller = new PluginController(configStore, manager, renderer, {
	info: (message) => streamDeck.logger.info(message),
	error: (message) => streamDeck.logger.error(message)
});
const usageMonitor = new UsageMonitor(() => readUsage(configStore.dataDir), (message) => streamDeck.logger.error(message));
usageMonitor.on("changed", () => renderer.schedule());

for (const action of [
	new LightAction(renderer),
	new StatusAction(renderer),
	new ApproveAction(renderer),
	new DenyAction(renderer),
	new AlwaysAllowAction(renderer),
	new SessionAction(renderer),
	new NoticeAction(renderer),
	new ModeAction(renderer),
	new OverviewAction(renderer),
	new BackgroundAction(renderer),
	new TimerAction(renderer),
	new SessionUsageAction(renderer, usageMonitor),
	new WeekUsageAction(renderer, usageMonitor)
]) {
	streamDeck.actions.registerAction(action);
}

streamDeck.ui.onSendToPlugin(async (event) => {
	const payload = event.payload;
	if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
		return;
	}
	if (payload.event === "getConfig") {
		await streamDeck.ui.sendToPropertyInspector(controller.getInspectorConfig());
	} else if (payload.event === "saveConfig") {
		await streamDeck.ui.sendToPropertyInspector(await controller.saveConfig(payload));
	}
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.once(signal, () => void controller.stop().finally(() => process.exit(0)));
}

await controller.start();
await streamDeck.connect();
