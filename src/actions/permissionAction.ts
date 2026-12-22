import type { KeyDownEvent } from "@elgato/streamdeck";
import type { AuditDecision } from "../config/auditLog";
import type { KeyView } from "../render/keyImage";
import { buildAlwaysAllowView, buildDecisionView, type PermissionKeyView } from "../render/keyViews";
import { PressGuard } from "./pressGuard";
import { pluginId, ViewAction, type ActionSettings } from "./viewAction";

// A key answers only the request drawn on it, and only after it has been visible long
// enough to be read.
abstract class PermissionAction extends ViewAction {
	private readonly pressGuard = new PressGuard();

	protected abstract getDecision(settings: ActionSettings): AuditDecision;
	protected abstract buildPermissionView(settings: ActionSettings): PermissionKeyView;

	protected override buildView(actionId: string, settings: ActionSettings): KeyView {
		const { view, requestId } = this.buildPermissionView(settings);
		this.pressGuard.show(actionId, requestId);
		return view;
	}

	protected override onViewHidden(actionId: string): void {
		this.pressGuard.show(actionId, null);
	}

	override async onKeyDown(event: KeyDownEvent<ActionSettings>): Promise<void> {
		const requestId = this.pressGuard.press(event.action.id);
		if (!requestId || !this.renderer.manager.decide(requestId, this.getDecision(event.payload.settings))) {
			await event.action.showAlert();
		}
	}
}

export class ApproveAction extends PermissionAction {
	override readonly manifestId = `${pluginId}.approve`;

	protected override getDecision(): AuditDecision {
		return "allow";
	}

	protected override buildPermissionView(settings: ActionSettings): PermissionKeyView {
		return buildDecisionView(this.renderer.context, "approve", settings);
	}
}

export class DenyAction extends PermissionAction {
	override readonly manifestId = `${pluginId}.deny`;

	protected override getDecision(settings: ActionSettings): AuditDecision {
		return settings.isInterrupting === true ? "denyAndInterrupt" : "deny";
	}

	protected override buildPermissionView(settings: ActionSettings): PermissionKeyView {
		return buildDecisionView(this.renderer.context, "deny", settings);
	}
}

export class AlwaysAllowAction extends PermissionAction {
	override readonly manifestId = `${pluginId}.always-allow`;

	protected override getDecision(): AuditDecision {
		return "allowForSession";
	}

	protected override buildPermissionView(settings: ActionSettings): PermissionKeyView {
		return buildAlwaysAllowView(this.renderer.context, settings);
	}
}
