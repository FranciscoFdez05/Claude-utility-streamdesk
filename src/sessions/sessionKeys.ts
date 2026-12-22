import type { SessionManager } from "./sessionManager";
import type { Session } from "./sessionState";

// A key without a session is waiting for a new one. Only one of several keys is selected.
export type SessionKeyContent = { session: Session | undefined; isSelected: boolean };

type SessionKey = { order: number; isVisible: boolean; sessionId: string | null };

// Gives each session key a session of its own. A key keeps its session until it ends, so
// that sessions never move from one key to another. A single key follows the active one.
export class SessionKeys {
	private readonly keys = new Map<string, SessionKey>();

	constructor(private readonly manager: SessionManager) {}

	show(keyId: string, order: number): void {
		this.keys.set(keyId, { order, isVisible: true, sessionId: this.keys.get(keyId)?.sessionId ?? null });
	}

	// The session is remembered, for when the user comes back to the page of the key.
	hide(keyId: string): void {
		const key = this.keys.get(keyId);
		if (key) {
			key.isVisible = false;
		}
	}

	getContent(keyId: string): SessionKeyContent {
		const { activeSession } = this.manager;
		const key = this.keys.get(keyId);
		if (!key?.isVisible || this.visibleKeys.length < 2) {
			return { session: activeSession, isSelected: false };
		}
		this.assign();
		const session = key.sessionId === null ? undefined : this.manager.getSession(key.sessionId);
		return { session, isSelected: session !== undefined && session === activeSession };
	}

	// Selects the session of the key. If it was already selected, the key moves on to the
	// next session that no other key shows.
	press(keyId: string): void {
		const key = this.keys.get(keyId);
		if (!key?.isVisible || this.visibleKeys.length < 2) {
			this.manager.cycleSession(1);
			return;
		}
		this.assign();
		if (key.sessionId !== null && key.sessionId === this.manager.activeSession?.sessionId) {
			const sessionIds = this.manager.sessionIds;
			const position = sessionIds.indexOf(key.sessionId);
			const shown = this.shownSessionIds;
			key.sessionId = [...sessionIds.slice(position + 1), ...sessionIds.slice(0, position)].find((id) => !shown.has(id)) ?? key.sessionId;
		}
		if (key.sessionId !== null) {
			this.manager.selectSession(key.sessionId);
		}
	}

	private get visibleKeys(): SessionKey[] {
		return [...this.keys.values()].filter((key) => key.isVisible).sort((a, b) => a.order - b.order);
	}

	private get shownSessionIds(): Set<string | null> {
		return new Set(this.visibleKeys.map((key) => key.sessionId));
	}

	// Drops the sessions that ended or that another key shows, and fills the free keys in order.
	private assign(): void {
		const keys = this.visibleKeys;
		const taken = new Set<string>();
		for (const key of keys) {
			if (key.sessionId !== null && (taken.has(key.sessionId) || !this.manager.getSession(key.sessionId))) {
				key.sessionId = null;
			}
			if (key.sessionId !== null) {
				taken.add(key.sessionId);
			}
		}
		const free = this.manager.sessionIds.filter((sessionId) => !taken.has(sessionId));
		for (const key of keys) {
			key.sessionId ??= free.shift() ?? null;
		}
	}
}
