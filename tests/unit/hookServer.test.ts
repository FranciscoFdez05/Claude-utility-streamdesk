import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { HookServer } from "../../src/server/hookServer";
import { SessionManager } from "../../src/sessions/sessionManager";
import { bash, hook, send, startServer, testToken, until } from "../helpers";

let cleanups: (() => Promise<unknown>)[] = [];

async function start(options = {}) {
	const context = await startServer(options);
	cleanups.push(() => context.server.stop());
	return context;
}

afterEach(async () => {
	await Promise.all(cleanups.map((cleanup) => cleanup()));
	cleanups = [];
});

describe("authentication", () => {
	it("rejects a missing or wrong token without processing the event", async () => {
		const { server, manager } = await start();
		const body = JSON.stringify(hook("UserPromptSubmit", "s1"));
		expect((await send(server.port, { body, token: null })).status).toBe(401);
		expect((await send(server.port, { body, token: "b".repeat(64) })).status).toBe(401);
		expect((await send(server.port, { body, token: "" })).status).toBe(401);
		expect(manager.sessionCount).toBe(0);
	});

	it("answers 401 before the body arrives", async () => {
		const { server } = await start();
		const status = await new Promise((resolve, reject) => {
			const request = http.request({ host: "127.0.0.1", port: server.port, method: "POST", path: "/", agent: false, headers: { "Content-Length": 1000 } });
			request.on("response", (response) => resolve(response.resume().statusCode));
			request.on("error", reject);
			request.flushHeaders();
		});
		expect(status).toBe(401);
	});

	it("rejects browsers and foreign hosts even with a valid token", async () => {
		const { post, server } = await start();
		const event = hook("UserPromptSubmit", "s1");
		expect((await post(event, { headers: { Origin: "https://example.com" } })).status).toBe(403);
		expect((await post(event, { headers: { Host: `evil.test:${server.port}` } })).status).toBe(403);
	});

	it("listens only on the loopback interface", async () => {
		const { server } = await start();
		const address = (server as unknown as { server: http.Server }).server.address();
		expect(address).toMatchObject({ address: "127.0.0.1" });
	});
});

describe("validation", () => {
	it("rejects wrong routes, methods, types, sizes and shapes", async () => {
		const { server, post, manager } = await start({ maxBodyBytes: 2000 });
		const event = hook("UserPromptSubmit", "s1");
		expect((await post(event, { path: "/other" })).status).toBe(404);
		expect((await send(server.port, { method: "GET" })).status).toBe(405);
		expect((await post(event, { headers: { "Content-Type": "text/plain" } })).status).toBe(415);
		expect((await send(server.port, { body: "{not json" })).status).toBe(400);
		expect((await send(server.port, { body: "[]" })).status).toBe(422);
		expect((await post(hook("Unknown", "s1"))).status).toBe(422);
		expect((await post(hook("PermissionRequest", "s1"))).status).toBe(422);
		expect((await post({ ...event, padding: "x".repeat(3000) })).status).toBe(413);
		expect((await post({ ...event, padding: "x".repeat(3000) }, { headers: { "Transfer-Encoding": "chunked" } })).status).toBe(413);
		expect(manager.sessionCount).toBe(0);
	});

	it("drops conversation content", async () => {
		const { post, manager } = await start();
		await post(hook("UserPromptSubmit", "s1", { prompt: "private-text", transcriptPath: "private-path" }));
		await post(hook("Stop", "s1", { lastAssistantMessage: "private-text" }));
		expect(JSON.stringify(manager.activeSession)).not.toContain("private");
	});
});

