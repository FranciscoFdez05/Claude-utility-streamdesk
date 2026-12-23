import type { BackgroundTask } from "../server/backgroundFields";
import type { HookEvent } from "../server/hookSchemas";
import { isInteractiveTool } from "./sessionRule";

export type SessionState = "idle" | "processing" | "awaitingPermission" | "awaitingElicitation" | "disconnected";

// Traffic light of a session: what it needs from the user at a glance.
export type SessionLight = "finished" | "working" | "question" | "problem";

export type SessionNotice = "turnEnded" | "inputPending" | null;

export type RunningTask = BackgroundTask & { startedAt: number };

export type Session = {
	sessionId: string;
	cwd: string;
	isProcessing: boolean;
	isAwaitingElicitation: boolean;
	// Permission that can only be answered in the terminal: it expired here, or the
	// tool needs an answer that a key cannot give.
	terminalPermissionTool: string | null;
	hasFailed: boolean;
	notice: SessionNotice;
	// Running tools by tool use id, with the agent that launched them.
	activeTools: Map<string, { toolName: string; agentId: string | undefined }>;
	// Agents and processes that keep running after the turn that launched them, by id.
	backgroundTasks: Map<string, RunningTask>;
	permissionMode: string | null;
	model: string | null;
	lastActivityAt: number;
	turnStartedAt: number | null;
	// Duration of the last finished turn.
	lastTurnMs: number | null;
};

export function createSession(event: HookEvent, now: number): Session {
	return {
		sessionId: event.sessionId,
		cwd: event.cwd ?? "",
		isProcessing: false,
		isAwaitingElicitation: false,
		terminalPermissionTool: null,
		hasFailed: false,
		notice: null,
		activeTools: new Map(),
		backgroundTasks: new Map(),
		permissionMode: null,
		model: null,
		lastActivityAt: now,
		turnStartedAt: null,
		lastTurnMs: null
	};
}

// Applies an event to the session. Permission requests are handled by PermissionQueue.
export function applyEvent(session: Session, event: HookEvent, now: number): void {
	const isMainAgent = event.agentId === undefined;
	session.lastActivityAt = now;
	if (isMainAgent) {
		session.permissionMode = event.permissionMode ?? session.permissionMode;
		session.model = event.model ?? session.model;
	}

	updateBackgroundTasks(session, event, now);

	switch (event.eventName) {
		case "UserPromptSubmit":
			startWork(session, now);
			session.turnStartedAt = now;
			session.notice = null;
			session.hasFailed = false;
			break;
		case "PreToolUse":
			if (isMainAgent) {
				startWork(session, now);
				if (isInteractiveTool(event.toolName ?? "")) {
					session.terminalPermissionTool = event.toolName ?? "";
				}
			}
			if (event.toolUseId && event.toolName) {
				session.activeTools.set(event.toolUseId, { toolName: event.toolName, agentId: event.agentId });
			}
			break;
		case "PermissionRequest":
			session.notice = null;
			break;
		case "PostToolUse":
		case "PostToolUseFailure":
			if (event.toolUseId) {
				session.activeTools.delete(event.toolUseId);
			}
			session.terminalPermissionTool = null;
			break;
		case "Notification":
			if (event.notificationType === "idle_prompt") {
				session.notice = "inputPending";
			} else if (event.notificationType === "permission_prompt") {
				session.terminalPermissionTool ??= "";
			}
			break;
		case "Stop":
			endWork(session, now);
			session.notice = "turnEnded";
			break;
		case "StopFailure":
			endWork(session, now);
			session.hasFailed = true;
			session.notice = "turnEnded";
			break;
		case "Interrupt":
			endWork(session, now);
			break;
		case "SubagentStop":
			clearTools(session, event.agentId);
			break;
		case "Elicitation":
			session.isAwaitingElicitation = true;
			break;
		case "ElicitationResult":
			session.isAwaitingElicitation = false;
			break;
		case "SessionEnd":
			break;
	}
}

export function getSessionState(session: Session | undefined, hasPendingPermission: boolean): SessionState {
	if (!session) {
		return "disconnected";
	}
	if (hasPendingPermission || session.terminalPermissionTool !== null) {
		return "awaitingPermission";
	}
	if (session.isAwaitingElicitation) {
		return "awaitingElicitation";
	}
	return session.isProcessing ? "processing" : "idle";
}

export function getSessionLight(session: Session, hasPendingPermission: boolean): SessionLight {
	const state = getSessionState(session, hasPendingPermission);
	if (state === "awaitingPermission" || state === "awaitingElicitation") {
		return "question";
	}
	if (state === "processing") {
		return "working";
	}
	return session.hasFailed ? "problem" : "finished";
}

export function getCurrentTool(session: Session): string | null {
	return [...session.activeTools.values()].at(-1)?.toolName ?? null;
}

function updateBackgroundTasks(session: Session, event: HookEvent, now: number): void {
	const tasks = session.backgroundTasks;
	const add = (task: BackgroundTask) => tasks.set(task.taskId, { ...task, startedAt: tasks.get(task.taskId)?.startedAt ?? now });
	if (event.runningTasks) {
		const runningIds = new Set(event.runningTasks.map((task) => task.taskId));
		for (const taskId of [...tasks.keys()].filter((id) => !runningIds.has(id))) {
			tasks.delete(taskId);
		}
		event.runningTasks.forEach(add);
	}
	if (event.launchedTask) {
		add(event.launchedTask);
	}
	event.finishedTaskIds?.forEach((taskId) => tasks.delete(taskId));
	// The list sent when an agent stops still includes that agent.
	if (event.eventName === "SubagentStop" && event.agentId) {
		tasks.delete(event.agentId);
	}
}

function startWork(session: Session, now: number): void {
	session.isProcessing = true;
	session.hasFailed = false;
	session.turnStartedAt ??= now;
	session.terminalPermissionTool = null;
}

function endWork(session: Session, now: number): void {
	if (session.turnStartedAt !== null) {
		session.lastTurnMs = now - session.turnStartedAt;
		session.turnStartedAt = null;
	}
	session.isProcessing = false;
	session.isAwaitingElicitation = false;
	session.terminalPermissionTool = null;
	clearTools(session, undefined);
}

function clearTools(session: Session, agentId: string | undefined): void {
	for (const [toolUseId, tool] of session.activeTools) {
		if (tool.agentId === agentId) {
			session.activeTools.delete(toolUseId);
		}
	}
}
