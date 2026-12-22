import os from "node:os";
import path from "node:path";
import { maxPermissionTimeoutSeconds, type PluginConfig } from "../config/configStore";
import { tokenHeader } from "../server/auth";
import { hookEventNames, type HookEventName } from "../server/hookSchemas";
import { hookPath } from "../server/hookServer";

type HookHandler = { type?: unknown; url?: unknown; headers?: unknown } & Record<string, unknown>;
type HookGroup = { matcher?: string; hooks?: HookHandler[] } & Record<string, unknown>;
export type ClaudeSettings = { hooks?: Record<string, HookGroup[]> } & Record<string, unknown>;

export type HooksStatus = "installed" | "missing" | "outdated" | "wrongToken";

// The plugin decides when a permission expires; this is only an upper bound, so changing
// the waiting time does not require installing the hooks again.
const permissionHookTimeoutSeconds = maxPermissionTimeoutSeconds + 10;
const eventHookTimeoutSeconds = 3;
const sessionEndHookTimeoutSeconds = 1;

const minHttpHookVersion = [2, 1, 63];
const minInterruptVersion = [2, 1, 335];

export function getUserSettingsPath(): string {
	return path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "settings.json");
}

export function parseVersion(text: string): number[] | null {
	const match = text.match(/(\d+)\.(\d+)\.(\d+)/);
	return match ? match.slice(1, 4).map(Number) : null;
}

export function supportsHttpHooks(version: number[]): boolean {
	return isAtLeast(version, minHttpHookVersion);
}

// Interrupt is left out when the version is unknown or older than the event.
export function getSupportedEvents(version: number[] | null): HookEventName[] {
	return hookEventNames.filter((eventName) => eventName !== "Interrupt" || (version !== null && isAtLeast(version, minInterruptVersion)));
}

export function addHooks(settings: ClaudeSettings, config: PluginConfig, eventNames: readonly HookEventName[]): ClaudeSettings {
	const result = removeHooks(settings);
	const hooks = { ...result.hooks };
	for (const eventName of eventNames) {
		hooks[eventName] = [...(hooks[eventName] ?? []), buildGroup(eventName, config)];
	}
	return { ...result, hooks };
}

// Removes only the hooks of this plugin and the containers that they leave empty.
export function removeHooks(settings: ClaudeSettings): ClaudeSettings {
	const result = structuredClone(settings);
	if (!isRecord(result.hooks)) {
		return result;
	}
	let hasRemoved = false;
	for (const [eventName, groups] of Object.entries(result.hooks)) {
		if (!Array.isArray(groups) || !groups.some(hasOwnHook)) {
			continue;
		}
		hasRemoved = true;
		const remaining = groups
			.map((group) => (hasOwnHook(group) ? { ...group, hooks: group.hooks!.filter((handler) => !isOwnHook(handler)) } : group))
			.filter((group, index) => !hasOwnHook(groups[index]!) || group.hooks!.length > 0);
		if (remaining.length > 0) {
			result.hooks[eventName] = remaining;
		} else {
			delete result.hooks[eventName];
		}
	}
	if (hasRemoved && Object.keys(result.hooks).length === 0) {
		delete result.hooks;
	}
	return result;
}

export function inspectHooks(settings: ClaudeSettings, config: PluginConfig): HooksStatus {
	const groups = isRecord(settings.hooks) ? Object.values(settings.hooks).filter(Array.isArray).flat() : [];
	const handlers = groups.filter(hasOwnHook).flatMap((group: HookGroup) => group.hooks!.filter(isOwnHook));
	if (handlers.length === 0) {
		return "missing";
	}
	if (handlers.some((handler) => handler.url !== buildUrl(config))) {
		return "outdated";
	}
	const hasToken = (handler: HookHandler) => isRecord(handler.headers) && handler.headers[tokenHeader] === config.token;
	return handlers.every(hasToken) ? "installed" : "wrongToken";
}

// Settings that would stop the hooks from running, to warn about them.
export function findBlockers(settings: ClaudeSettings): ("disableAllHooks" | "allowedHttpHookUrls" | "sandbox")[] {
	const isSandboxed = isRecord(settings.sandbox) && settings.sandbox.enabled === true;
	return [
		...(settings.disableAllHooks === true ? (["disableAllHooks"] as const) : []),
		...(settings.allowedHttpHookUrls !== undefined ? (["allowedHttpHookUrls"] as const) : []),
		...(isSandboxed ? (["sandbox"] as const) : [])
	];
}

function buildGroup(eventName: HookEventName, config: PluginConfig): HookGroup {
	const timeout =
		eventName === "PermissionRequest" ? permissionHookTimeoutSeconds
		: eventName === "SessionEnd" ? sessionEndHookTimeoutSeconds
		: eventHookTimeoutSeconds;
	const handler = { type: "http", url: buildUrl(config), timeout, headers: { [tokenHeader]: config.token } };
	return eventName === "Notification" ? { matcher: "permission_prompt|idle_prompt", hooks: [handler] } : { hooks: [handler] };
}

function buildUrl(config: PluginConfig): string {
	return `http://127.0.0.1:${config.port}${hookPath}`;
}

function isOwnHook(handler: unknown): boolean {
	return isRecord(handler) && handler.type === "http" && typeof handler.url === "string" && /^http:\/\/127\.0\.0\.1:\d+\//.test(handler.url) && handler.url.endsWith(hookPath);
}

function hasOwnHook(group: unknown): boolean {
	return isRecord(group) && Array.isArray(group.hooks) && group.hooks.some(isOwnHook);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAtLeast(version: number[], minimum: number[]): boolean {
	for (const [index, required] of minimum.entries()) {
		const current = version[index] ?? 0;
		if (current !== required) {
			return current > required;
		}
	}
	return true;
}
