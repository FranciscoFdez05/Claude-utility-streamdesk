export type BackgroundTask = { taskId: string; kind: "agent" | "process"; label: string };

export type BackgroundFields = {
	// Everything that is still running, when Claude Code reports the whole list.
	runningTasks?: BackgroundTask[];
	launchedTask?: BackgroundTask;
	finishedTaskIds?: string[];
};

const maxTasks = 100;
const maxLabelLength = 200;
const agentTypes: ReadonlySet<unknown> = new Set(["subagent", "teammate"]);

// Reads what an event says about background work. Only ids and short descriptions leave
// this function: the prompt and the tool result are dropped, as in the rest of the event.
export function readBackgroundFields(source: Record<string, unknown>): BackgroundFields {
	const fields: BackgroundFields = {};
	if (Array.isArray(source.background_tasks)) {
		fields.runningTasks = source.background_tasks.slice(0, maxTasks).flatMap((task: unknown) => {
			if (!isRecord(task) || !isId(task.id)) {
				return [];
			}
			const kind = agentTypes.has(task.type) ? "agent" : "process";
			return [{ taskId: task.id, kind, label: pickLabel(task.description, task.agent_type, task.name, task.type) } as const];
		});
	}
	const input = isRecord(source.tool_input) ? source.tool_input : {};
	if (source.hook_event_name === "PostToolUse") {
		const result = isRecord(source.tool_response) ? source.tool_response : {};
		if (result.status === "async_launched" && isId(result.agentId)) {
			fields.launchedTask = { taskId: result.agentId, kind: "agent", label: pickLabel(input.description, input.subagent_type) };
		} else if (isId(result.backgroundTaskId)) {
			fields.launchedTask = { taskId: result.backgroundTaskId, kind: "process", label: pickLabel(input.description, source.tool_name) };
		}
		if (source.tool_name === "TaskStop" && isId(input.task_id)) {
			fields.finishedTaskIds = [input.task_id];
		}
	}
	// Claude Code announces the end of a task as if it were a message from the user.
	if (source.hook_event_name === "UserPromptSubmit" && typeof source.prompt === "string" && source.prompt.startsWith("<task-notification>")) {
		const taskId = source.prompt.match(/<task-id>([^<]{1,512})<\/task-id>/)?.[1];
		const hasFinished = /<status>(completed|failed|killed|stopped)<\/status>/.test(source.prompt);
		if (taskId && hasFinished) {
			fields.finishedTaskIds = [taskId];
		}
	}
	return fields;
}

function pickLabel(...candidates: unknown[]): string {
	const label = candidates.find((candidate): candidate is string => typeof candidate === "string" && candidate.trim() !== "");
	return (label ?? "").trim().slice(0, maxLabelLength);
}

function isId(value: unknown): value is string {
	return typeof value === "string" && value.length > 0 && value.length <= 512;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
