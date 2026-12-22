import path from "node:path";

const secretName = "(?:api[-_]?key|access[-_]?key|token|secret|passw(?:or)?d|pwd|passphrase|credentials?|auth(?:orization)?|bearer|cookie|private[-_]?key)";
const mask = "***";

// Each pattern keeps the first group, if any, and hides the rest.
const secretPatterns: RegExp[] = [
	/-----BEGIN [\s\S]*/g,
	/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi,
	/(\b(?:bearer|basic)\s+)[^\s"']+/gi,
	new RegExp(`([\\w-]*${secretName}[\\w-]*["']?\\s*[=:]\\s*)(?:"[^"]*"|'[^']*'|[^\\s"'&;|]+)`, "gi"),
	new RegExp(`(--?[\\w-]*${secretName}[\\w-]*\\s+)(?:"[^"]*"|'[^']*'|[^\\s"'&;|]+)`, "gi"),
	/(\s(?:-u|--user)[\s=]+)(?:"[^"]*"|'[^']*'|\S+)/g,
	/\b(?:sk|pk|rk|ghp|gho|ghs|ghu|github_pat|glpat|xox[a-z]|npm|hf|AKIA|ASIA|AIza|eyJ)[-_A-Za-z0-9.]{8,}/g,
	// Long strings mixing letters and digits: hashes, keys and tokens without a known prefix.
	/(?<![\w/\\.-])(?=[\w+=-]*\d)(?=[\w+=-]*[A-Za-z])[\w+=-]{20,}/g
];

export function hideSecrets(text: string): string {
	return secretPatterns.reduce(
		(current, pattern) => current.replace(pattern, (...groups) => (typeof groups[1] === "string" ? groups[1] : "") + mask),
		text
	);
}

// Short description of what a tool is about to do. File contents, prompts and URL
// parameters are never included.
export function summarizeTool(toolName: string, toolInput: Record<string, unknown>): string {
	const read = (key: string) => (typeof toolInput[key] === "string" ? (toolInput[key] as string) : "");
	const command = read("command");
	if (command) {
		return hideSecrets(command.replace(/\s+/g, " ").trim());
	}
	const filePath = read("file_path") || read("notebook_path") || read("path");
	if (filePath) {
		return hideSecrets(shortenPath(filePath));
	}
	const url = read("url");
	if (url) {
		return URL.canParse(url) ? new URL(url).hostname : "";
	}
	return toolName.startsWith("mcp__") ? toolName.split("__").slice(1, 2).join("") : "";
}

export function shortenToolName(toolName: string): string {
	return toolName.startsWith("mcp__") ? (toolName.split("__").at(-1) ?? toolName) : toolName;
}

function shortenPath(filePath: string): string {
	const normalized = filePath.replaceAll("\\", "/");
	return path.posix.join(path.posix.basename(path.posix.dirname(normalized)), path.posix.basename(normalized));
}
