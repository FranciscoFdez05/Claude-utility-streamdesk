import { describe, expect, it, vi } from "vitest";
import { parseHookEvent, type HookEvent } from "../../src/server/hookSchemas";
import type { PermissionDecision } from "../../src/server/permissionResponse";
import { SessionManager } from "../../src/sessions/sessionManager";
import { buildBackgroundView } from "../../src/render/keyViews";
import { getStrings } from "../../src/render/strings";
import { getCurrentTool } from "../../src/sessions/sessionState";
import { bash, hook, toSnakeCase } from "../helpers";

function parse(eventName: string, sessionId: string, extra: object = {}): HookEvent {
	const event = parseHookEvent(hook(eventName, sessionId, extra));
	if (!event) {
		throw new Error("Invalid test event");
	}
	return event;
}

function setUp(now: () => number = Date.now) {
	const manager = new SessionManager(() => {}, now);
	const answers: Record<string, PermissionDecision["kind"]> = {};
	const emit = (eventName: string, sessionId: string, extra = {}) => manager.handleEvent(parse(eventName, sessionId, extra));
	const ask = (sessionId: string, command: string, extra = {}) =>
		manager.requestPermission(parse("PermissionRequest", sessionId, bash(command, extra)), 60_000, (decision) => {
			answers[command] = decision.kind;
		})!;
	return { manager, answers, emit, ask };
}

describe("states", () => {
	it("follows a turn", () => {
		const { manager, emit, ask } = setUp();
		expect(manager.activeState).toBe("disconnected");
		emit("UserPromptSubmit", "s1");
		expect(manager.activeState).toBe("processing");
		emit("PreToolUse", "s1", bash("ls", { toolUseId: "t1" }));
		expect(getCurrentTool(manager.activeSession!)).toBe("Bash");
		ask("s1", "ls");
		expect(manager.activeState).toBe("awaitingPermission");
		emit("PostToolUse", "s1", bash("ls", { toolUseId: "t1" }));
		expect(manager.activeState).toBe("processing");
		emit("Elicitation", "s1");
		expect(manager.activeState).toBe("awaitingElicitation");
		emit("ElicitationResult", "s1");
		emit("Stop", "s1");
		expect(manager.activeState).toBe("idle");
		expect(manager.activeSession?.notice).toBe("turnEnded");
		emit("SessionEnd", "s1");
		expect(manager.activeState).toBe("disconnected");
	});

	it("ignores the mode and model of subagents", () => {
		const { manager, emit } = setUp();
		emit("PreToolUse", "s1", bash("ls", { model: "claude-opus-5-6" }));
		emit("PreToolUse", "s1", bash("ls", { model: "claude-haiku-5-5", agentId: "a1", permissionMode: "plan" }));
		expect(manager.activeSession).toMatchObject({ model: "claude-opus-5-6", permissionMode: "default" });
	});

	it("keeps the notice until it is acknowledged", () => {
		const { manager, emit } = setUp();
		emit("Stop", "s1");
		emit("Notification", "s1", { notificationType: "idle_prompt" });
		expect(manager.sessionWithNotice?.notice).toBe("inputPending");
		expect(manager.acknowledgeNotice()).toBe(true);
		expect(manager.acknowledgeNotice()).toBe(false);
	});

	it("prunes inactive sessions but never one with a pending permission", () => {
		let now = 0;
		const { manager, emit, ask } = setUp(() => now);
		emit("Stop", "old");
		ask("waiting", "ls");
		now = 2 * 60 * 60 * 1000;
		manager.pruneInactive();
		expect(manager.sessionCount).toBe(1);
		manager.releaseAllPermissions();
	});
});

