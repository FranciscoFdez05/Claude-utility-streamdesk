import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// VS Code opens terminals with a lowercase drive letter on Windows, which makes vitest
// load itself twice. Starting it from the real path avoids that.
const rootDir = fs.realpathSync.native(process.cwd());
const vitestPath = path.join(rootDir, "node_modules", "vitest", "vitest.mjs");
const child = execFile(process.execPath, [vitestPath, "run", ...process.argv.slice(2)], { cwd: rootDir }, (error) => {
	process.exitCode = error ? 1 : 0;
});
child.stdout.pipe(process.stdout);
child.stderr.pipe(process.stderr);
