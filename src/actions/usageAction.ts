import type { WillAppearEvent, WillDisappearEvent } from "@elgato/streamdeck";
import type { KeyView } from "../render/keyImage";
import { buildUsageView } from "../render/keyViews";
import type { UsageMonitor } from "../usage/usageMonitor";
import type { Usage } from "../usage/usageReader";
import type { KeyRenderer } from "./keyRenderer";
import { pluginId, ViewAction, type ActionSettings } from "./viewAction";

abstract class UsageAction extends ViewAction {
	protected abstract readonly limit: keyof Usage;

	constructor(
		renderer: KeyRenderer,
		private readonly monitor: UsageMonitor
	) {
		super(renderer);
	}

	protected override buildView(): KeyView {
		return buildUsageView(this.renderer.context, this.monitor.usage, this.limit);
	}

	// The usage does not come from the hooks, so it is valid even if they fail.
	protected override buildProblemView(): KeyView | null {
		return null;
	}

	override onWillAppear(event: WillAppearEvent<ActionSettings>): void {
		super.onWillAppear(event);
		this.monitor.addViewer(event.action.id);
	}

	override onWillDisappear(event: WillDisappearEvent<ActionSettings>): void {
		super.onWillDisappear(event);
		this.monitor.removeViewer(event.action.id);
	}

	override onKeyDown(): void {
		void this.monitor.refresh();
	}
}

export class SessionUsageAction extends UsageAction {
	override readonly manifestId = `${pluginId}.usage-session`;
	protected override readonly limit = "session";
}

export class WeekUsageAction extends UsageAction {
	override readonly manifestId = `${pluginId}.usage-week`;
	protected override readonly limit = "week";
}