describe("light", () => {
	const light = (manager: SessionManager, watchesAllSessions = true) => manager.getLightSession(watchesAllSessions)?.light;

	it("changes color with the turn", () => {
		const { manager, emit, ask } = setUp();
		expect(light(manager)).toBeUndefined();
		emit("UserPromptSubmit", "s1");
		expect(light(manager)).toBe("working");
		const requestId = ask("s1", "ls");
		expect(light(manager)).toBe("question");
		manager.decide(requestId, "allow");
		expect(light(manager)).toBe("working");
		emit("PreToolUse", "s1", { toolName: "AskUserQuestion", toolInput: {}, toolUseId: "t1" });
		expect(light(manager)).toBe("question");
		emit("PostToolUse", "s1", { toolName: "AskUserQuestion", toolInput: {}, toolUseId: "t1" });
		emit("StopFailure", "s1");
		expect(light(manager)).toBe("problem");
		emit("UserPromptSubmit", "s1");
		emit("Stop", "s1");
		expect(light(manager)).toBe("finished");
	});

	it("watches the most urgent session or only the active one", () => {
		const { manager, emit } = setUp();
		emit("Stop", "s1");
		emit("UserPromptSubmit", "s2");
		emit("StopFailure", "s3");
		emit("Elicitation", "s4");
		expect(light(manager)).toBe("question");
		expect(light(manager, false)).toBe("finished");
		expect(manager.countLights()).toEqual({ finished: 1, working: 1, question: 1, problem: 1 });
		manager.focusMostUrgent();
		expect(manager.activeSession?.sessionId).toBe("s4");
	});

	it("times the turn and keeps the last duration", () => {
		let now = 1000;
		const { manager, emit } = setUp(() => now);
		emit("UserPromptSubmit", "s1");
		now += 65_000;
		expect(manager.activeTurnMs).toBe(65_000);
		emit("Stop", "s1");
		now += 5000;
		expect(manager.activeTurnMs).toBe(65_000);
	});
});

// Payloads captured from Claude Code 2.1.354.
describe("background tasks", () => {
	const agentTask = { id: "a1", type: "subagent", status: "running", description: "Review" };
	const shellTask = { id: "b1", type: "shell", status: "running", description: "Dev server", command: "npm run dev" };
	const launchAgent = { toolName: "Agent", toolInput: { description: "Review", prompt: "private" }, toolResponse: { status: "async_launched", agentId: "a1" } };
	const launchShell = { toolName: "Bash", toolInput: { command: "npm run dev", description: "Dev server" }, toolResponse: { backgroundTaskId: "b1" } };
	const finish = (taskId: string) => ({ prompt: `<task-notification>\n<task-id>${taskId}</task-id>\n<status>completed</status>\n</task-notification>` });
	const labels = (manager: SessionManager, watchesAllSessions = true) => manager.getBackgroundTasks(watchesAllSessions).map(({ task }) => task.label);

	it("follows agents and processes until they finish", () => {
		let now = 0;
		const { manager, emit } = setUp(() => now);
		emit("PostToolUse", "s1", launchShell);
		now = 1000;
		emit("PostToolUse", "s1", launchAgent);
		expect(labels(manager)).toEqual(["Review", "Dev server"]);
		now = 5000;
		emit("Stop", "s1", { backgroundTasks: [shellTask, agentTask] });
		expect(manager.getBackgroundTasks(true).map(({ task }) => task.startedAt)).toEqual([1000, 0]);
		emit("SubagentStop", "s1", { agentId: "a1", backgroundTasks: [shellTask, agentTask] });
		expect(labels(manager)).toEqual(["Dev server"]);
		emit("UserPromptSubmit", "s1", finish("b1"));
		expect(labels(manager)).toEqual([]);
	});

	it("corrects itself with the list sent at the end of the turn", () => {
		const { manager, emit } = setUp();
		emit("PostToolUse", "s1", launchShell);
		emit("Stop", "s1");
		expect(labels(manager)).toEqual(["Dev server"]);
		emit("Stop", "s1", { backgroundTasks: [agentTask, null, { type: "shell" }] });
		expect(labels(manager)).toEqual(["Review"]);
		emit("PostToolUse", "s1", { toolName: "TaskStop", toolInput: toSnakeCase({ taskId: "a1" }) });
		expect(labels(manager)).toEqual([]);
	});

	it("ignores foreground work and prompts that only mention a task", () => {
		const { manager, emit } = setUp();
		emit("PostToolUse", "s1", { ...launchAgent, toolResponse: { status: "completed", agentId: "a2" } });
		emit("PostToolUse", "s1", bash("ls", { toolResponse: { stdout: "" } }));
		expect(labels(manager)).toEqual([]);
		emit("PostToolUse", "s1", launchShell);
		emit("UserPromptSubmit", "s1", { prompt: `look: ${finish("b1").prompt}` });
		expect(labels(manager)).toEqual(["Dev server"]);
	});

	it("does not keep the prompt or the tool result", () => {
		const event = parse("PostToolUse", "s1", { ...launchShell, toolResponse: { backgroundTaskId: "b1", stdout: "private" } });
		expect(JSON.stringify(event)).not.toContain("private");
		expect(JSON.stringify(parse("UserPromptSubmit", "s1", { prompt: "private" }))).not.toContain("private");
	});

	it("shows one task at a time, of all sessions or only the active one", () => {
		let now = 0;
		const { manager, emit } = setUp(() => now);
		const context = { manager, strings: getStrings("en"), problem: null, isBlinkOn: true };
		expect(buildBackgroundView(context, {}).isDimmed).toBe(true);
		emit("Stop", "s1", { backgroundTasks: [shellTask] });
		emit("Stop", "s2", { backgroundTasks: [agentTask] });
		now = 65_000;
		expect(buildBackgroundView(context, {})).toMatchObject({ title: "1:05", subtitle: "Agent 1/2", detail: "Review", footer: "s2" });
		expect(buildBackgroundView(context, {}, 1)).toMatchObject({ subtitle: "Process 2/2", footer: "s1" });
		expect(buildBackgroundView(context, {}, 2).subtitle).toBe("Agent 1/2");
		expect(buildBackgroundView(context, { watchesAllSessions: false })).toMatchObject({ subtitle: "Process", footer: "s1" });
	});

	it("keeps a quiet session while something runs in it", () => {
		let now = 0;
		const { manager, emit } = setUp(() => now);
		emit("Stop", "s1", { backgroundTasks: [shellTask] });
		now = 2 * 60 * 60 * 1000;
		manager.pruneInactive();
		expect(manager.sessionCount).toBe(1);
	});
});

