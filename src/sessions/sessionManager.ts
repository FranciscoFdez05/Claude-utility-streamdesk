import { EventEmitter } from "node:events";
import type { AuditDecision, AuditEntry } from "../config/auditLog";
import type { HookEvent } from "../server/hookSchemas";
import type { PermissionDecision } from "../server/permissionResponse";
import { PermissionQueue, type PendingPermission } from "./permissionQueue";
import { buildSessionRule, isInteractiveTool } from "./sessionRule";
import { applyEvent, createSession, getSessionLight, getSessionState, type RunningTask, type Session, type SessionLight, type SessionState } from "./sessionState";

const idlePruneMs = 60 * 60 * 1000;
const busyPruneMs = 6 * 60 * 60 * 1000;
const maxSessions = 100;

// What needs the user first goes first.
const lightPriority: readonly SessionLight[] = ["question", "problem", "working", "finished"];

type SessionManagerEvents = { changed: [] };

export class SessionManager extends EventEmitter<SessionManagerEvents> {
	private readonly sessions = new Map<string, Session>();
	private readonly permissions = new PermissionQueue();
	private activeSessionId: string | null = null;

	constructor(
		private readonly onDecision: (entry: AuditEntry) => void = () => {},
		private readonly getNow: () => number = Date.now
	) {
		super();
		this.setMaxListeners(0);
	}

	get activeSession(): Session | undefined {
		return this.activeSessionId === null ? undefined : this.sessions.get(this.activeSessionId);
	}

	get activeState(): SessionState {
		return this.getState(this.activeSession);
	}

	getState(session: Session | undefined): SessionState {
		return getSessionState(session, session !== undefined && this.permissions.first(session.sessionId) !== undefined);
	}

	getSession(sessionId: string): Session | undefined {
		return this.sessions.get(sessionId);
	}

	get sessionIds(): string[] {
		return [...this.sessions.keys()];
	}

	// The only request that the keys show and can answer.
	get displayedPermission(): PendingPermission | undefined {
		return this.activeSessionId === null ? undefined : this.permissions.first(this.activeSessionId);
	}

	get pendingCount(): number {
		return this.permissions.list().length;
	}

	get sessionCount(): number {
		return this.sessions.size;
	}

	getPosition(session: Session): number {
		return this.sessionIds.indexOf(session.sessionId) + 1;
	}

	get sessionWithNotice(): Session | undefined {
		return this.activeSession?.notice ? this.activeSession : [...this.sessions.values()].find((session) => session.notice);
	}

	// Session that sets the color of the light: the active one or the most urgent of all.
	getLightSession(watchesAllSessions: boolean): { session: Session; light: SessionLight } | undefined {
		const candidates = watchesAllSessions ? [...this.sessions.values()] : this.activeSession ? [this.activeSession] : [];
		const lights = candidates.map((session) => ({ session, light: this.getLight(session) }));
		// The active session wins a tie, so that the light does not jump between equals.
		const isActive = ({ session }: { session: Session }) => Number(session.sessionId === this.activeSessionId);
		return lights.sort((a, b) => lightPriority.indexOf(a.light) - lightPriority.indexOf(b.light) || isActive(b) - isActive(a))[0];
	}

	countLights(): Record<SessionLight, number> {
		const counts = { finished: 0, working: 0, question: 0, problem: 0 };
		for (const session of this.sessions.values()) {
			counts[this.getLight(session)]++;
		}
		return counts;
	}

	// Background work of the active session or of all of them: agents first, then the oldest.
	getBackgroundTasks(watchesAllSessions: boolean): { session: Session; task: RunningTask }[] {
		const sessions = watchesAllSessions ? [...this.sessions.values()] : this.activeSession ? [this.activeSession] : [];
		return sessions
			.flatMap((session) => [...session.backgroundTasks.values()].map((task) => ({ session, task })))
			.sort((a, b) => Number(b.task.kind === "agent") - Number(a.task.kind === "agent") || a.task.startedAt - b.task.startedAt);
	}

	getElapsedMs(startedAt: number): number {
		return this.getNow() - startedAt;
	}

	// Duration of the current turn of the active session, or of the last one.
	get activeTurnMs(): number | null {
		const session = this.activeSession;
		if (!session) {
			return null;
		}
		return session.turnStartedAt === null ? session.lastTurnMs : this.getNow() - session.turnStartedAt;
	}

	// Brings the session that sets the color of the light to the front.
	focusMostUrgent(): void {
		const target = this.getLightSession(true);
		if (target) {
			target.session.notice = null;
			this.activeSessionId = target.session.sessionId;
			this.emit("changed");
		}
	}

	handleEvent(event: HookEvent): void {
		const previousCount = this.pendingCount;
		this.track(event);
		switch (event.eventName) {
			case "PreToolUse":
				this.permissions.noteToolUse(event);
				break;
			case "PostToolUse":
			case "PostToolUseFailure":
				this.permissions.releaseFinishedTool(event);
				break;
			case "UserPromptSubmit":
			case "Stop":
			case "StopFailure":
			case "Interrupt":
				this.releaseAgent(event.sessionId, undefined);
				break;
			case "SubagentStop":
				if (event.agentId) {
					this.releaseAgent(event.sessionId, event.agentId);
				}
				break;
			case "SessionEnd":
				this.removeSession(event.sessionId);
				break;
		}
		// Only when a request went away: otherwise it would undo a manual session change.
		if (this.pendingCount < previousCount) {
			this.focusNextPermission();
		}
		this.emit("changed");
	}

