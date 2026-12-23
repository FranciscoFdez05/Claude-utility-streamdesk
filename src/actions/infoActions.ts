import type { Action, DialDownEvent, DialRotateEvent, KeyDownEvent, WillAppearEvent, WillDisappearEvent } from "@elgato/streamdeck";
import type { KeyView } from "../render/keyImage";
import { buildBackgroundView, buildLightView, buildModeView, buildNoticeView, buildOverviewView, buildSessionView, buildStatusView, buildTimerView } from "../render/keyViews";
import { SessionKeys } from "../sessions/sessionKeys";
import { pluginId, ViewAction, type ActionSettings } from "./viewAction";

export class StatusAction extends ViewAction {
	override readonly manifestId = `${pluginId}.status`;

	protected override buildView(): KeyView {
		return buildStatusView(this.renderer.context);
	}
}

export class LightAction extends ViewAction {
	override readonly manifestId = `${pluginId}.light`;

	protected override buildView(_actionId: string, settings: ActionSettings): KeyView {
		return buildLightView(this.renderer.context, settings);
	}

	// The light has its own way of showing problems: it turns red.
	protected override buildProblemView(): KeyView | null {
		return null;
	}

	override onKeyDown(): void {
		this.renderer.manager.focusMostUrgent();
	}
}

export class OverviewAction extends ViewAction {
	override readonly manifestId = `${pluginId}.overview`;

	protected override buildView(): KeyView {
		return buildOverviewView(this.renderer.context);
	}

	override onKeyDown(): void {
		this.renderer.manager.focusMostUrgent();
	}
}

export class BackgroundAction extends ViewAction {
	override readonly manifestId = `${pluginId}.background`;
	// Presses of each key, which decide the task that it shows.
	private readonly positions = new Map<string, number>();

	protected override buildView(actionId: string, settings: ActionSettings): KeyView {
		return buildBackgroundView(this.renderer.context, settings, this.positions.get(actionId));
	}

	override onKeyDown(event: KeyDownEvent<ActionSettings>): void {
		this.positions.set(event.action.id, (this.positions.get(event.action.id) ?? 0) + 1);
		this.renderer.schedule();
	}

	override onWillDisappear(event: WillDisappearEvent<ActionSettings>): void {
		this.positions.delete(event.action.id);
		super.onWillDisappear(event);
	}
}

export class TimerAction extends ViewAction {
	override readonly manifestId = `${pluginId}.timer`;

	protected override buildView(): KeyView {
		return buildTimerView(this.renderer.context);
	}
}

export class ModeAction extends ViewAction {
	override readonly manifestId = `${pluginId}.mode`;

	protected override buildView(): KeyView {
		return buildModeView(this.renderer.context);
	}
}

export class NoticeAction extends ViewAction {
	override readonly manifestId = `${pluginId}.notice`;

	protected override buildView(_actionId: string, settings: ActionSettings): KeyView {
		return buildNoticeView(this.renderer.context, settings);
	}

	override onKeyDown(): void {
		this.renderer.manager.acknowledgeNotice();
	}
}

export class SessionAction extends ViewAction {
	override readonly manifestId = `${pluginId}.session`;
	private readonly sessionKeys = new SessionKeys(this.renderer.manager);

	protected override buildView(actionId: string): KeyView {
		return buildSessionView(this.renderer.context, this.sessionKeys.getContent(actionId));
	}

	// Dials and multi-actions have no session of their own: they move the active one.
	override onWillAppear(event: WillAppearEvent<ActionSettings>): void {
		const { payload } = event;
		if (payload.controller === "Keypad" && !payload.isInMultiAction) {
			this.sessionKeys.show(event.action.id, payload.coordinates.row * 100 + payload.coordinates.column);
		}
		super.onWillAppear(event);
		this.renderer.schedule();
	}

	override onWillDisappear(event: WillDisappearEvent<ActionSettings>): void {
		this.sessionKeys.hide(event.action.id);
		super.onWillDisappear(event);
		this.renderer.schedule();
	}

	protected override async drawDial(action: Action<ActionSettings>, view: KeyView): Promise<void> {
		if (action.isDial()) {
			await action.setFeedback({ title: view.detail ?? "", value: view.tone === "neutral" ? "" : view.title });
		}
	}

	override onKeyDown(event: KeyDownEvent<ActionSettings>): void {
		this.sessionKeys.press(event.action.id);
	}

	override onDialRotate(event: DialRotateEvent<ActionSettings>): void {
		this.renderer.manager.cycleSession(Math.sign(event.payload.ticks));
	}

	override onDialDown(_event: DialDownEvent<ActionSettings>): void {
		this.renderer.manager.cycleSession(1);
	}
}
