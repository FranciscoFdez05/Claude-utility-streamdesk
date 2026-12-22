import type { PermissionRule } from "../server/permissionResponse";

const shellTools = new Set(["Bash", "PowerShell"]);
const interactiveTools = new Set(["AskUserQuestion", "ExitPlanMode"]);

// Claude Code ignores a plain "allow" for these tools: they need the user's answer.
export function isInteractiveTool(toolName: string): boolean {
	return interactiveTools.has(toolName);
}

// Rule for "always allow". In a shell only the exact command is allowed; a command with
// an asterisk is refused because Claude Code would read it as a wildcard.
export function buildSessionRule(toolName: string, toolInput: Record<string, unknown>): PermissionRule | null {
	if (!shellTools.has(toolName)) {
		return { toolName };
	}
	const command = toolInput.command;
	if (typeof command !== "string" || command.trim() === "" || command.includes("*")) {
		return null;
	}
	return { toolName, ruleContent: command };
}
