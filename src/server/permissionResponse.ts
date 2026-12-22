export type PermissionDecision =
	| { kind: "allow" }
	| { kind: "deny" }
	| { kind: "denyAndInterrupt" }
	| { kind: "allowForSession"; rule: PermissionRule }
	| { kind: "none" };

export type PermissionRule = { toolName: string; ruleContent?: string };

const denyMessage = "Denied by the user from Stream Deck";

// "none" produces an empty body: Claude Code then keeps its normal permission flow.
export function buildResponseBody(decision: PermissionDecision): string {
	switch (decision.kind) {
		case "none":
			return "";
		case "allow":
			return wrap({ behavior: "allow" });
		case "deny":
			return wrap({ behavior: "deny", message: denyMessage });
		case "denyAndInterrupt":
			return wrap({ behavior: "deny", message: denyMessage, interrupt: true });
		case "allowForSession":
			return wrap({
				behavior: "allow",
				updatedPermissions: [{ type: "addRules", rules: [decision.rule], behavior: "allow", destination: "session" }]
			});
	}
}

function wrap(decision: object): string {
	return JSON.stringify({ hookSpecificOutput: { hookEventName: "PermissionRequest", decision } });
}
