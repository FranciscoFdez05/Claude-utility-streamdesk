// Line diff based on the longest common subsequence, with a few lines of context.
export function diffLines(before: string, after: string, context = 2): string[] {
	const oldLines = splitLines(before);
	const newLines = splitLines(after);
	const lengths = Array.from({ length: oldLines.length + 1 }, () => new Uint32Array(newLines.length + 1));
	for (let i = oldLines.length - 1; i >= 0; i--) {
		for (let j = newLines.length - 1; j >= 0; j--) {
			lengths[i]![j] = oldLines[i] === newLines[j] ? lengths[i + 1]![j + 1]! + 1 : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
		}
	}

	const lines: string[] = [];
	let i = 0;
	let j = 0;
	while (i < oldLines.length || j < newLines.length) {
		if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
			lines.push(`  ${oldLines[i]}`);
			i++;
			j++;
		} else if (j < newLines.length && (i >= oldLines.length || lengths[i]![j + 1]! > lengths[i + 1]![j]!)) {
			lines.push(`+ ${newLines[j++]}`);
		} else {
			lines.push(`- ${oldLines[i++]}`);
		}
	}
	return keepContext(lines, context);
}

function splitLines(text: string): string[] {
	return text === "" ? [] : text.replace(/\r?\n$/, "").split(/\r?\n/);
}

function keepContext(lines: string[], context: number): string[] {
	const isNearChange = lines.map((_, index) =>
		lines.slice(Math.max(0, index - context), index + context + 1).some((line) => !line.startsWith("  "))
	);
	return lines.flatMap((line, index) => (isNearChange[index] ? [line] : isNearChange[index - 1] || index === 0 ? ["  ..."] : []));
}
