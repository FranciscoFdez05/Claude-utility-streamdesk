import http from "node:http";
import { HookServer, hookPath, type HookServerOptions } from "../src/server/hookServer";
import { SessionManager } from "../src/sessions/sessionManager";
import type { AuditEntry } from "../src/config/auditLog";

export const testToken = "a".repeat(64);

export type TestReply = { status: number; body: string; ms: number };

export type RequestOptions = {
	body?: string;
	headers?: http.OutgoingHttpHeaders;
	token?: string | null;
	method?: string;
	path?: string;
	signal?: AbortSignal;
};

export async function startServer(options: Partial<HookServerOptions> = {}) {
	const audit: AuditEntry[] = [];
	const manager = new SessionManager((entry) => audit.push(entry));
	const server = new HookServer(manager, { port: 0, token: testToken, permissionTimeoutMs: 5000, ...options });
	await server.start();
	const post = (payload: object, extra: RequestOptions = {}) =>
		send(server.port, { body: JSON.stringify(payload), ...extra });
	return { manager, server, audit, post };
}

export function send(port: number, options: RequestOptions = {}): Promise<TestReply> {
	const startedAt = Date.now();
	return new Promise((resolve, reject) => {
		const token = options.token === undefined ? testToken : options.token;
		const headers: http.OutgoingHttpHeaders = { "Content-Type": "application/json", ...options.headers };
		if (token !== null) {
			headers["X-Claude-Utility-Token"] = token;
		}
		const request = http.request(
			{ host: "127.0.0.1", port, path: options.path ?? hookPath, method: options.method ?? "POST", headers, signal: options.signal, agent: false },
			(response) => {
				let body = "";
				response.on("data", (chunk) => (body += chunk));
				response.on("end", () => resolve({ status: response.statusCode ?? 0, body, ms: Date.now() - startedAt }));
			}
		);
		request.on("error", reject);
		request.end(options.body);
	});
}

// Builds a payload with the field names captured from Claude Code 2.1.354.
export function hook(hookEventName: string, sessionId: string, extra: object = {}): Record<string, unknown> {
	return toSnakeCase({ hookEventName, sessionId, cwd: `/work/${sessionId}`, permissionMode: "default", ...extra });
}

export function bash(command: string, extra: object = {}): object {
	return { toolName: "Bash", toolInput: { command, description: "test" }, model: "claude-opus-5-6", ...extra };
}

export function toSnakeCase(fields: object): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(fields).map(([key, value]) => [key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`), value])
	);
}

export async function until(condition: () => boolean, timeoutMs = 3000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (!condition()) {
		if (Date.now() > deadline) {
			throw new Error("Condition not met in time");
		}
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
}
