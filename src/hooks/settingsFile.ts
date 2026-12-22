import fs from "node:fs";
import path from "node:path";
import type { ClaudeSettings } from "./hookSettings";

export type SettingsFile = {
	// Real location, so that a symbolic link (dotfiles) is kept as a link.
	filePath: string;
	text: string | null;
	settings: ClaudeSettings;
};

export function readSettingsFile(settingsPath: string): SettingsFile {
	if (!fs.existsSync(settingsPath)) {
		return { filePath: settingsPath, text: null, settings: {} };
	}
	const filePath = fs.realpathSync(settingsPath);
	const text = fs.readFileSync(filePath, "utf8");
	const content = text.replace(/^\uFEFF/, "");
	const settings: unknown = content.trim() === "" ? {} : JSON.parse(content);
	if (typeof settings !== "object" || settings === null || Array.isArray(settings)) {
		throw new SyntaxError("The settings file is not a JSON object");
	}
	return { filePath, text, settings: settings as ClaudeSettings };
}

// Keeps the indentation, line endings and final newline of the original file.
export function serializeSettings(settings: ClaudeSettings, originalText: string | null): string {
	const indent = originalText?.match(/\n([ \t]+)"/)?.[1] ?? "  ";
	const hasFinalNewline = originalText === null || /\n\s*$/.test(originalText);
	const text = JSON.stringify(settings, null, indent) + (hasFinalNewline ? "\n" : "");
	return originalText?.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text;
}

// Returns the path of the backup, or null if there was no previous file.
export function writeSettingsFile(file: SettingsFile, nextText: string, now = new Date()): string | null {
	const currentText = fs.existsSync(file.filePath) ? fs.readFileSync(file.filePath, "utf8") : null;
	if (currentText !== file.text) {
		throw new Error("The settings file changed while waiting for confirmation");
	}
	fs.mkdirSync(path.dirname(file.filePath), { recursive: true });

	let backupPath: string | null = null;
	let mode = 0o600;
	if (file.text !== null) {
		mode = fs.statSync(file.filePath).mode & 0o777;
		backupPath = `${file.filePath}.backup-${now.toISOString().replace(/[:.]/g, "-")}`;
		fs.copyFileSync(file.filePath, backupPath, fs.constants.COPYFILE_EXCL);
	}
	const temporaryPath = `${file.filePath}.${process.pid}.tmp`;
	fs.writeFileSync(temporaryPath, nextText, { mode });
	fs.renameSync(temporaryPath, file.filePath);
	return backupPath;
}
