import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

// Percentage used of each plan limit, or null if Claude Code does not report it.
export type Usage = { session: number | null; week: number | null };

export type UsageReply = { usage: Usage | null; hasUsedModel: boolean };

// "/usage" is answered by Claude Code itself, without a model turn. Safe mode leaves out hooks
// and MCP servers, so asking does not create a session in this plugin.
const usageArgs = ["-p", "/usage", "--output-format", "json", "--no-session-persistence", "--safe-mode"];
const timeoutMs = 30_000;

export async function readUsage(workingDir: string): Promise<UsageReply> {
	for (const [file, args] of getCommands()) {
		try {
			const running = promisify(execFile)(file, args, { cwd: workingDir, timeout: timeoutMs, windowsHide: true });
			running.child.stdin?.end();
			return parseUsageReply((await running).stdout);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
				throw error;
			}
		}
	}
	throw new Error("Claude Code was not found");
}

export function parseUsageReply(output: string): UsageReply {
	const reply = JSON.parse(output) as Record<string, unknown>;
	if (Number(reply["num_turns"] ?? 0) > 0 || Number(reply["total_cost_usd"] ?? 0) > 0) {
		return { usage: null, hasUsedModel: true };
	}
	const text = typeof reply.result === "string" ? reply.result : "";
	const usage = { session: findPercent(text, "Current session"), week: findPercent(text, "Current week (all models)") };
	return { usage: usage.session === null && usage.week === null ? null : usage, hasUsedModel: false };
}

function findPercent(text: string, label: string): number | null {
	const line = text.split("\n").find((candidate) => candidate.trim().startsWith(`${label}:`));
	const match = line?.match(/(\d+(?:\.\d+)?)% used/);
	return match ? Number(match[1]) : null;
}

// The Stream Deck program may not have the folder of the native installer in its PATH. On
// Windows, npm installs a .cmd file, which only runs through cmd.exe.
function getCommands(): [string, string[]][] {
	const isWindows = process.platform === "win32";
	return [
		["claude", usageArgs],
		[path.join(os.homedir(), ".local", "bin", isWindows ? "claude.exe" : "claude"), usageArgs],
		...(isWindows ? [["cmd.exe", ["/d", "/c", "claude", ...usageArgs]] as [string, string[]]] : [])
	];
}
