import streamDeck, { SingletonAction, type Action, type DidReceiveSettingsEvent, type WillAppearEvent, type WillDisappearEvent } from "@elgato/streamdeck";
import { renderKeySvg, toDataUrl, type KeyView } from "../render/keyImage";
import { buildProblemView } from "../render/keyViews";
import type { KeyRenderer } from "./keyRenderer";

export const pluginId = "com.franciscofdez05.claudecode-utility-streamdesk";

type VisibleAction<Settings extends ActionSettings> = { action: Action<Settings>; settings: Settings; lastImage: string };

export type ActionSettings = { [key: string]: boolean };

// Base of every action: draws a view on each visible key and redraws only what changed.
export abstract class ViewAction<Settings extends ActionSettings = ActionSettings> extends SingletonAction<Settings> {
	private readonly visibleActions = new Map<string, VisibleAction<Settings>>();

	constructor(protected readonly renderer: KeyRenderer) {
		super();
		renderer.on("render", () => {
			for (const visibleAction of this.visibleActions.values()) {
				this.draw(visibleAction);
			}
		});
	}

	protected abstract buildView(actionId: string, settings: Settings): KeyView;

	// What the key shows when the plugin itself has a problem.
	protected buildProblemView(): KeyView | null {
		return buildProblemView(this.renderer.context);
	}

	// Called when a key stops showing the view of the action, or disappears.
	protected onViewHidden(_actionId: string): void {}

	override onWillAppear(event: WillAppearEvent<Settings>): void {
		const visibleAction = { action: event.action, settings: event.payload.settings, lastImage: "" };
		this.visibleActions.set(event.action.id, visibleAction);
		this.draw(visibleAction);
	}

	override onWillDisappear(event: WillDisappearEvent<Settings>): void {
		this.visibleActions.delete(event.action.id);
		this.onViewHidden(event.action.id);
	}

	override onDidReceiveSettings(event: DidReceiveSettingsEvent<Settings>): void {
		const visibleAction = this.visibleActions.get(event.action.id);
		if (visibleAction) {
			visibleAction.settings = event.payload.settings;
			this.draw(visibleAction);
		}
	}

	protected drawDial(_action: Action<Settings>, _view: KeyView): Promise<void> | void {}

	private draw(visibleAction: VisibleAction<Settings>): void {
		const { action, settings } = visibleAction;
		const problemView = this.buildProblemView();
		if (problemView) {
			this.onViewHidden(action.id);
		}
		const view = problemView ?? this.buildView(action.id, settings);
		const image = toDataUrl(renderKeySvg(view));
		if (image === visibleAction.lastImage) {
			return;
		}
		visibleAction.lastImage = image;
		const update = action.isKey() ? action.setImage(image) : this.drawDial(action, view);
		Promise.resolve(update).catch((error) => streamDeck.logger.error("Could not update a key", error));
	}
}
