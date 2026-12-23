import { drawGlyph, type GlyphName } from "./glyphs";

export const tones = {
	neutral: "#3a3f4b",
	idle: "#2f7d4f",
	processing: "#2563b8",
	permission: "#c98a12",
	elicitation: "#c98a12",
	approve: "#1f9d55",
	deny: "#c93a3a",
	error: "#8f2424"
} as const;

// Bright colors of the status light.
const lightColors = {
	finished: { fill: "#22b14c", ink: "#ffffff" },
	working: { fill: "#2f7df6", ink: "#ffffff" },
	question: { fill: "#ffd21f", ink: "#1b1b1b" },
	problem: { fill: "#e53030", ink: "#ffffff" },
	off: { fill: "#3a3f4b", ink: "#c5cad6" }
} as const;

export type LightColor = keyof typeof lightColors;

export type Tone = keyof typeof tones;

export type KeyView = {
	tone: Tone;
	title: string;
	icon?: GlyphName;
	// Puts the title in a colored bar and leaves the rest of the key for the command.
	isCommand?: boolean;
	subtitle?: string;
	// Free text, split into as many lines as fit.
	detail?: string;
	// The detail is a description, not a command: it is cut to two lines, without counting the rest.
	isExcerpt?: boolean;
	footer?: string;
	isDimmed?: boolean;
	// Frames the key: it is the selected one among several alike.
	isSelected?: boolean;
	// Fills the whole key with a color, as a light. "isLit" is false in the dark half of a blink.
	light?: { color: LightColor; isLit: boolean; hasText: boolean };
	// Number of sessions of each color, drawn as four colored tiles.
	counts?: Record<Exclude<LightColor, "off">, number>;
	// Ring filled up to a percentage, with the detail in its center. Without a percentage it is empty.
	gauge?: { percent: number | null };
};

const lightIcons: Record<LightColor, GlyphName> = {
	finished: "approve",
	working: "working",
	question: "question",
	problem: "problem",
	off: "none"
};

const background = "#14161c";
const lineLength = 14;
const maxDetailLines = 3;
const maxTextWidth = 128;

export function renderKeySvg(view: KeyView): string {
	if (view.light) {
		return renderLight(view, view.light);
	}
	if (view.counts) {
		return renderCounts(view, view.counts);
	}
	if (view.gauge) {
		return renderGauge(view, view.gauge);
	}
	return view.isCommand ? renderCommand(view) : renderInfo(view);
}

// Icon above, then the texts. The icon takes the space that the texts leave free.
function renderInfo(view: KeyView): string {
	const { lines, footer, hasHiddenText } = layOutDetail(view, maxDetailLines);
	const colors = view.isDimmed
		? { title: "#a3aaba", detail: "#858c9d", footer: "#858c9d" }
		: { title: "#ffffff", detail: "#e6e8ee", footer: "#b9bfcc" };
	const rows = [
		{ value: view.title, height: 28, size: 24, weight: 700, color: colors.title },
		...(view.subtitle ? [{ value: clip(view.subtitle, 16), height: 23, size: 19, weight: 700, color: colors.detail }] : []),
		...lines.map((value) => ({ value, height: 20, size: 17, weight: 400, color: colors.detail }))
	];
	const rowsHeight = rows.reduce((total, row) => total + row.height, 0);
	const freeHeight = 144 - 20 - rowsHeight - (footer ? 22 : 0);
	const iconSize = view.icon && freeHeight >= 28 ? Math.min(freeHeight - 4, 54) : 0;
	const top = 10 + (freeHeight - iconSize) / 2;
	let y = top + iconSize;
	const texts = rows.map(({ value, height, size, weight, color }) => {
		y += height;
		return text(value, y - 4, size, weight, color);
	});
	return wrapSvg(
		(view.isDimmed ? "" : drawTint(view.tone)) +
			(view.icon && iconSize ? drawBadge(view.icon, view.isDimmed ? null : tones[view.tone], top, iconSize) : "") +
			texts.join("") +
			drawFooter(footer, hasHiddenText, colors.footer) +
			(view.isSelected ? `<rect x="4" y="4" width="136" height="136" rx="18" fill="none" stroke="#ffffff" stroke-width="6"/>` : "")
	);
}

