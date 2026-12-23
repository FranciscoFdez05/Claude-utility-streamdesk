import { EventEmitter } from "node:events";
import type { Problem, ViewContext } from "../render/keyViews";
import type { Strings } from "../render/strings";
import type { SessionManager } from "../sessions/sessionManager";

const animationIntervalMs = 500;

// Tells the actions when to redraw. Changes in the same tick are grouped in one redraw.
export class KeyRenderer extends EventEmitter<{ render: [] }> {
	private problem: Problem | null = null;
	private isBlinkOn = true;
	private isScheduled = false;
	private animationTimer: NodeJS.Timeout | null = null;

	constructor(
		readonly manager: SessionManager,
		private readonly strings: Strings
	) {
		super();
		manager.on("changed", () => this.schedule());
	}

	get context(): ViewContext {
		const { manager, strings, problem, isBlinkOn } = this;
		return { manager, strings, problem, isBlinkOn };
	}

	setProblem(problem: Problem | null): void {
		if (this.problem !== problem) {
			this.problem = problem;
			this.schedule();
		}
	}

	schedule(): void {
		if (this.isScheduled) {
			return;
		}
		this.isScheduled = true;
		setImmediate(() => {
			this.isScheduled = false;
			this.updateAnimation();
			this.emit("render");
		});
	}

	// The timer only exists while something blinks or is being timed.
	private updateAnimation(): void {
		const { question, problem, working } = this.manager.countLights();
		const isAnimated = this.manager.sessionWithNotice !== undefined || question + problem + working > 0 || this.manager.getBackgroundTasks(true).length > 0;
		if (isAnimated && !this.animationTimer) {
			this.isBlinkOn = true;
			this.animationTimer = setInterval(() => {
				this.isBlinkOn = !this.isBlinkOn;
				this.emit("render");
			}, animationIntervalMs);
		} else if (!isAnimated && this.animationTimer) {
			clearInterval(this.animationTimer);
			this.animationTimer = null;
		}
	}
}