describe("permission selection", () => {
	it("does not replace the displayed request when another one arrives", () => {
		const { manager, answers, ask } = setUp();
		const first = ask("s1", "one");
		const second = ask("s2", "two");
		expect(manager.displayedPermission?.requestId).toBe(first);
		expect(manager.decide(second, "allow")).toBe(false);
		expect(manager.decide(first, "allow")).toBe(true);
		expect(answers).toEqual({ one: "allow" });
		expect(manager.displayedPermission?.requestId).toBe(second);
		expect(manager.decide(first, "allow")).toBe(false);
		manager.releaseAllPermissions();
	});

	it("respects a manual session change", () => {
		const { manager, emit, ask } = setUp();
		emit("UserPromptSubmit", "s2");
		ask("s1", "one");
		manager.cycleSession(1);
		expect(manager.displayedPermission).toBeUndefined();
		emit("PreToolUse", "s2", bash("ls"));
		expect(manager.activeSession?.sessionId).toBe("s2");
		manager.releaseAllPermissions();
	});

	it("releases only the request of the tool that ran", () => {
		const { manager, answers, emit, ask } = setUp();
		emit("PreToolUse", "s1", bash("one", { toolUseId: "t1" }));
		emit("PreToolUse", "s1", bash("two", { toolUseId: "t2" }));
		ask("s1", "one");
		ask("s1", "two");
		emit("PostToolUse", "s1", bash("two", { toolUseId: "t2" }));
		expect(answers).toEqual({ two: "none" });
		expect(manager.displayedPermission?.toolInput.command).toBe("one");
		manager.releaseAllPermissions();
	});

	it("keeps the request of a background subagent when the main agent stops", () => {
		const { manager, answers, emit, ask } = setUp();
		ask("s1", "main");
		ask("s1", "background", { agentId: "a1" });
		emit("Stop", "s1");
		expect(answers).toEqual({ main: "none" });
		emit("SubagentStop", "s1", { agentId: "a1" });
		expect(answers).toEqual({ main: "none", background: "none" });
		expect(manager.pendingCount).toBe(0);
	});

	it("releases everything without a decision when the session ends", () => {
		const { answers, emit, ask } = setUp();
		ask("s1", "one");
		emit("SessionEnd", "s1");
		expect(answers).toEqual({ one: "none" });
	});
});

describe("allow for the session", () => {
	it("allows only the exact command and refuses wildcards", () => {
		const manager = new SessionManager();
		const respond = vi.fn();
		const request = (command: string) =>
			manager.requestPermission(parse("PermissionRequest", "s1", bash(command)), 60_000, respond)!;
		expect(manager.decide(request("npm test"), "allowForSession")).toBe(true);
		expect(respond).toHaveBeenCalledWith({ kind: "allowForSession", rule: { toolName: "Bash", ruleContent: "npm test" } });
		expect(manager.decide(request("rm *.log"), "allowForSession")).toBe(false);
		expect(manager.pendingCount).toBe(1);
		manager.releaseAllPermissions();
	});
});
