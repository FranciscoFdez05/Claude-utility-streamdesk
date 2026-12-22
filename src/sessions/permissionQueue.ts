import { createHash, randomUUID } from "node:crypto";
import type { HookEvent } from "../server/hookSchemas";
import type { PermissionDecision } from "../server/permissionResponse";

export type PendingPermission = {
	readonly requestId: string;
	readonly sessionId: string;
	readonly agentId: string | undefined;
	readonly toolName: string;
	readonly toolInput: Record<string, unknown>;
	readonly fingerprint: string;
	readonly toolUseId: string | undefined;
};

type QueueEntry = {
	permission: PendingPermission;
	respond: (decision: PermissionDecision) => void;
	timer: NodeJS.Timeout;
};

type SeenToolUse = { toolUseId: string; sessionId: string; agentId: string | undefined; fingerprint: string };

const maxPendingPermissions = 100;
const maxSeenToolUses = 500;

// Holds the permission requests waiting for a key press, in order of arrival.
export class PermissionQueue {
	private readonly entries = new Map<string, QueueEntry>();
	private readonly seenToolUses = new Map<string, SeenToolUse>();

	get isFull(): boolean {
		return this.entries.size >= maxPendingPermissions;
	}

	// PermissionRequest has no tool use id, so it is linked to the PreToolUse that preceded it.
	noteToolUse(event: HookEvent): void {
		if (!event.toolUseId) {
			return;
		}
		this.seenToolUses.set(event.toolUseId, {
			toolUseId: event.toolUseId,
			sessionId: event.sessionId,
			agentId: event.agentId,
			fingerprint: getFingerprint(event)
		});
		if (this.seenToolUses.size > maxSeenToolUses) {
			const [oldestId] = this.seenToolUses.keys();
			this.seenToolUses.delete(oldestId!);
		}
	}

	add(
		event: HookEvent,
		timeoutMs: number,
		respond: (decision: PermissionDecision) => void,
		onExpire: (permission: PendingPermission) => void
	): PendingPermission {
		const fingerprint = getFingerprint(event);
		const permission: PendingPermission = {
			requestId: randomUUID(),
			sessionId: event.sessionId,
			agentId: event.agentId,
			toolName: event.toolName ?? "",
			toolInput: event.toolInput ?? {},
			fingerprint,
			toolUseId: this.takeToolUseId(event, fingerprint)
		};
		const timer = setTimeout(() => {
			if (this.settle(permission.requestId, { kind: "none" })) {
				onExpire(permission);
			}
		}, timeoutMs);
		this.entries.set(permission.requestId, { permission, respond, timer });
		return permission;
	}

	get(requestId: string): PendingPermission | undefined {
		return this.entries.get(requestId)?.permission;
	}

	first(sessionId?: string): PendingPermission | undefined {
		return this.list().find((permission) => sessionId === undefined || permission.sessionId === sessionId);
	}

	list(): PendingPermission[] {
		return [...this.entries.values()].map((entry) => entry.permission);
	}

	// Answers and removes a request. Returns false if it was no longer pending.
	settle(requestId: string, decision: PermissionDecision): boolean {
		const entry = this.entries.get(requestId);
		if (!entry) {
			return false;
		}
		this.entries.delete(requestId);
		clearTimeout(entry.timer);
		entry.respond(decision);
		return true;
	}

	releaseWhere(predicate: (permission: PendingPermission) => boolean): void {
		for (const permission of this.list().filter(predicate)) {
			this.settle(permission.requestId, { kind: "none" });
		}
	}

	// The tool already ran, so its request was answered somewhere else.
	releaseFinishedTool(event: HookEvent): void {
		const fingerprint = getFingerprint(event);
		const isSameAgent = (permission: PendingPermission) =>
			permission.sessionId === event.sessionId && permission.agentId === event.agentId;
		const finished = this.list().find(
			(permission) =>
				isSameAgent(permission) &&
				(permission.toolUseId ? permission.toolUseId === event.toolUseId : permission.fingerprint === fingerprint)
		);
		if (finished) {
			this.settle(finished.requestId, { kind: "none" });
		}
		if (event.toolUseId) {
			this.seenToolUses.delete(event.toolUseId);
		}
	}

	private takeToolUseId(event: HookEvent, fingerprint: string): string | undefined {
		for (const seen of this.seenToolUses.values()) {
			if (seen.sessionId === event.sessionId && seen.agentId === event.agentId && seen.fingerprint === fingerprint) {
				this.seenToolUses.delete(seen.toolUseId);
				return seen.toolUseId;
			}
		}
		return undefined;
	}
}

function getFingerprint(event: HookEvent): string {
	return createHash("sha256")
		.update(JSON.stringify([event.toolName, event.toolInput ?? {}]))
		.digest("hex");
}
