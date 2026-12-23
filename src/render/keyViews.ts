import path from "node:path";
import type { Usage } from "../usage/usageReader";
import type { SessionKeyContent } from "../sessions/sessionKeys";
import type { SessionManager } from "../sessions/sessionManager";
import { buildSessionRule } from "../sessions/sessionRule";
import { getCurrentTool, type Session } from "../sessions/sessionState";
import type { GlyphName } from "./glyphs";
import type { KeyView, Tone } from "./keyImage";
import type { Strings } from "./strings";
import { hideSecrets, shortenToolName, summarizeTool } from "./summary";

export type Problem = "portInUse" | "serverFailed" | "hooksMissing" | "hooksOutdated" | "invalidToken";

export type ViewContext = {
	manager: SessionManager;
	strings: Strings;
	problem: Problem | null;
	isBlinkOn: boolean;
};

export type PermissionKeySettings = { showsSummary?: boolean };
export type AlwaysAllowSettings = PermissionKeySettings & { isEnabled?: boolean };
export type DenySettings = PermissionKeySettings & { isInterrupting?: boolean };
export type NoticeSettings = { isBlinking?: boolean };
export type BackgroundSettings = { watchesAllSessions?: boolean };
export type LightSettings = NoticeSettings & { watchesAllSessions?: boolean; showsText?: boolean };

// A permission key also reports which request it shows: pressing it acts only on that one.
export type PermissionKeyView = { view: KeyView; requestId: string | null };

export function buildProblemView({ problem, strings }: ViewContext): KeyView | null {
	return problem ? { tone: "error", icon: "problem", title: strings.failed, detail: strings[problem] } : null;
}

export function buildStatusView({ manager, strings }: ViewContext): KeyView {
	const session = manager.activeSession;
	if (!session) {
		return { tone: "neutral", icon: "status", title: strings.noSession, isDimmed: true };
	}
	const footer = getSessionName(session);
	const state = manager.activeState;
	if (state === "awaitingPermission") {
		const toolName = manager.displayedPermission?.toolName ?? session.terminalPermissionTool ?? "";
		const detail = manager.displayedPermission ? "" : strings.answerInTerminal;
		return { tone: "permission", icon: "question", title: strings.awaitingPermission, subtitle: shortenToolName(toolName), detail, footer };
	}
	if (state === "awaitingElicitation") {
		return { tone: "elicitation", icon: "question", title: strings.awaitingElicitation, detail: strings.answerInTerminal, footer };
	}
	if (state === "processing") {
		return { tone: "processing", icon: "working", title: strings.processing, subtitle: shortenToolName(getCurrentTool(session) ?? ""), footer };
	}
	return session.hasFailed
		? { tone: "error", icon: "problem", title: strings.failed, footer }
		: { tone: "idle", icon: "approve", title: strings.idle, footer };
}

export function buildDecisionView(context: ViewContext, decision: "approve" | "deny", settings: DenySettings): PermissionKeyView {
	const isInterrupting = decision === "deny" && settings.isInterrupting === true;
	const title = isInterrupting ? context.strings.denyAndInterrupt : context.strings[decision];
	return buildPermissionView(context, decision, decision, title, settings);
}

export function buildAlwaysAllowView(context: ViewContext, settings: AlwaysAllowSettings): PermissionKeyView {
	const { manager, strings } = context;
	if (settings.isEnabled !== true) {
		return { view: { tone: "neutral", icon: "always-allow", title: strings.alwaysAllow, detail: strings.disabled, isDimmed: true }, requestId: null };
	}
	const permission = manager.displayedPermission;
	const rule = permission && buildSessionRule(permission.toolName, permission.toolInput);
	if (permission && !rule) {
		return { view: { tone: "neutral", icon: "always-allow", title: strings.alwaysAllow, detail: strings.notOffered, isDimmed: true }, requestId: null };
	}
	const result = buildPermissionView(context, "permission", "always-allow", strings.alwaysAllow, settings);
	if (rule) {
		result.view.footer = rule.ruleContent === undefined ? strings.wholeTool : strings.exactCommand;
	}
	return result;
}

// Green: finished. Blue: working. Yellow: it needs an answer. Red: something failed.
export function buildLightView({ manager, strings, problem, isBlinkOn }: ViewContext, settings: LightSettings): KeyView {
	const hasText = settings.showsText !== false;
	const isLit = settings.isBlinking === false || isBlinkOn;
	if (problem) {
		return { tone: "error", title: strings.lightProblem, light: { color: "problem", isLit: true, hasText } };
	}
	const target = manager.getLightSession(settings.watchesAllSessions !== false);
	if (!target) {
		return { tone: "neutral", title: strings.noSession, light: { color: "off", isLit: true, hasText } };
	}
	const { session, light } = target;
	const titles = {
		finished: strings.lightFinished,
		working: strings.processing,
		question: strings.awaitingElicitation,
		problem: strings.lightProblem
	};
	const needsUser = light === "question" || light === "problem";
	return { tone: "neutral", title: titles[light], footer: getSessionName(session), light: { color: light, isLit: isLit || !needsUser, hasText } };
}

export function buildOverviewView({ manager, strings }: ViewContext): KeyView {
	return { tone: "neutral", title: strings.sessions, counts: manager.countLights() };
}

