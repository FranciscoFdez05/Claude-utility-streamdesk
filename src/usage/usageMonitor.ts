import { EventEmitter } from "node:events";
import type { Usage, UsageReply } from "./usageReader";

export const usageIntervalMs = 2 * 60_000;
// An old percentage would be misleading, so it is dropped if it cannot be renewed.
export const maxUsageAgeMs = 10 * 60_000;

// Asks for the plan usage periodically, only while some key shows it.
export class UsageMonitor extends EventEmitter<{ changed: [] }> {
	private readonly viewers = new Set<string>();
	private timer: NodeJS.Timeout | null = null;
	private currentUsage: Usage | null = null;
	private updatedAt = 0;
	private isReading = false;
	private isDisabled = false;

	constructor(
		private readonly read: () => Promise<UsageReply>,
		private readonly onError: (message: string) => void = () => {}
	) {
		super();
	}

	get usage(): Usage | null {
		return this.currentUsage;
	}

	addViewer(id: string): void {
		this.viewers.add(id);
		if (!this.timer) {
			this.timer = setInterval(() => void this.refresh(), usageIntervalMs);
			void this.refresh();
		}
	}

	removeViewer(id: string): void {
		this.viewers.delete(id);
		if (this.viewers.size === 0 && this.timer) {
			clearInterval(this.timer);
			this.timer = null;
		}
	}

	async refresh(): Promise<void> {
		if (this.isReading || this.isDisabled) {
			return;
		}
		this.isReading = true;
		let usage: Usage | null = null;
		try {
			const reply = await this.read();
			usage = reply.usage;
			if (reply.hasUsedModel) {
				// This version sends "/usage" to the model: asking again would spend the plan.
				this.isDisabled = true;
				this.onError("This version of Claude Code cannot report the plan usage");
			}
		} catch (error) {
			this.onError(`The plan usage could not be read: ${error instanceof Error ? error.message : String(error)}`);
		} finally {
			this.isReading = false;
		}
		if (usage) {
			this.currentUsage = usage;
			this.updatedAt = Date.now();
		} else if (this.isDisabled || Date.now() - this.updatedAt >= maxUsageAgeMs) {
			this.currentUsage = null;
		}
		this.emit("changed");
	}
}
