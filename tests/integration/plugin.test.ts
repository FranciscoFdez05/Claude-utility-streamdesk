import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import { bash, hook, send, testToken, toSnakeCase, until, type RequestOptions } from "../helpers";

const pluginId = "com.franciscofdez05.claudecode-utility-streamdesk";
const pluginDir = path.resolve(`${pluginId}.sdPlugin`);

type Message = { event: string; context?: string; payload?: Record<string, unknown> };

// Imitates the program that runs the plugin. The differences of OpenDeck come from its
// source code (v2.14.3): plugin id with suffix, version 7.1.0 and platform "windows".
class FakeHost {
	readonly images = new Map<string, string>();
	readonly messages: Message[] = [];
	private socket!: WebSocket;

	private constructor(
		readonly port: number,
		readonly homeDir: string,
		private readonly server: WebSocketServer,
		private readonly child: ChildProcess
	) {}

	static async start(program: "elgato" | "openDeck"): Promise<FakeHost> {
		const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "streamdesk-home-"));
		const port = await findFreePort();
		const dataDir = path.join(homeDir, ".claude-utility-streamdesk");
		fs.mkdirSync(dataDir);
		fs.writeFileSync(path.join(dataDir, "config.json"), JSON.stringify({ port, token: testToken, permissionTimeoutSeconds: 30 }));

		const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
		await new Promise((resolve) => server.once("listening", resolve));
		const pluginUuid = program === "openDeck" ? `${pluginId}.sdPlugin` : pluginId;
		const info = {
			application: { font: "", language: "es", platform: "windows", platformVersion: "10", version: program === "openDeck" ? "7.1.0" : "8.0.0.24582" },
			plugin: { uuid: pluginUuid, version: "0.9.0.0" }, devicePixelRatio: 1, colors: {},
			devices: [{ id: "device", name: "Test", size: { rows: 3, columns: 5 }, type: 0 }]
		};
		const { port: hostPort } = server.address() as net.AddressInfo;
		const args = ["bin/plugin.js", "-port", String(hostPort), "-pluginUUID", pluginUuid, "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)];
		const env: NodeJS.ProcessEnv = { ...process.env, HOME: homeDir, USERPROFILE: homeDir };
		env.CLAUDE_CONFIG_DIR = path.join(homeDir, ".claude");
		installFakeClaude(homeDir, env);
		const child = spawn(process.execPath, args, { cwd: pluginDir, env, stdio: "ignore" });
		const host = new FakeHost(port, homeDir, server, child);
		await new Promise<void>((resolve) => {
			server.once("connection", (socket) => {
				host.socket = socket;
				socket.on("message", (data) => {
					const message = JSON.parse(String(data)) as Message;
					host.messages.push(message);
					if (message.event === "setImage") {
						host.images.set(message.context!, decodeURIComponent(String(message.payload!.image)));
					}
					if (message.event === "registerPlugin") {
						resolve();
					}
				});
			});
		});
		return host;
	}

	// "session#2" is a second key with the same action.
	emit(event: string, action: string, payload: object = {}): void {
		this.socket.send(JSON.stringify({ event, action: `${pluginId}.${action.split("#")[0]}`, context: action, device: "device", payload }));
	}

	appear(action: string, settings: object = {}, controller = "Keypad"): void {
		this.emit("willAppear", action, { settings, controller, coordinates: { column: 0, row: 0 }, isInMultiAction: false, state: 0 });
	}

	press(action: string, settings: object = {}): void {
		this.emit("keyDown", action, { settings, controller: "Keypad", coordinates: { column: 0, row: 0 }, isInMultiAction: false });
	}

	post(payload: object, options: RequestOptions = {}) {
		return send(this.port, { body: JSON.stringify(payload), ...options });
	}

	async shows(action: string, text: string): Promise<void> {
		await until(() => this.images.get(action)?.includes(text) ?? false).catch(() => {
			throw new Error(`"${action}" does not show "${text}": ${this.images.get(action)}`);
		});
	}

	async stop(): Promise<void> {
		const hasExited = new Promise((resolve) => this.child.once("exit", resolve));
		this.child.kill();
		await hasExited;
		this.server.close();
		fs.rmSync(this.homeDir, { recursive: true, force: true });
	}
}

