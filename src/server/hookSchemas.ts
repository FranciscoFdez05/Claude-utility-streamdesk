import { z } from "zod";
import { readBackgroundFields, type BackgroundFields } from "./backgroundFields";

export const hookEventNames = [
	"UserPromptSubmit",
	"PreToolUse",
	"PermissionRequest",
	"PostToolUse",
	"PostToolUseFailure",
	"Notification",
	"Stop",
	"StopFailure",
	"SubagentStop",
	"Interrupt",
	"Elicitation",
	"ElicitationResult",
	"SessionEnd"
] as const;

export type HookEventName = (typeof hookEventNames)[number];

const toolEventNames: ReadonlySet<string> = new Set(["PreToolUse", "PermissionRequest", "PostToolUse", "PostToolUseFailure"]);

// Field of the plugin -> field sent by Claude Code. Anything not listed here (prompt,
// transcript, answers, tool results) is dropped as soon as the body is parsed.
const fieldMap = {
	eventName: "hook_event_name",
	sessionId: "session_id",
	cwd: "cwd",
	permissionMode: "permission_mode",
	model: "model",
	agentId: "agent_id",
	toolName: "tool_name",
	toolInput: "tool_input",
	toolUseId: "tool_use_id",
	notificationType: "notification_type"
} as const;

const shortText = z.string().min(1).max(512);

const hookEventSchema = z
	.object({
		eventName: z.enum(hookEventNames),
		sessionId: shortText,
		cwd: z.string().max(4096).optional(),
		permissionMode: shortText.optional(),
		model: shortText.optional(),
		agentId: shortText.optional(),
		toolName: shortText.optional(),
		toolInput: z.record(z.string(), z.unknown()).optional(),
		toolUseId: shortText.optional(),
		notificationType: shortText.optional()
	})
	.refine((event) => !toolEventNames.has(event.eventName) || event.toolName !== undefined, "toolName is required");

export type HookEvent = z.infer<typeof hookEventSchema> & BackgroundFields;

export function parseHookEvent(body: unknown): HookEvent | null {
	if (typeof body !== "object" || body === null || Array.isArray(body)) {
		return null;
	}
	const source = body as Record<string, unknown>;
	const mapped = Object.fromEntries(Object.entries(fieldMap).map(([target, origin]) => [target, source[origin] ?? undefined]));
	const result = hookEventSchema.safeParse(mapped);
	return result.success ? { ...result.data, ...readBackgroundFields(source) } : null;
}
