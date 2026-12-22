import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

export const tokenHeader = "X-Claude-Utility-Token";

export type AuthResult = "ok" | "forbiddenOrigin" | "invalidToken";

export function checkRequest(headers: IncomingHttpHeaders, port: number, token: string): AuthResult {
	// Claude Code never sends Origin; a browser does. Checking Host stops DNS rebinding.
	if (headers.origin !== undefined || headers.host !== `127.0.0.1:${port}`) {
		return "forbiddenOrigin";
	}
	const received = headers[tokenHeader.toLowerCase()];
	return typeof received === "string" && isSameToken(received, token) ? "ok" : "invalidToken";
}

// Hashing first gives both sides the same length, as timingSafeEqual requires.
function isSameToken(received: string, expected: string): boolean {
	const digest = (value: string) => createHash("sha256").update(value).digest();
	return timingSafeEqual(digest(received), digest(expected));
}