// Replaces the PATH, so that the tests never run the real Claude Code.
function installFakeClaude(homeDir: string, env: NodeJS.ProcessEnv): void {
	const binDir = path.join(homeDir, "fake-bin");
	fs.mkdirSync(binDir);
	const result = "Current session: 17% used · resets 9:30pm\nCurrent week (all models): 83% used · resets Dec 28";
	fs.writeFileSync(path.join(binDir, "usage.json"), JSON.stringify(toSnakeCase({ numTurns: 0, totalCostUsd: 0, result })));
	fs.writeFileSync(path.join(binDir, "claude.cmd"), '@type "%~dp0usage.json"\r\n');
	fs.writeFileSync(path.join(binDir, "claude"), '#!/bin/sh\ncat "$(dirname "$0")/usage.json"\n', { mode: 0o755 });
	for (const key of Object.keys(env).filter((name) => name.toUpperCase() === "PATH")) {
		delete env[key];
	}
	const systemDirs = process.platform === "win32" ? [path.join(process.env.SystemRoot ?? "C:\\Windows", "System32")] : ["/usr/bin", "/bin"];
	env.PATH = [binDir, ...systemDirs].join(path.delimiter);
}

async function findFreePort(): Promise<number> {
	const server = net.createServer();
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address() as net.AddressInfo;
	await new Promise((resolve) => server.close(resolve));
	return port;
}

const waitUntilReadable = () => new Promise((resolve) => setTimeout(resolve, 600));
let host: FakeHost | undefined;

afterEach(async () => {
	await host?.stop();
	host = undefined;
});

