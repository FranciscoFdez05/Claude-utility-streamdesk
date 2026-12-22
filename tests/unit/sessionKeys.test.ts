import { describe, expect, it } from "vitest";
import { parseHookEvent } from "../../src/server/hookSchemas";
import { SessionKeys } from "../../src/sessions/sessionKeys";
import { SessionManager } from "../../src/sessions/sessionManager";
import { hook } from "../helpers";

function setUp(keyIds: string[], sessionIds: string[]) {
	const manager = new SessionManager();
	const keys = new SessionKeys(manager);
	const emit = (eventName: string, sessionId: string) => manager.handleEvent(parseHookEvent(hook(eventName, sessionId))!);
	keyIds.forEach((keyId, index) => keys.show(keyId, index));
	sessionIds.forEach((sessionId) => emit("Stop", sessionId));
	const shown = () => keyIds.map((keyId) => keys.getContent(keyId).session?.sessionId);
	const selected = () => keyIds.filter((keyId) => keys.getContent(keyId).isSelected);
	return { manager, keys, emit, shown, selected };
}

describe("session keys", () => {
	it("shows a different session on each key and selects the pressed one", () => {
		const { manager, keys, shown, selected } = setUp(["a", "b", "c"], ["s1", "s2"]);
		expect(shown()).toEqual(["s1", "s2", undefined]);
		expect(selected()).toEqual(["a"]);
		keys.press("b");
		expect(manager.activeSession?.sessionId).toBe("s2");
		expect(shown()).toEqual(["s1", "s2", undefined]);
		expect(selected()).toEqual(["b"]);
		keys.press("c");
		expect(selected()).toEqual(["b"]);
	});

	it("does not move the other sessions when one ends", () => {
		const { emit, shown } = setUp(["a", "b"], ["s1", "s2"]);
		expect(shown()).toEqual(["s1", "s2"]);
		emit("SessionEnd", "s1");
		expect(shown()).toEqual([undefined, "s2"]);
		emit("Stop", "s3");
		expect(shown()).toEqual(["s3", "s2"]);
	});

	it("reaches the sessions without a key by pressing the selected key again", () => {
		const { keys, shown } = setUp(["a", "b"], ["s1", "s2", "s3", "s4"]);
		keys.press("a");
		expect(shown()).toEqual(["s3", "s2"]);
		keys.press("a");
		expect(shown()).toEqual(["s4", "s2"]);
		keys.press("a");
		expect(shown()).toEqual(["s1", "s2"]);
	});

	it("goes through all the sessions with a single key", () => {
		const { keys, shown } = setUp(["a"], ["s1", "s2"]);
		keys.press("a");
		expect(shown()).toEqual(["s2"]);
		keys.press("a");
		expect(shown()).toEqual(["s1"]);
	});

	it("remembers the sessions when the page comes back", () => {
		const { keys, shown } = setUp(["a", "b"], ["s1", "s2", "s3"]);
		keys.press("a");
		expect(shown()).toEqual(["s3", "s2"]);
		["a", "b"].forEach((keyId) => keys.hide(keyId));
		["b", "a"].forEach((keyId) => keys.show(keyId, keyId === "a" ? 0 : 1));
		expect(shown()).toEqual(["s3", "s2"]);
	});
});
