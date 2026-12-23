import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import { createServer } from "vite";

// Draws docs/preview.png (one row, for the README header) and docs/keys.png (every key) with the same code that draws the real keys.
const server = await createServer({ configFile: false, logLevel: "error", server: { middlewareMode: true, ws: false } });
const sessions = await server.ssrLoadModule("/src/sessions/sessionManager.ts");
const { renderKeySvg } = await server.ssrLoadModule("/src/render/keyImage.ts");
const views = await server.ssrLoadModule("/src/render/keyViews.ts");
const { getStrings } = await server.ssrLoadModule("/src/render/strings.ts");

const session = { cwd: "/work/my-app", permissionMode: "default", model: "claude-opus-5-6" };
const manager = new sessions.SessionManager();
const context = { manager, strings: getStrings("es"), problem: null, isBlinkOn: true };
manager.handleEvent({ eventName: "UserPromptSubmit", sessionId: "first", ...session });
manager.requestPermission(
	{ eventName: "PermissionRequest", sessionId: "first", ...session, toolName: "Bash", toolInput: { command: "npm run build && npm test -- --watch=false" } },
	1000,
	() => {}
);
manager.handleEvent({ eventName: "Stop", sessionId: "second", cwd: "/work/docs" });

// The same keys when there is nothing to answer.
function buildQuietKeys() {
	const quiet = { ...context, manager: new sessions.SessionManager() };
	quiet.manager.handleEvent({ eventName: "UserPromptSubmit", sessionId: "quiet", ...session });
	return [
		views.buildStatusView(quiet),
		views.buildDecisionView(quiet, "approve", {}).view,
		views.buildAlwaysAllowView(quiet, {}).view,
		views.buildNoticeView(quiet, {})
	];
}

const failed = { sessionId: "failed", cwd: "/work/api" };
const buildLight = (eventName) => {
	const lightManager = new sessions.SessionManager();
	lightManager.handleEvent({ eventName, ...failed });
	return views.buildLightView({ ...context, manager: lightManager }, {});
};
manager.handleEvent({ eventName: "StopFailure", ...failed });

const buildBackground = (isRunning) => {
	let now = 0;
	const backgroundManager = new sessions.SessionManager(() => {}, () => now);
	const runningTasks = [
		{ taskId: "agent", kind: "agent", label: "Revisar los tests" },
		{ taskId: "shell", kind: "process", label: "Servidor" }
	];
	backgroundManager.handleEvent({ eventName: "Stop", sessionId: "background", ...session, runningTasks: isRunning ? runningTasks : [] });
	now = 154_000;
	return views.buildBackgroundView({ ...context, manager: backgroundManager }, {});
};

const allKeys = [
	buildLight("Stop"),
	buildLight("UserPromptSubmit"),
	buildLight("Elicitation"),
	buildLight("StopFailure"),
	views.buildStatusView(context),
	views.buildDecisionView(context, "approve", {}).view,
	views.buildDecisionView(context, "deny", {}).view,
	views.buildAlwaysAllowView(context, { isEnabled: true }).view,
	views.buildSessionView(context),
	views.buildNoticeView({ ...context, manager: { sessionWithNotice: { cwd: "/work/docs", notice: "turnEnded" } } }, {}),
	views.buildModeView(context),
	views.buildOverviewView(context),
	views.buildUsageView(context, { session: 35, week: 78 }, "session"),
	views.buildUsageView(context, { session: 35, week: 78 }, "week"),
	views.buildUsageView(context, { session: 94, week: 78 }, "session"),
	views.buildTimerView(context),
	buildBackground(true),
	buildBackground(false),
	...buildQuietKeys()
];
const headerKeys = [
	buildLight("Stop"),
	buildLight("Elicitation"),
	views.buildDecisionView(context, "approve", {}).view,
	views.buildDecisionView(context, "deny", {}).view,
	views.buildOverviewView(context),
	views.buildUsageView(context, { session: 35, week: 78 }, "session")
];
manager.releaseAllPermissions();

writeKeys("docs/preview.png", headerKeys, { columns: 6, gap: 16, background: "#0e0f13", radius: 0 });
writeKeys("docs/keys.png", allKeys, { columns: 4, gap: 20, background: "#30343f", radius: 24 });
await server.close();

function writeKeys(target, keys, { columns, gap, background, radius }) {
	const step = 144 + gap;
	const images = keys.map((view, index) => {
		const x = gap + (index % columns) * step;
		const y = gap + Math.floor(index / columns) * step;
		const clip = `<clipPath id="key${index}"><rect width="144" height="144" rx="16"/></clipPath>`;
		return `<g transform="translate(${x} ${y})">${clip}<g clip-path="url(#key${index})">${renderKeySvg(view)}</g></g>`;
	});
	const [width, height] = [gap + columns * step, gap + Math.ceil(keys.length / columns) * step];
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" rx="${radius}" fill="${background}"/>${images.join("")}</svg>`;
	fs.writeFileSync(target, new Resvg(svg, { fitTo: { mode: "width", value: width * 2 } }).render().asPng());
}