	// Returns the id of the request, or null if it was answered without a decision at once.
	requestPermission(event: HookEvent, timeoutMs: number, respond: (decision: PermissionDecision) => void): string | null {
		const session = this.track(event);
		if (isInteractiveTool(event.toolName ?? "") || this.permissions.isFull) {
			session.terminalPermissionTool = event.toolName ?? "";
			respond({ kind: "none" });
			this.emit("changed");
			return null;
		}
		const permission = this.permissions.add(event, timeoutMs, respond, (expired) => {
			const owner = this.sessions.get(expired.sessionId);
			if (owner) {
				owner.terminalPermissionTool = expired.toolName;
			}
			this.focusNextPermission();
			this.emit("changed");
		});
		this.focusNextPermission();
		this.emit("changed");
		return permission.requestId;
	}

	// Answers one specific request. Returns false if it is no longer the displayed one.
	decide(requestId: string, decision: AuditDecision): boolean {
		const permission = this.displayedPermission;
		if (!permission || permission.requestId !== requestId) {
			return false;
		}
		const response = toResponse(permission, decision);
		if (!response || !this.permissions.settle(requestId, response)) {
			return false;
		}
		const { sessionId, toolName } = permission;
		this.focusNextPermission();
		this.emit("changed");
		this.onDecision({ requestId, sessionId, toolName, decision });
		return true;
	}

	// The client closed the connection, so there is nobody left to answer.
	cancelPermission(requestId: string): void {
		if (this.permissions.settle(requestId, { kind: "none" })) {
			this.focusNextPermission();
			this.emit("changed");
		}
	}

	releaseAllPermissions(): void {
		this.permissions.releaseWhere(() => true);
		this.emit("changed");
	}

	selectSession(sessionId: string): void {
		if (this.sessions.has(sessionId)) {
			this.activeSessionId = sessionId;
			this.emit("changed");
		}
	}

	cycleSession(step: number): void {
		const sessionIds = this.sessionIds;
		if (sessionIds.length === 0) {
			return;
		}
		const current = this.activeSessionId === null ? 0 : sessionIds.indexOf(this.activeSessionId);
		const next = (((current + step) % sessionIds.length) + sessionIds.length) % sessionIds.length;
		this.activeSessionId = sessionIds[next] ?? null;
		this.emit("changed");
	}

	// Dismisses the notice and brings its session to the front.
	acknowledgeNotice(): boolean {
		const session = this.sessionWithNotice;
		if (!session) {
			return false;
		}
		session.notice = null;
		if (!this.displayedPermission) {
			this.activeSessionId = session.sessionId;
		}
		this.emit("changed");
		return true;
	}

	pruneInactive(): void {
		const now = this.getNow();
		let hasChanged = false;
		for (const session of [...this.sessions.values()]) {
			const limit = session.isProcessing || session.backgroundTasks.size > 0 ? busyPruneMs : idlePruneMs;
			if (now - session.lastActivityAt > limit && !this.permissions.first(session.sessionId)) {
				this.removeSession(session.sessionId);
				hasChanged = true;
			}
		}
		if (hasChanged) {
			this.emit("changed");
		}
	}

	// The agent moved on, so its requests were answered in the terminal.
	private releaseAgent(sessionId: string, agentId: string | undefined): void {
		this.permissions.releaseWhere((permission) => permission.sessionId === sessionId && permission.agentId === agentId);
	}

	private getLight(session: Session): SessionLight {
		return getSessionLight(session, this.permissions.first(session.sessionId) !== undefined);
	}

	private track(event: HookEvent): Session {
		let session = this.sessions.get(event.sessionId);
		if (!session) {
			session = createSession(event, this.getNow());
			this.makeRoom();
			this.sessions.set(event.sessionId, session);
			this.activeSessionId ??= event.sessionId;
		}
		applyEvent(session, event, this.getNow());
		return session;
	}

	private makeRoom(): void {
		if (this.sessions.size < maxSessions) {
			return;
		}
		const oldest = [...this.sessions.values()]
			.filter((session) => !this.permissions.first(session.sessionId))
			.sort((a, b) => a.lastActivityAt - b.lastActivityAt)[0];
		if (oldest) {
			this.removeSession(oldest.sessionId);
		}
	}

	private removeSession(sessionId: string): void {
		this.permissions.releaseWhere((permission) => permission.sessionId === sessionId);
		this.sessions.delete(sessionId);
		if (this.activeSessionId === sessionId) {
			this.activeSessionId = this.sessions.keys().next().value ?? null;
		}
	}

	// Never replaces a request that is already on screen.
	private focusNextPermission(): void {
		if (this.displayedPermission) {
			return;
		}
		const next = this.permissions.first();
		if (next) {
			this.activeSessionId = next.sessionId;
		}
	}
}

function toResponse(permission: PendingPermission, decision: AuditDecision): PermissionDecision | null {
	if (decision !== "allowForSession") {
		return { kind: decision };
	}
	const rule = buildSessionRule(permission.toolName, permission.toolInput);
	return rule ? { kind: "allowForSession", rule } : null;
}
