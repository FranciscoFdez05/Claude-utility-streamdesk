import path from "node:path";
import { fileURLToPath } from "node:url";
import { permissionTimeoutSchema, portSchema, type ConfigStore, type PluginConfig } from "./config/configStore";
import type { KeyRenderer } from "./actions/keyRenderer";
import { getUserSettingsPath, inspectHooks, type HooksStatus } from "./hooks/hookSettings";
import { readSettingsFile } from "./hooks/settingsFile";
import type { Problem } from "./render/keyViews";
import { HookServer } from "./server/hookServer";
import type { SessionManager } from "./sessions/sessionManager";

const checkIntervalMs = 30_000;

export type ControllerLogger = { info(message: string): void; error(message: string): void };

export type InspectorConfig = {
	event: "config";
	port: number;
	token: string;
	permissionTimeoutSeconds: number;
	serverStatus: string;
	hooksStatus: HooksStatus;
	installerPath: string;
	error: "invalidValues" | null;
};

// Connects configuration, server and keys: it owns the server and decides which problem
// the keys report.
export class PluginController {
	private server: HookServer | null = null;
	private config: PluginConfig;
	private hooksStatus: HooksStatus = "missing";
	private hasRejectedToken = false;
	private hasReceivedEvents = false;

	constructor(
		private readonly configStore: ConfigStore,
		private readonly manager: SessionManager,
		private readonly renderer: KeyRenderer,
		private readonly logger: ControllerLogger,
		private readonly settingsPath = getUserSettingsPath()
	) {
		this.config = configStore.load();
	}

	async start(): Promise<void> {
		await this.startServer();
		this.check();
		setInterval(() => this.check(), checkIntervalMs).unref();
		this.manager.on("changed", () => this.updateProblem());
	}

	async stop(): Promise<void> {
		await this.server?.stop();
	}

	getInspectorConfig(error: InspectorConfig["error"] = null): InspectorConfig {
		this.check();
		const { port, token, permissionTimeoutSeconds } = this.config;
		return {
			event: "config",
			port,
			token,
			permissionTimeoutSeconds,
			serverStatus: this.server?.status ?? "stopped",
			hooksStatus: this.hooksStatus,
			installerPath: path.join(path.dirname(fileURLToPath(import.meta.url)), "hooksCli.js"),
			error
		};
	}

	// Restarting the server releases the pending permissions without a decision.
	async saveConfig(values: { port?: unknown; permissionTimeoutSeconds?: unknown }): Promise<InspectorConfig> {
		const port = portSchema.safeParse(values.port);
		const permissionTimeoutSeconds = permissionTimeoutSchema.safeParse(values.permissionTimeoutSeconds);
		if (!port.success || !permissionTimeoutSeconds.success) {
			return this.getInspectorConfig("invalidValues");
		}
		const next = this.configStore.update({ port: port.data, permissionTimeoutSeconds: permissionTimeoutSeconds.data });
		const hasChanged = next.port !== this.config.port || next.permissionTimeoutSeconds !== this.config.permissionTimeoutSeconds;
		this.config = next;
		if (hasChanged) {
			this.hasReceivedEvents = false;
			await this.server?.stop();
			await this.startServer();
		}
		return this.getInspectorConfig();
	}

	private async startServer(): Promise<void> {
		this.server = new HookServer(this.manager, {
			port: this.config.port,
			token: this.config.token,
			permissionTimeoutMs: this.config.permissionTimeoutSeconds * 1000,
			onStatusChange: (status) => {
				this.logger.info(`Hook server: ${status}`);
				this.updateProblem();
			},
			onInvalidToken: () => this.setRejectedToken(true),
			onAuthenticated: () => {
				this.hasReceivedEvents = true;
				this.setRejectedToken(false);
			}
		});
		await this.server.start();
	}

	private setRejectedToken(hasRejectedToken: boolean): void {
		if (this.hasRejectedToken !== hasRejectedToken) {
			this.hasRejectedToken = hasRejectedToken;
			this.updateProblem();
		}
	}

	private check(): void {
		this.manager.pruneInactive();
		try {
			this.hooksStatus = inspectHooks(readSettingsFile(this.settingsPath).settings, this.config);
		} catch {
			this.logger.error("The Claude Code settings file could not be read");
			this.hooksStatus = "missing";
		}
		this.updateProblem();
	}

	private updateProblem(): void {
		this.renderer.setProblem(this.findProblem());
	}

	private findProblem(): Problem | null {
		const status = this.server?.status;
		if (status === "portInUse") {
			return "portInUse";
		}
		if (status !== "listening") {
			return "serverFailed";
		}
		if (this.hasRejectedToken && this.manager.sessionCount === 0) {
			return "invalidToken";
		}
		// If events have arrived, the hooks work even if they are installed per project.
		if (this.hasReceivedEvents) {
			return null;
		}
		if (this.hooksStatus === "wrongToken") {
			return "invalidToken";
		}
		const problems = { installed: null, missing: "hooksMissing", outdated: "hooksOutdated" } as const;
		return problems[this.hooksStatus];
	}
}
