import { describe, expect, it } from "vitest";
import { minVisibleMs, PressGuard } from "../../src/actions/pressGuard";
import { renderKeySvg, wrapText } from "../../src/render/keyImage";
import { formatDuration, getModelName } from "../../src/render/keyViews";
import { hideSecrets, summarizeTool } from "../../src/render/summary";
import { toSnakeCase } from "../helpers";

describe("secrets", () => {
	it.each([
		["API_KEY=abc123 npm start", "abc123"],
		["export GITHUB_TOKEN='abc def'", "abc def"],
		["curl -H 'Authorization: Bearer abc.def'", "abc.def"],
		["curl -u user:pass1 https://x.test", "pass1"],
		["git clone https://user:pass1@x.test/r.git", "pass1"],
		["mysql --password hunter2", "hunter2"],
		["login --token=hunter2", "hunter2"],
		["echo ghp_abcdefghij1234567890", "abcdefghij"],
		["aws AKIAIOSFODNN7EXAMPLE", "IOSFODNN7"],
		["echo 4f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c", "4f9a8b7c"]
	])("hides the secret in %s", (command, secret) => {
		expect(hideSecrets(command)).not.toContain(secret);
	});

	it("leaves ordinary commands readable", () => {
		for (const command of ["npm run test -- --watch", "git commit -m 'fix bug 42'", "rm -rf node_modules/some-package/dist2"]) {
			expect(hideSecrets(command)).toBe(command);
		}
	});

	it("never includes file contents or URL parameters", () => {
		expect(summarizeTool("Write", toSnakeCase({ filePath: "C:\\work\\src\\app.ts", content: "private" }))).toBe("src/app.ts");
		expect(summarizeTool("WebFetch", { url: "https://x.test/a?key=private", prompt: "private" })).toBe("x.test");
		expect(summarizeTool("Agent", { prompt: "private" })).toBe("");
		expect(summarizeTool("mcp__github__get_issue", { body: "private" })).toBe("github");
	});
});

describe("key image", () => {
	it("reports how much of the command is hidden", () => {
		const { lines, hiddenLength } = wrapText(`echo ok && ${"x".repeat(100)}`, 2);
		expect(lines).toHaveLength(2);
		expect(hiddenLength).toBeGreaterThan(80);
		expect(renderKeySvg({ tone: "approve", title: "A", detail: "y".repeat(100) })).toContain("+58");
	});

	it("cuts a description with an ellipsis and keeps the footer", () => {
		const svg = renderKeySvg({ tone: "processing", title: "A", detail: "word ".repeat(20), isExcerpt: true, footer: "my-app" });
		expect(svg).toContain("…");
		expect(svg).toContain("my-app");
	});

	it("escapes markup and removes characters that could disguise a command", () => {
		const svg = renderKeySvg({ tone: "approve", title: "<b>&", detail: "a\u202Eb\u0007" });
		expect(svg).toContain("&lt;b&gt;&amp;");
		expect(svg).not.toContain("\u202E");
		expect(svg).not.toContain("\u0007");
	});

	it("shrinks a title that does not fit", () => {
		const getTitleSize = (title: string) => Number(renderKeySvg({ tone: "idle", title }).match(/font-size="([\d.]+)"/)?.[1]);
		expect(getTitleSize("Modo")).toBe(24);
		expect(getTitleSize("Un título demasiado largo")).toBeLessThan(16);
	});

	it("shortens model names", () => {
		expect(getModelName("claude-opus-5-6[1m]")).toBe("Opus 5.6");
		expect(getModelName("claude-sonnet-5")).toBe("Sonnet 5");
		expect(getModelName("claude-haiku-4-5-20251001")).toBe("Haiku 4.5");
		expect(getModelName("custom")).toBe("custom");
	});
});

it("formats durations", () => {
	expect([0, 65_000, 3_725_000].map(formatDuration)).toEqual(["0:00", "1:05", "1:02:05"]);
});

describe("press guard", () => {
	it("ignores a press when the request has just changed", () => {
		let now = 0;
		const guard = new PressGuard(() => now);
		guard.show("key", "first");
		now += minVisibleMs;
		guard.show("key", "first");
		expect(guard.press("key")).toBe("first");
		guard.show("key", "second");
		now += minVisibleMs - 1;
		expect(guard.press("key")).toBeNull();
		now += 1;
		expect(guard.press("key")).toBe("second");
		guard.show("key", null);
		expect(guard.press("key")).toBeNull();
	});
});