describe.each(["elgato", "openDeck"] as const)("built plugin in %s", (program) => {
	it("shows a turn and answers the permission on the key", async () => {
		host = await FakeHost.start(program);
		["light", "overview", "timer", "status", "approve", "deny", "always-allow", "notice", "mode"].forEach((action) => host!.appear(action));
		host.appear("session", {}, "Encoder");
		await host.shows("status", "Hooks no");
		await host.shows("light", "#e53030");
		expect((await host.post(hook("UserPromptSubmit", "s1"), { token: null })).status).toBe(401);
		await host.shows("status", "Token no");

		await host.post(hook("UserPromptSubmit", "s1"));
		await host.shows("status", "Trabajando");
		await host.shows("light", "#2f7df6");
		await host.shows("timer", "0:01");
		await host.post(hook("PreToolUse", "s1", bash("npm test", { toolUseId: "t1" })));
		await host.shows("mode", "Opus 5.6");

		const allowed = host.post(hook("PermissionRequest", "s1", bash("API_KEY=private npm test")));
		await host.shows("approve", "npm test");
		await host.shows("light", "#ffd21f");
		expect(host.images.get("approve")).not.toContain("private");
		await host.shows("always-allow", "Desactivado");
		host.press("approve");
		await until(() => host!.messages.some((message) => message.event === "showAlert"));
		await waitUntilReadable();
		host.press("always-allow");
		host.press("approve");
		expect(JSON.parse((await allowed).body).hookSpecificOutput.decision).toEqual({ behavior: "allow" });

		const denied = host.post(hook("PermissionRequest", "s1", bash("rm -rf build")));
		await host.shows("deny", "rm -rf build");
		await waitUntilReadable();
		host.press("deny");
		expect(JSON.parse((await denied).body).hookSpecificOutput.decision.behavior).toBe("deny");

		await host.post(hook("Stop", "s1"));
		await host.shows("notice", "Turno");
		await host.shows("light", "#22b14c");
		await host.shows("overview", "Sesiones");
		host.press("notice");
		await host.shows("notice", "Sin avisos");

		await until(() => host!.messages.some((message) => message.event === "setFeedback" && message.payload?.value === "1/1"));
		const auditLog = fs.readFileSync(path.join(host.homeDir, ".claude-utility-streamdesk", "audit.log"), "utf8");
		expect(auditLog.trim().split("\n").map((line) => JSON.parse(line).decision)).toEqual(["allow", "deny"]);
		expect(auditLog).not.toMatch(/npm test|rm -rf/);
	});

	it("shows the plan usage without needing the hooks", async () => {
		host = await FakeHost.start(program);
		host.appear("usage-session");
		host.appear("usage-week");
		await host.shows("usage-session", "17%");
		await host.shows("usage-week", "83%");
	});

	it("shows the background work and moves to the next task when pressed", async () => {
		host = await FakeHost.start(program);
		host.appear("background");
		const backgroundTasks = [
			{ id: "a1", type: "subagent", status: "running", description: "Review" },
			{ id: "b1", type: "shell", status: "running", description: "Server" }
		];
		await host.post(hook("Stop", "s1", { backgroundTasks }));
		await host.shows("background", "Agente 1/2");
		await host.shows("background", "0:01");
		host.press("background");
		await host.shows("background", "Proceso 2/2");
		await host.post(hook("Stop", "s1", { backgroundTasks: [] }));
		await host.shows("background", "Nada en");
	});

	it("answers a different session from each session key", async () => {
		host = await FakeHost.start(program);
		["session#1", "session#2", "approve"].forEach((action) => host!.appear(action));
		const first = host.post(hook("PermissionRequest", "s1", bash("npm one")));
		await host.shows("approve", "npm one");
		const second = host.post(hook("PermissionRequest", "s2", bash("npm two")));
		await host.shows("session#1", "1/2");
		await host.shows("session#2", "2/2");
		host.press("session#2");
		await host.shows("approve", "npm two");
		await waitUntilReadable();
		host.press("approve");
		expect(JSON.parse((await second).body).hookSpecificOutput.decision).toEqual({ behavior: "allow" });
		await host.shows("session#2", "En espera");
		await host.shows("session#1", "Permiso");
		await host.shows("approve", "npm one");
		await waitUntilReadable();
		host.press("approve");
		expect(JSON.parse((await first).body).hookSpecificOutput.decision).toEqual({ behavior: "allow" });
	});

	it("denies and stops Claude when the key is set to do so", async () => {
		host = await FakeHost.start(program);
		host.appear("deny", { isInterrupting: true });
		const reply = host.post(hook("PermissionRequest", "s1", bash("npm test")));
		await host.shows("deny", "Parar");
		await waitUntilReadable();
		host.press("deny", { isInterrupting: true });
		expect(JSON.parse((await reply).body).hookSpecificOutput.decision).toMatchObject({ behavior: "deny", interrupt: true });
	});

	it("enables always allow from its settings and serves the inspector", async () => {
		host = await FakeHost.start(program);
		host.appear("always-allow");
		await host.shows("always-allow", "Hooks no");
		host.emit("didReceiveSettings", "always-allow", { settings: { isEnabled: true }, controller: "Keypad", coordinates: { column: 0, row: 0 }, isInMultiAction: false });
		const reply = host.post(hook("PermissionRequest", "s1", bash("npm test")));
		await host.shows("always-allow", "Orden exacta");
		await waitUntilReadable();
		host.press("always-allow");
		expect(JSON.parse((await reply).body).hookSpecificOutput.decision.updatedPermissions).toEqual([
			{ type: "addRules", rules: [{ toolName: "Bash", ruleContent: "npm test" }], behavior: "allow", destination: "session" }
		]);

		const findReply = () => host!.messages.filter((message) => message.event === "sendToPropertyInspector").at(-1)?.payload;
		host.emit("propertyInspectorDidAppear", "always-allow");
		host.emit("sendToPlugin", "always-allow", { event: "getConfig" });
		await until(() => findReply() !== undefined);
		expect(findReply()).toMatchObject({ port: host.port, token: testToken, serverStatus: "listening", hooksStatus: "missing" });

		const nextPort = await findFreePort();
		host.emit("sendToPlugin", "always-allow", { event: "saveConfig", port: nextPort, permissionTimeoutSeconds: 60 });
		await until(() => findReply()?.port === nextPort);
		expect((await send(nextPort, { body: JSON.stringify(hook("Stop", "s1")) })).status).toBe(200);
		host.emit("sendToPlugin", "always-allow", { event: "saveConfig", port: 80, permissionTimeoutSeconds: 60 });
		await until(() => findReply()?.error === "invalidValues");
	});
});

it("installer: shows the diff without the token and writes nothing without confirmation", async () => {
	const directory = fs.mkdtempSync(path.join(os.tmpdir(), "streamdesk-cli-"));
	const settingsPath = path.join(directory, "settings.json");
	fs.writeFileSync(settingsPath, '{\n  "model": "opus"\n}\n');
	const args = [path.join(pluginDir, "bin", "hooksCli.js"), "install", "--settings", settingsPath, "--data-dir", path.join(directory, "data")];
	const { stdout } = await new Promise<{ stdout: string }>((resolve) => {
		execFile(process.execPath, args, (_error, stdout) => resolve({ stdout })).stdin!.end("y\n");
	});
	const { token } = JSON.parse(fs.readFileSync(path.join(directory, "data", "config.json"), "utf8"));
	expect(stdout).toContain("PermissionRequest");
	expect(stdout).not.toContain(token);
	expect(fs.readFileSync(settingsPath, "utf8")).toBe('{\n  "model": "opus"\n}\n');
	fs.rmSync(directory, { recursive: true, force: true });
});
