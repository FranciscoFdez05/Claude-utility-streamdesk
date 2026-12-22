import fs from "node:fs";
import path from "node:path";

export type AuditDecision = "allow" | "deny" | "denyAndInterrupt" | "allowForSession";

export type AuditEntry = {
	requestId: string;
	sessionId: string;
	toolName: string;
	decision: AuditDecision;
};

const maxLogBytes = 1024 * 1024;

// Records every decision taken from a key. It never stores the command or the tool input.
export class AuditLog {
	readonly logPath: string;

	constructor(private readonly dataDir: string) {
		this.logPath = path.join(dataDir, "audit.log");
	}

	record(entry: AuditEntry): void {
		const { requestId, sessionId, toolName, decision } = entry;
		fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
		this.rotate();
		const line = JSON.stringify({ time: new Date().toISOString(), requestId, sessionId, toolName, decision });
		fs.appendFileSync(this.logPath, `${line}\n`, { mode: 0o600 });
	}

	private rotate(): void {
		const size = fs.statSync(this.logPath, { throwIfNoEntry: false })?.size ?? 0;
		if (size > maxLogBytes) {
			fs.renameSync(this.logPath, `${this.logPath}.1`);
		}
	}
}
