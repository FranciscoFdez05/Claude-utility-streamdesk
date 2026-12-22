import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

export const defaultPort = 41837;
export const defaultPermissionTimeoutSeconds = 300;
export const minPermissionTimeoutSeconds = 10;
export const maxPermissionTimeoutSeconds = 3600;

export const portSchema = z.number().int().min(1024).max(65535);
export const permissionTimeoutSchema = z.number().int().min(minPermissionTimeoutSeconds).max(maxPermissionTimeoutSeconds);

const configSchema = z.object({
	port: portSchema,
	token: z.string().regex(/^[a-f0-9]{64}$/),
	permissionTimeoutSeconds: permissionTimeoutSchema
});

export type PluginConfig = z.infer<typeof configSchema>;

// Shared by the Elgato software, OpenDeck and the hook installer: each program keeps
// its own global settings, so the token cannot live there.
export function getDataDir(): string {
	return path.join(os.homedir(), ".claude-utility-streamdesk");
}

export class ConfigStore {
	readonly configPath: string;

	constructor(readonly dataDir: string = getDataDir()) {
		this.configPath = path.join(dataDir, "config.json");
	}

	// Reads the configuration, creating it with a new token on first use.
	load(): PluginConfig {
		const existing = this.read();
		if (existing) {
			return existing;
		}

		fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
		const created: PluginConfig = {
			port: defaultPort,
			token: randomBytes(32).toString("hex"),
			permissionTimeoutSeconds: defaultPermissionTimeoutSeconds
		};
		try {
			// "wx" fails if another process created the file first; its token wins.
			fs.writeFileSync(this.configPath, serialize(created), { flag: "wx", mode: 0o600 });
			return created;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
				throw error;
			}
			const winner = this.read();
			if (!winner) {
				throw error;
			}
			return winner;
		}
	}

	update(changes: Partial<Pick<PluginConfig, "port" | "permissionTimeoutSeconds">>): PluginConfig {
		const next = configSchema.parse({ ...this.load(), ...changes });
		const temporaryPath = `${this.configPath}.${process.pid}.tmp`;
		fs.writeFileSync(temporaryPath, serialize(next), { mode: 0o600 });
		fs.renameSync(temporaryPath, this.configPath);
		return next;
	}

	private read(): PluginConfig | null {
		let text: string;
		try {
			text = fs.readFileSync(this.configPath, "utf8");
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") {
				return null;
			}
			throw error;
		}
		try {
			return configSchema.parse(JSON.parse(text));
		} catch {
			// The file is not replaced: a new token would silently invalidate the installed hooks.
			throw new Error(`Invalid configuration file: ${this.configPath}`);
		}
	}
}

function serialize(config: PluginConfig): string {
	return `${JSON.stringify(config, null, 2)}\n`;
}