function renderCommand(view: KeyView): string {
	const { lines, footer, hasHiddenText } = layOutDetail(view, view.subtitle ? maxDetailLines - 1 : maxDetailLines);
	const iconSize = view.icon ? 26 : 0;
	const gap = view.icon ? 5 : 0;
	const titleSize = fitFontSize(view.title, 22, 700, maxTextWidth - iconSize - gap);
	const titleWidth = measureText(view.title, titleSize, 700);
	const left = 72 - (iconSize + gap + titleWidth) / 2;
	const detailTop = view.subtitle ? 87 : 68;
	return wrapSvg(
		drawTint(view.tone) +
			`<rect width="144" height="42" fill="${tones[view.tone]}"/>` +
			(view.icon ? placeGlyph(view.icon, "#ffffff", left, 8, iconSize, 13) : "") +
			text(view.title, 29, titleSize, 700, "#ffffff", left + iconSize + gap + titleWidth / 2) +
			(view.subtitle ? text(clip(view.subtitle, 16), 65, 19, 700, "#ffffff") : "") +
			lines.map((line, index) => text(line, detailTop + index * 21, 17, 400, "#e6e8ee")).join("") +
			drawFooter(footer, hasHiddenText, "#b9bfcc")
	);
}

function renderLight(view: KeyView, { color, isLit, hasText }: NonNullable<KeyView["light"]>): string {
	const { fill, ink } = lightColors[color];
	const inkColor = isLit ? ink : fill;
	const footer = view.footer ?? "";
	const label = hasText
		? placeGlyph(lightIcons[color], inkColor, 46, footer ? 16 : 26, 52, 12) +
			text(view.title, footer ? 95 : 108, 24, 700, inkColor, 72, 118) +
			text(clip(footer, 16), 120, 16, 700, inkColor, 72, 112)
		: "";
	return wrapSvg(
		`<rect x="5" y="5" width="134" height="134" rx="20" fill="${isLit ? fill : background}" stroke="${fill}" stroke-width="6"/>${label}`
	);
}

function renderCounts(view: KeyView, counts: NonNullable<KeyView["counts"]>): string {
	const cells = (["question", "problem", "working", "finished"] as const).map((color, index) => {
		const x = 10 + (index % 2) * 64;
		const y = 36 + Math.floor(index / 2) * 51;
		const { fill, ink } = lightColors[counts[color] > 0 ? color : "off"];
		const tile = `<rect x="${x}" y="${y}" width="60" height="47" rx="10" fill="${fill}" opacity="${counts[color] > 0 ? 1 : 0.5}"/>`;
		return tile + text(String(counts[color]), y + 33, 27, 700, ink, x + 30, 52);
	});
	return wrapSvg(text(view.title, 26, 19, 700, "#ffffff") + cells.join(""));
}

// Blue, then yellow from 70 % and red from 90 %.
function renderGauge(view: KeyView, { percent }: NonNullable<KeyView["gauge"]>): string {
	const [centerY, radius, width] = [63, 49, 13];
	const ring = (color: string) => `<circle cx="72" cy="${centerY}" r="${radius}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
	const fraction = Math.min(Math.max(percent ?? 0, 0), 100) / 100;
	const color = lightColors[fraction >= 0.9 ? "problem" : fraction >= 0.7 ? "question" : "working"].fill;
	let arc = "";
	if (fraction === 1) {
		arc = ring(color);
	} else if (fraction > 0) {
		const angle = fraction * 2 * Math.PI;
		const end = `${(72 + radius * Math.sin(angle)).toFixed(2)} ${(centerY - radius * Math.cos(angle)).toFixed(2)}`;
		arc = `<path d="M72 ${centerY - radius}A${radius} ${radius} 0 ${fraction > 0.5 ? 1 : 0} 1 ${end}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
	}
	const hasPercent = percent !== null;
	return wrapSvg(
		ring(tones.neutral) +
			arc +
			text(view.detail ?? "", centerY + (hasPercent ? 11 : 6), hasPercent ? 31 : 17, 700, hasPercent ? "#ffffff" : "#a3aaba", 72, 78) +
			text(view.title, 138, 17, 700, hasPercent ? "#e6e8ee" : "#a3aaba")
	);
}

function layOutDetail(view: KeyView, maxLines: number): { lines: string[]; footer: string; hasHiddenText: boolean } {
	if (view.isExcerpt) {
		const { lines, hiddenLength } = wrapText(view.detail ?? "", 2);
		const lastLine = lines.at(-1);
		if (hiddenLength > 0 && lastLine !== undefined) {
			lines[lines.length - 1] = `${[...lastLine].slice(0, lineLength - 1).join("")}…`;
		}
		return { lines, footer: view.footer ?? "", hasHiddenText: false };
	}
	const { lines, hiddenLength } = wrapText(view.detail ?? "", maxLines);
	const hasHiddenText = hiddenLength > 0;
	return { lines, footer: hasHiddenText ? `+${hiddenLength}` : (view.footer ?? ""), hasHiddenText };
}