// Shows one task at a time; "position" grows with each press and wraps around.
export function buildBackgroundView({ manager, strings }: ViewContext, settings: BackgroundSettings, position = 0): KeyView {
	const tasks = manager.getBackgroundTasks(settings.watchesAllSessions !== false);
	const index = tasks.length > 0 ? position % tasks.length : 0;
	const current = tasks[index];
	if (!current) {
		return { tone: "neutral", icon: "background", title: strings.background, detail: strings.noBackground, isDimmed: true };
	}
	const { session, task } = current;
	return {
		tone: "processing",
		icon: "background",
		title: formatDuration(manager.getElapsedMs(task.startedAt)),
		subtitle: tasks.length > 1 ? `${strings[task.kind]} ${index + 1}/${tasks.length}` : strings[task.kind],
		detail: hideSecrets(task.label),
		isExcerpt: true,
		footer: getSessionName(session)
	};
}

export function buildTimerView({ manager, strings }: ViewContext): KeyView {
	const session = manager.activeSession;
	const turnMs = manager.activeTurnMs;
	if (!session || turnMs === null) {
		return { tone: "neutral", icon: "timer", title: strings.turn, detail: session ? strings.unknown : strings.noSession, isDimmed: true };
	}
	const isRunning = session.turnStartedAt !== null;
	return {
		tone: isRunning ? "processing" : "idle",
		icon: "timer",
		title: formatDuration(turnMs),
		subtitle: isRunning ? strings.turn : strings.lastTurn,
		footer: getSessionName(session)
	};
}

export function buildUsageView({ strings }: Pick<ViewContext, "strings">, usage: Usage | null, limit: keyof Usage): KeyView {
	const percent = usage?.[limit] ?? null;
	return { tone: "neutral", title: strings[limit], detail: percent === null ? strings.unknown : `${Math.round(percent)}%`, gauge: { percent } };
}

export function formatDuration(milliseconds: number): string {
	const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
	const pad = (value: number) => String(value).padStart(2, "0");
	const [hours, minutes, seconds] = [Math.floor(totalSeconds / 3600), Math.floor(totalSeconds / 60) % 60, totalSeconds % 60];
	return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

// By default the key shows the active session.
export function buildSessionView({ manager, strings }: ViewContext, content: SessionKeyContent = { session: manager.activeSession, isSelected: false }): KeyView {
	const { session, isSelected } = content;
	if (!session) {
		return { tone: "neutral", icon: "session", title: strings.session, detail: strings.noSession, isDimmed: true };
	}
	const state = manager.getState(session);
	const hasFailed = state === "idle" && session.hasFailed;
	return {
		tone: hasFailed ? "error" : toneByState[state],
		icon: "session",
		title: `${manager.getPosition(session)}/${manager.sessionCount}`,
		subtitle: hasFailed ? strings.failed : state === "disconnected" ? "" : strings[state],
		detail: getSessionName(session),
		isSelected
	};
}

export function buildNoticeView({ manager, strings, isBlinkOn }: ViewContext, settings: NoticeSettings): KeyView {
	const session = manager.sessionWithNotice;
	if (!session?.notice) {
		return { tone: "neutral", icon: "notice", title: strings.noNotices, isDimmed: true };
	}
	const isHighlighted = settings.isBlinking === false || isBlinkOn;
	const tone: Tone = session.hasFailed ? "error" : session.notice === "turnEnded" ? "idle" : "permission";
	return {
		tone: isHighlighted ? tone : "neutral",
		icon: "notice",
		title: session.hasFailed ? strings.failed : "Claude",
		detail: strings[session.notice],
		footer: getSessionName(session)
	};
}

export function buildModeView({ manager, strings }: ViewContext): KeyView {
	const session = manager.activeSession;
	if (!session) {
		return { tone: "neutral", icon: "mode", title: strings.mode, detail: strings.noSession, isDimmed: true };
	}
	const isUnguarded = session.permissionMode === "bypassPermissions" || session.permissionMode === "dontAsk";
	return {
		tone: isUnguarded ? "deny" : "processing",
		icon: "mode",
		title: getModeName(session.permissionMode) ?? strings.unknown,
		subtitle: getModelName(session.model) ?? "",
		footer: strings.mode
	};
}

export function getSessionName(session: Session): string {
	return path.basename(session.cwd) || session.sessionId.slice(0, 8);
}

// "claude-opus-5-6[1m]" -> "Opus 5.6"
export function getModelName(model: string | null): string | null {
	const match = model?.match(/claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/);
	if (!match) {
		return model;
	}
	const [, family = "", major, minor] = match;
	return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${minor ? `${major}.${minor}` : major}`;
}

function getModeName(permissionMode: string | null): string | null {
	const names: Record<string, string> = {
		default: "Manual",
		plan: "Plan",
		acceptEdits: "Accept edits",
		auto: "Auto",
		dontAsk: "Don't ask",
		bypassPermissions: "Bypass"
	};
	return permissionMode === null ? null : (names[permissionMode] ?? permissionMode);
}

const toneByState = {
	idle: "idle",
	processing: "processing",
	awaitingPermission: "permission",
	awaitingElicitation: "elicitation",
	disconnected: "neutral"
} as const;

function buildPermissionView({ manager, strings }: ViewContext, tone: Tone, icon: GlyphName, title: string, settings: PermissionKeySettings): PermissionKeyView {
	const permission = manager.displayedPermission;
	if (!permission) {
		const isTerminalOnly = manager.activeSession?.terminalPermissionTool != null;
		const detail = isTerminalOnly ? strings.answerInTerminal : strings.noPermission;
		return { view: { tone: "neutral", icon, title, detail, isDimmed: true }, requestId: null };
	}
	const { toolName, toolInput, requestId } = permission;
	const detail = settings.showsSummary === false ? "" : summarizeTool(toolName, toolInput);
	const footer = manager.pendingCount > 1 ? `1/${manager.pendingCount}` : "";
	return { view: { tone, icon, title, isCommand: true, subtitle: shortenToolName(toolName), detail, footer }, requestId };
}