describe("permissions", () => {
	it("keeps the response open until a decision and returns the exact format", async () => {
		const { post, manager, audit } = await start();
		const first = post(hook("PermissionRequest", "s1", bash("npm test")));
		await until(() => manager.pendingCount === 1);
		expect(manager.decide(manager.displayedPermission!.requestId, "allow")).toBe(true);
		expect(JSON.parse((await first).body)).toEqual({
			hookSpecificOutput: { hookEventName: "PermissionRequest", decision: { behavior: "allow" } }
		});

		const second = post(hook("PermissionRequest", "s1", bash("npm test")));
		await until(() => manager.pendingCount === 1);
		manager.decide(manager.displayedPermission!.requestId, "deny");
		expect(JSON.parse((await second).body).hookSpecificOutput.decision).toMatchObject({ behavior: "deny", message: expect.any(String) });
		expect(audit.map((entry) => entry.decision)).toEqual(["allow", "deny"]);
		expect(JSON.stringify(audit)).not.toContain("npm test");
	});

	it("answers without a decision on timeout", async () => {
		const { post, manager, audit } = await start({ permissionTimeoutMs: 150 });
		const reply = await post(hook("PermissionRequest", "s1", bash("npm test")));
		expect(reply).toMatchObject({ status: 200, body: "" });
		expect(manager.pendingCount).toBe(0);
		expect(manager.activeState).toBe("awaitingPermission");
		expect(audit).toEqual([]);
	});

	it("answers without a decision when the server stops", async () => {
		const { post, manager, server } = await start();
		const pending = post(hook("PermissionRequest", "s1", bash("npm test")));
		await until(() => manager.pendingCount === 1);
		await server.stop();
		expect(await pending).toMatchObject({ status: 200, body: "" });
	});

	it("forgets a request when the client disconnects", async () => {
		const { post, manager } = await start();
		const controller = new AbortController();
		const pending = post(hook("PermissionRequest", "s1", bash("npm test")), { signal: controller.signal }).catch(() => "aborted");
		await until(() => manager.pendingCount === 1);
		const { requestId } = manager.displayedPermission!;
		controller.abort();
		expect(await pending).toBe("aborted");
		await until(() => manager.pendingCount === 0);
		expect(manager.decide(requestId, "allow")).toBe(false);
	});

	it("does not hold tools that need an answer in the terminal", async () => {
		const { post, manager } = await start();
		const reply = await post(hook("PermissionRequest", "s1", { toolName: "AskUserQuestion", toolInput: {} }));
		expect(reply).toMatchObject({ status: 200, body: "" });
		expect(manager.activeSession?.terminalPermissionTool).toBe("AskUserQuestion");
	});

	it("resolves 40 simultaneous sessions, each with its own decision", async () => {
		const { post, manager } = await start();
		const count = 40;
		const replies = Array.from({ length: count }, (_, index) => post(hook("PermissionRequest", `s${index}`, bash(`echo ${index}`))));
		await until(() => manager.pendingCount === count);
		const expected = new Map<string, string>();
		while (manager.displayedPermission) {
			const { requestId, sessionId, toolInput } = manager.displayedPermission;
			expect(toolInput.command).toBe(`echo ${sessionId.slice(1)}`);
			const decision = Number(sessionId.slice(1)) % 3 === 0 ? "deny" : "allow";
			expected.set(sessionId, decision);
			expect(manager.decide(requestId, decision)).toBe(true);
		}
		const results = await Promise.all(replies);
		results.forEach((reply, index) => {
			expect(JSON.parse(reply.body).hookSpecificOutput.decision.behavior).toBe(expected.get(`s${index}`));
		});
	});

	it("answers other events while permissions are waiting", async () => {
		const { post, manager } = await start();
		const pending = post(hook("PermissionRequest", "s1", bash("npm test")));
		await until(() => manager.pendingCount === 1);
		const replies = await Promise.all(Array.from({ length: 50 }, (_, index) => post(hook("UserPromptSubmit", `other${index}`))));
		expect(replies.every((reply) => reply.status === 200 && reply.body === "")).toBe(true);
		expect(manager.displayedPermission?.sessionId).toBe("s1");
		manager.releaseAllPermissions();
		await pending;
	});
});

describe("busy port", () => {
	it("retries the same port until it is free", async () => {
		const blocker = await start();
		const { port } = blocker.server;
		const statuses: string[] = [];
		const server = new HookServer(new SessionManager(), {
			port, token: testToken, permissionTimeoutMs: 1000, retryDelayMs: 50, onStatusChange: (status) => statuses.push(status)
		});
		cleanups.push(() => server.stop());
		await server.start();
		expect(server.status).toBe("portInUse");
		await blocker.server.stop();
		await until(() => server.status === "listening");
		expect(server.port).toBe(port);
		expect(statuses).toEqual(["portInUse", "listening"]);
	});
});