function drawFooter(footer: string, hasHiddenText: boolean, color: string): string {
	return footer ? text(clip(footer, 19), 133, 15, 700, hasHiddenText ? "#ffd166" : color) : "";
}

// The id includes the tone because the preview puts several keys in the same document.
function drawTint(tone: Tone): string {
	const stops = `<stop offset="0" stop-color="${tones[tone]}" stop-opacity="0.5"/><stop offset="1" stop-color="${tones[tone]}" stop-opacity="0.12"/>`;
	return (
		`<defs><linearGradient id="tint-${tone}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient></defs>` +
		`<rect width="144" height="144" fill="url(#tint-${tone})"/>`
	);
}

// Without a color, only the outline of the icon is drawn: the key has nothing to do now.
function drawBadge(icon: GlyphName, color: string | null, top: number, size: number): string {
	if (!color) {
		return placeGlyph(icon, "#6b7283", 72 - size / 2, top, size, 9);
	}
	const glyphSize = size * 0.66;
	return (
		`<circle cx="72" cy="${top + size / 2}" r="${size / 2}" fill="${color}"/>` +
		placeGlyph(icon, "#ffffff", 72 - glyphSize / 2, top + (size - glyphSize) / 2, glyphSize, 11)
	);
}

function placeGlyph(icon: GlyphName, color: string, x: number, y: number, size: number, strokeWidth: number): string {
	return `<g transform="translate(${round(x)} ${round(y)}) scale(${size / 100})">${drawGlyph(icon, color, strokeWidth)}</g>`;
}

function wrapSvg(content: string): string {
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">` +
		`<rect width="144" height="144" fill="${background}"/>${content}</svg>`
	);
}

export function toDataUrl(svg: string): string {
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// The hidden length matters: a key must never suggest that it shows the whole command.
export function wrapText(value: string, maxLines: number): { lines: string[]; hiddenLength: number } {
	const characters = [...cleanText(value)];
	const lines: string[] = [];
	let position = 0;
	while (position < characters.length && lines.length < maxLines) {
		const window = characters.slice(position, position + lineLength + 1);
		const lastSpace = window.lastIndexOf(" ");
		const isLastChunk = characters.length - position <= lineLength;
		const length = isLastChunk ? characters.length - position : lastSpace > 3 ? lastSpace : lineLength;
		lines.push(characters.slice(position, position + length).join("").trim());
		position += length;
		while (characters[position] === " ") {
			position++;
		}
	}
	return { lines, hiddenLength: characters.length - position };
}

// Only one font family: the Stream Deck program ignores the whole list when there are several.
function text(value: string, y: number, size: number, weight: number, color: string, x = 72, maxWidth = maxTextWidth): string {
	const content = cleanText(value);
	return (
		`<text x="${round(x)}" y="${round(y)}" font-family="Arial" font-size="${fitFontSize(content, size, weight, maxWidth)}" font-weight="${weight}" ` +
		`fill="${color}" text-anchor="middle">${escapeXml(content)}</text>`
	);
}

function fitFontSize(value: string, size: number, weight: number, maxWidth: number): number {
	const width = measureText(value, size, weight);
	return width > maxWidth ? Math.floor((size * maxWidth * 10) / width) / 10 : size;
}

// Approximate widths of Arial, enough to keep a text inside the key.
function measureText(value: string, size: number, weight: number): number {
	const units = [...value].reduce((total, character) => {
		if (/[iljtfrI.,:;'|!/()[\] -]/.test(character)) {
			return total + 0.32;
		}
		if (/[mwMW@%…]/.test(character)) {
			return total + 0.9;
		}
		return total + (/[\p{Lu}&+=<>~]/u.test(character) ? 0.7 : /[\p{Ll}\d]/u.test(character) ? 0.55 : /[\u0020-\u024f]/.test(character) ? 0.6 : 1);
	}, 0);
	return units * size * (weight >= 700 ? 1.06 : 1);
}

function round(value: number): number {
	return Math.round(value * 10) / 10;
}

function clip(value: string, maxLength: number): string {
	const characters = [...value];
	return characters.length > maxLength ? `${characters.slice(0, maxLength - 1).join("")}…` : value;
}

// Removes control and direction-changing characters, which could disguise a command.
function cleanText(value: string): string {
	return value.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");
}

function escapeXml(value: string): string {
	return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
