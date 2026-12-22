import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigStore } from "../../src/config/configStore";
import { addHooks, getSupportedEvents, inspectHooks, removeHooks, type ClaudeSettings } from "../../src/hooks/hookSettings";
import { readSettingsFile, serializeSettings, writeSettingsFile } from "../../src/hooks/settingsFile";
import { diffLines } from "../../src/hooks/textDiff";
import { testToken } from "../helpers";

const config = { port: 41837, token: testToken, permissionTimeoutSeconds: 300 };
const events = getSupportedEvents([2, 1, 354]);
const userSettings: ClaudeSettings = {
	model: "opus",
	hooks: {
		PermissionRequest: [{ matcher: "*", hooks: [{ type: "command", command: "mine.sh" }] }],
		PostToolBatch: [{ hooks: [{ type: "http", url: "http://127.0.0.1:9200/hooks/PostToolBatch" }] }]
	}
};
let directory: string;

beforeEach(() => (directory = fs.mkdtempSync(path.join(os.tmpdir(), "streamdesk-"))));
afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

describe("hook settings", () => {
	it("keeps the hooks of the user, is idempotent and can be undone", () => {
		const installed = addHooks(userSettings, config, events);
		expect(installed.hooks!.PermissionRequest![0]).toEqual(userSettings.hooks!.PermissionRequest![0]);
		expect(installed.hooks!.PermissionRequest).toHaveLength(2);
		expect(inspectHooks(installed, config)).toBe("installed");
		expect(addHooks(installed, config, events)).toEqual(installed);
		expect(removeHooks(installed)).toEqual(userSettings);
		expect(removeHooks(addHooks({}, config, events))).toEqual({});
		expect(removeHooks({ hooks: {} })).toEqual({ hooks: {} });
	});

	it("removes only its own handler from a shared group", () => {
		const installed = addHooks({}, config, ["Stop"]);
		installed.hooks!.Stop![0]!.hooks!.push({ type: "command", command: "mine.sh" });
		expect(removeHooks(installed)).toEqual({ hooks: { Stop: [{ hooks: [{ type: "command", command: "mine.sh" }] }] } });
	});

	it("detects what has to be reinstalled", () => {
		const installed = addHooks({}, config, events);
		expect(inspectHooks({}, config)).toBe("missing");
		expect(inspectHooks(installed, { ...config, port: 5000 })).toBe("outdated");
		expect(inspectHooks(installed, { ...config, token: "b".repeat(64) })).toBe("wrongToken");
		expect(addHooks(installed, { ...config, port: 5000 }, events).hooks!.Stop).toHaveLength(1);
	});

	it("never blocks when a hook fails and does not use unsupported events", () => {
		expect(JSON.stringify(addHooks({}, config, events))).not.toContain("onFailure");
		expect(events).not.toContain("SessionStart");
		expect(getSupportedEvents([2, 1, 334])).not.toContain("Interrupt");
		expect(getSupportedEvents(null)).not.toContain("Interrupt");
		expect(getSupportedEvents([2, 2, 0])).toContain("Interrupt");
	});
});

describe("settings file", () => {
	it("makes a backup and keeps the format", () => {
		const filePath = path.join(directory, "settings.json");
		const original = JSON.stringify(userSettings, null, "\t").replaceAll("\n", "\r\n");
		fs.writeFileSync(filePath, original);
		const file = readSettingsFile(filePath);
		const nextText = serializeSettings(addHooks(file.settings, config, events), file.text);
		const backupPath = writeSettingsFile(file, nextText);
		expect(fs.readFileSync(backupPath!, "utf8")).toBe(original);
		const installed = readSettingsFile(filePath);
		expect(serializeSettings(removeHooks(installed.settings), installed.text)).toBe(original);
	});

	it("creates the file when it does not exist", () => {
		const filePath = path.join(directory, "new", "settings.json");
		expect(writeSettingsFile(readSettingsFile(filePath), "{}\n")).toBeNull();
		expect(fs.readFileSync(filePath, "utf8")).toBe("{}\n");
	});

	it("refuses invalid files and files changed in the meantime", () => {
		const filePath = path.join(directory, "settings.json");
		fs.writeFileSync(filePath, "{ broken");
		expect(() => readSettingsFile(filePath)).toThrow();
		fs.writeFileSync(filePath, "{}");
		const file = readSettingsFile(filePath);
		fs.writeFileSync(filePath, '{"model":"opus"}');
		expect(() => writeSettingsFile(file, "{}")).toThrow(/changed/);
		expect(fs.readFileSync(filePath, "utf8")).toBe('{"model":"opus"}');
	});
});

describe("configuration", () => {
	it("creates one token and keeps it", () => {
		const store = new ConfigStore(directory);
		const { token } = store.load();
		expect(token).toMatch(/^[a-f0-9]{64}$/);
		expect(new ConfigStore(directory).load().token).toBe(token);
		expect(store.update({ port: 5000 })).toMatchObject({ port: 5000, token });
		expect(() => store.update({ port: 80 })).toThrow();
	});

	it("does not replace a damaged file", () => {
		const store = new ConfigStore(directory);
		fs.writeFileSync(store.configPath, "{}");
		expect(() => store.load()).toThrow(/Invalid configuration/);
	});
});

it("shows only the changed lines with their context", () => {
	expect(diffLines("a\nb\nc\nd\ne\n", "a\nb\nc\nx\ne\n", 1)).toEqual(["  ...", "  c", "- d", "+ x", "  e"]);
});
