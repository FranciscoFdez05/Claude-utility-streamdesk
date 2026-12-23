// Shapes drawn with strokes on a 100 x 100 grid, shared by the action list and the keys.
// Arc flags are written apart because not every SVG reader accepts them together.
export const glyphs = {
	"status": `<circle cx="50" cy="50" r="32"/><path d="M50 30v20l14 10"/>`,
	"approve": `<path d="M20 53l20 20 40-46"/>`,
	"deny": `<path d="M27 27l46 46M73 27L27 73"/>`,
	"always-allow": `<path d="M12 53l18 18 34-40M46 65l8 6 34-40"/>`,
	"session": `<path d="M18 36h58L62 22M82 64H24l14 14"/>`,
	"notice": `<path d="M26 66V46a24 24 0 0 1 48 0v20l8 8H18zM43 84h14"/>`,
	"light": `<circle cx="50" cy="50" r="20"/><path d="M50 12v6M50 82v6M12 50h6M82 50h6M23 23l4 4M73 73l4 4M77 23l-4 4M27 73l-4 4"/>`,
	"overview": `<circle cx="32" cy="32" r="13"/><circle cx="68" cy="32" r="13"/><circle cx="32" cy="68" r="13"/><circle cx="68" cy="68" r="13"/>`,
	"background": `<rect x="22" y="38" width="56" height="42" rx="10"/><path d="M50 38V22M12 54v10M88 54v10M40 55v7M60 55v7"/><circle cx="50" cy="18" r="4"/>`,
	"timer": `<circle cx="50" cy="56" r="28"/><path d="M50 40v16h12M40 14h20"/>`,
	"usage-session": `<path d="M50 18a32 32 0 1 1 -32 32"/><path d="M50 34v16h12"/>`,
	"usage-week": `<path d="M50 18a32 32 0 1 1 -32 32"/><path d="M36 44h28M36 58h28"/>`,
	"mode": `<path d="M16 32h28M62 32h22M16 68h12M46 68h38"/><circle cx="53" cy="32" r="8"/><circle cx="37" cy="68" r="8"/>`,
	"working": `<path d="M50 16v16M50 68v16M16 50h16M68 50h16M26 26l11 11M63 63l11 11M74 26L63 37M37 63L26 74"/>`,
	"question": `<path d="M32 36a18 18 0 1 1 26 16q-8 4-8 13M50 83v1"/>`,
	"problem": `<path d="M50 18v40M50 80v1"/>`,
	"none": `<path d="M26 50h48"/>`
} as const;

export type GlyphName = keyof typeof glyphs;

export function drawGlyph(name: GlyphName, color: string, strokeWidth: number): string {
	return `<g fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]}</g>`;
}
