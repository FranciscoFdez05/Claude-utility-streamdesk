export const minVisibleMs = 500;

// Remembers which request each key shows, and since when, so that a press meant for the
// previous request is never applied to the one that has just replaced it.
export class PressGuard {
	private readonly shownRequests = new Map<string, { requestId: string; shownAt: number }>();

	constructor(private readonly getNow: () => number = () => performance.now()) {}

	show(actionId: string, requestId: string | null): void {
		if (requestId === null) {
			this.shownRequests.delete(actionId);
		} else if (this.shownRequests.get(actionId)?.requestId !== requestId) {
			this.shownRequests.set(actionId, { requestId, shownAt: this.getNow() });
		}
	}

	press(actionId: string): string | null {
		const shown = this.shownRequests.get(actionId);
		return shown && this.getNow() - shown.shownAt >= minVisibleMs ? shown.requestId : null;
	}
}
