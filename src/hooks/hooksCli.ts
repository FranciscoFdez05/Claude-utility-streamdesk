import { execFile } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { isDeepStrictEqual, parseArgs, promisify } from "node:util";
import { ConfigStore, getDataDir } from "../config/configStore";
import { addHooks, findBlockers, getSupportedEvents, getUserSettingsPath, parseVersion, removeHooks, supportsHttpHooks } from "./hookSettings";
import { getCliStrings } from "./cliStrings";
import { readSettingsFile, serializeSettings, writeSettingsFile } from "./settingsFile";
import { diffLines } from "./textDiff";

const strings = getCliStrings(Intl.DateTimeFormat().resolvedOptions().locale);

try {
	process.exitCode = await main();
} catch (error) {
	console.error(`${strings.failed} ${error instanceof Error ? error.message : String(error)}`);
	process.exitCode = 1;
}

async function main(): Promise<number> {
	const { positionals, values } = parseArgs({
		allowPositionals: true,
		options: { settings: { type: "string" }, "data-dir": { type: "string" }, "dry-run": { type: "boolean", default: false } }
	});
	const [command] = positionals;
	if (positionals.length !== 1 || (command !== "install" && command !== "uninstall")) {
		console.log(strings.usage);
		return 1;
	}

	const settingsPath = path.resolve(values.settings ?? getUserSettingsPath());
	const file = readSettingsFile(settingsPath);
	const next = command === "install" ? await buildInstalled(file.settings, values["data-dir"]) : removeHooks(file.settings);
	if (!next) {
		return 1;
	}
	if (isDeepStrictEqual(next, file.settings)) {
		console.log(strings.noChanges);
		return 0;
	}

	const nextText = serializeSettings(next, file.text);
	console.log(`${file.filePath}\n`);
	console.log(diffLines(file.text ?? "", nextText).map(hideTokens).join("\n"));
	for (const blocker of command === "install" ? findBlockers(next) : []) {
		console.log(`\n${strings.blockers[blocker]}`);
	}
	if (values["dry-run"]) {
		return 0;
	}
	if (!(await confirm())) {
		console.log(strings.cancelled);
		return 1;
	}
	const backupPath = writeSettingsFile(file, nextText);
	if (backupPath) {
		console.log(`${strings.backup} ${backupPath}`);
	}
	console.log(command === "install" ? strings.installed : strings.uninstalled);
	return 0;
}

async function buildInstalled(settings: Parameters<typeof addHooks>[0], dataDir = getDataDir()) {
	const version = await readClaudeVersion();
	if (version && !supportsHttpHooks(version)) {
		console.error(strings.versionTooOld);
		return null;
	}
	const eventNames = getSupportedEvents(version);
	if (!eventNames.includes("Interrupt")) {
		console.log(`${strings.withoutInterrupt}\n`);
	}
	return addHooks(settings, new ConfigStore(path.resolve(dataDir)).load(), eventNames);
}

async function readClaudeVersion(): Promise<number[] | null> {
	try {
		const { stdout } = await promisify(execFile)("claude", ["--version"], { timeout: 10_000, windowsHide: true });
		return parseVersion(stdout);
	} catch {
		return null;
	}
}

async function confirm(): Promise<boolean> {
	if (!process.stdin.isTTY) {
		console.log(`\n${strings.needsTerminal}`);
		return false;
	}
	const terminal = createInterface({ input: process.stdin, output: process.stdout });
	const answer = await terminal.question(`\n${strings.question} `);
	terminal.close();
	return /^(s|si|sí|y|yes)$/i.test(answer.trim());
}

function hideTokens(line: string): string {
	return line.replace(/[a-f0-9]{64}/g, (token) => `${token.slice(0, 4)}...`);
}
