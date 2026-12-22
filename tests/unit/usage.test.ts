import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderKeySvg } from "../../src/render/keyImage";
import { buildUsageView } from "../../src/render/keyViews";
import { getStrings } from "../../src/render/strings";
import { maxUsageAgeMs, UsageMonitor, usageIntervalMs } from "../../src/usage/usageMonitor";
import { parseUsageReply, type UsageReply } from "../../src/usage/usageReader";
import { toSnakeCase } from "../helpers";

const buildReply = (result: string, extra: object = {}) => JSON.stringify(toSnakeCase({ numTurns: 0, totalCostUsd: 0, result, ...extra }));

describe("usage reply", () => {
	it("reads both limits from the text of Claude Code 2.1.354", () => {
		const text =
			"You are currently using your subscription to power your Claude Code usage\n\n" +
			"Current session: 17% used · 1h 13m of 5h · resets Dec 22, 9:30pm (Europe/Madrid)\n" +
			"Current week (all models): 16% used · day 2 of 7 · resets Dec 28, 2pm (Europe/Madrid)\n\n  64%  Start fresh";
		expect(parseUsageReply(buildReply(text))).toEqual({ usage: { session: 17, week: 16 }, hasUsedModel: false });
	});

	it("accepts a missing limit and reports when there is none", () => {
		expect(parseUsageReply(buildReply("Current week (all models): 5% used")).usage).toEqual({ session: null, week: 5 });
		expect(parseUsageReply(buildReply("You are using an API key")).usage).toBeNull();
	});

	it("does not trust an answer written by the model", () => {
		expect(parseUsageReply(buildReply("Current session: 17% used", { numTurns: 1 }))).toEqual({ usage: null, hasUsedModel: true });
	});
});

describe("usage monitor", () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	const reply: UsageReply = { usage: { session: 17, week: 16 }, hasUsedModel: false };

	it("asks only while a key is visible", async () => {
		const read = vi.fn(async () => reply);
		const monitor = new UsageMonitor(read);
		monitor.addViewer("a");
		monitor.addViewer("b");
		await vi.advanceTimersByTimeAsync(usageIntervalMs);
		expect(read).toHaveBeenCalledTimes(2);
		monitor.removeViewer("a");
		await vi.advanceTimersByTimeAsync(usageIntervalMs);
		expect(read).toHaveBeenCalledTimes(3);
		monitor.removeViewer("b");
		await vi.advanceTimersByTimeAsync(usageIntervalMs * 5);
		expect(read).toHaveBeenCalledTimes(3);
	});

	it("keeps the last value through a failure, but not for long", async () => {
		const read = vi.fn(async () => reply);
		const monitor = new UsageMonitor(read);
		monitor.addViewer("a");
		await vi.advanceTimersByTimeAsync(0);
		read.mockRejectedValue(new Error("offline"));
		await vi.advanceTimersByTimeAsync(usageIntervalMs);
		expect(monitor.usage).toEqual(reply.usage);
		await vi.advanceTimersByTimeAsync(maxUsageAgeMs);
		expect(monitor.usage).toBeNull();
		monitor.removeViewer("a");
	});

	it("never asks again if the question reached the model", async () => {
		const read = vi.fn(async (): Promise<UsageReply> => ({ usage: null, hasUsedModel: true }));
		const monitor = new UsageMonitor(read);
		await monitor.refresh();
		await monitor.refresh();
		expect(read).toHaveBeenCalledTimes(1);
	});
});

describe("usage key", () => {
	const strings = getStrings("es");
	const draw = (session: number | null) => renderKeySvg(buildUsageView({ strings }, { session, week: null }, "session"));

	it("shows the percentage in the center and changes color near the limit", () => {
		expect(draw(17)).toContain(">17%<");
		expect(draw(17)).toContain("#2f7df6");
		expect(draw(70)).toContain("#ffd21f");
		expect(draw(90)).toContain("#e53030");
	});

	it("draws the empty, half, full and unknown rings", () => {
		expect(draw(0)).not.toContain("<path");
		expect(draw(25)).toContain("0 0 1 121.00 63.00");
		expect(draw(75)).toContain("0 1 1 23.00 63.00");
		expect(draw(100).match(/<circle/g)).toHaveLength(2);
		expect(draw(null)).toContain("Sin datos");
		expect(renderKeySvg(buildUsageView({ strings }, null, "week"))).toContain("Semana");
	});
});
