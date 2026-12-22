import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { SessionManager } from "../sessions/sessionManager";
import { checkRequest } from "./auth";
import { parseHookEvent } from "./hookSchemas";
import { buildResponseBody } from "./permissionResponse";

export const hookPath = "/claude-utility-streamdesk/hooks";

export type ServerStatus = "stopped" | "listening" | "portInUse" | "failed";

export type HookServerOptions = {
	port: number;
	token: string;
	permissionTimeoutMs: number;
	maxBodyBytes?: number;
	retryDelayMs?: number;
	onStatusChange?: (status: ServerStatus) => void;
	onInvalidToken?: () => void;
	onAuthenticated?: () => void;
};

// A PostToolUse event carries the whole tool result, so the limit has to be generous.
const defaultMaxBodyBytes = 10 * 1024 * 1024;
const defaultRetryDelayMs = 5000;

export class HookServer {
	private server: Server | null = null;
	private retryTimer: NodeJS.Timeout | null = null;
	private currentStatus: ServerStatus = "stopped";
	private isStopping = false;

	constructor(
		private readonly sessionManager: SessionManager,
		private readonly options: HookServerOptions
	) {}

	get status(): ServerStatus {
		return this.currentStatus;
	}

	get port(): number {
		const address = this.server?.address();
		return address && typeof address === "object" ? address.port : this.options.port;
	}

	// Resolves after the first attempt. If the port is busy it keeps retrying the same
	// port, because the URL written in the hooks is fixed.
	start(): Promise<void> {
		this.isStopping = false;
		return new Promise((resolve) => {
			const server = createServer({ headersTimeout: 5000, requestTimeout: 15_000 }, (request, response) => {
				this.handle(request, response).catch(() => reply(response, 500));
			});
			server.maxConnections = 200;
			server.on("error", (error: NodeJS.ErrnoException) => {
				if (this.server !== server) {
					return;
				}
				this.server = null;
				this.setStatus(error.code === "EADDRINUSE" ? "portInUse" : "failed");
				if (!this.isStopping) {
					this.retryTimer = setTimeout(() => void this.start(), this.options.retryDelayMs ?? defaultRetryDelayMs);
				}
				resolve();
			});
			this.server = server;
			server.listen({ port: this.options.port, host: "127.0.0.1", exclusive: true }, () => {
				this.setStatus("listening");
				resolve();
			});
		});
	}

	// Pending permissions are released without a decision before closing.
	async stop(): Promise<void> {
		this.isStopping = true;
		if (this.retryTimer) {
			clearTimeout(this.retryTimer);
			this.retryTimer = null;
		}
		this.sessionManager.releaseAllPermissions();
		const server = this.server;
		this.server = null;
		if (server?.listening) {
			await new Promise<void>((resolve) => {
				server.close(() => resolve());
				server.closeIdleConnections();
				setTimeout(() => server.closeAllConnections(), 200).unref();
			});
		}
		this.setStatus("stopped");
	}

	private setStatus(status: ServerStatus): void {
		if (this.currentStatus !== status) {
			this.currentStatus = status;
			this.options.onStatusChange?.(status);
		}
	}

	private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
		// Every rejection up to this point happens without reading the body.
		const authResult = checkRequest(request.headers, this.port, this.options.token);
		if (authResult !== "ok") {
			if (authResult === "invalidToken") {
				this.options.onInvalidToken?.();
			}
			return reject(response, authResult === "invalidToken" ? 401 : 403);
		}
		this.options.onAuthenticated?.();
		if (request.url !== hookPath) {
			return reject(response, 404);
		}
		if (request.method !== "POST") {
			return reject(response, 405);
		}
		if (!/^application\/json\b/i.test(request.headers["content-type"] ?? "")) {
			return reject(response, 415);
		}

		const maxBodyBytes = this.options.maxBodyBytes ?? defaultMaxBodyBytes;
		if (Number(request.headers["content-length"] ?? 0) > maxBodyBytes) {
			return reject(response, 413);
		}
		const body = await readBody(request, maxBodyBytes);
		if (body === null) {
			return reject(response, 413);
		}

		let json: unknown;
		try {
			json = JSON.parse(body);
		} catch {
			return reply(response, 400);
		}
		const event = parseHookEvent(json);
		if (!event) {
			return reply(response, 422);
		}

		if (event.eventName !== "PermissionRequest") {
			this.sessionManager.handleEvent(event);
			return reply(response, 200);
		}

		const requestId = this.sessionManager.requestPermission(event, this.options.permissionTimeoutMs, (decision) => {
			reply(response, 200, buildResponseBody(decision));
		});
		response.on("close", () => {
			if (requestId && !response.writableFinished) {
				this.sessionManager.cancelPermission(requestId);
			}
		});
	}
}

function readBody(request: IncomingMessage, maxBodyBytes: number): Promise<string | null> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		let size = 0;
		request.on("data", (chunk: Buffer) => {
			size += chunk.length;
			if (size > maxBodyBytes) {
				request.pause();
				request.removeAllListeners("data");
				resolve(null);
				return;
			}
			chunks.push(chunk);
		});
		request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
		request.on("error", reject);
	});
}

// Closes the connection, since part of the body may still be unread.
function reject(response: ServerResponse, statusCode: number): void {
	response.setHeader("Connection", "close");
	reply(response, statusCode);
}

function reply(response: ServerResponse, statusCode: number, body = ""): void {
	if (response.writableEnded || response.destroyed) {
		return;
	}
	if (body) {
		response.setHeader("Content-Type", "application/json");
	}
	response.writeHead(statusCode).end(body);
}
