import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";

const imagesDir = path.join("com.franciscofdez05.claudecode-utility-streamdesk.sdPlugin", "imgs");
const server = await createServer({ configFile: false, logLevel: "error", server: { middlewareMode: true, ws: false } });
const { drawGlyph } = await server.ssrLoadModule("/src/render/glyphs.ts");
await server.close();

const keyColors = {
	"light": "#22b14c", "overview": "#2f7df6", "background": "#2563b8", "timer": "#2563b8", "usage-session": "#2f7df6", "usage-week": "#7a4cc2",
	"status": "#2f7d4f", "approve": "#1f9d55", "deny": "#c93a3a", "always-allow": "#c98a12", "session": "#2563b8", "notice": "#c98a12", "mode": "#7a4cc2"
};
const stroke = `fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;
const pluginGlyph = `<g ${stroke} stroke="#ffffff"><path d="M22 32l20 18-20 18M52 70h28"/></g>`;

const buildSvg = (content) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${content}</svg>`;
const logoSvg = buildSvg(`<rect width="100" height="100" rx="22" fill="#14161c"/><rect x="6" y="6" width="88" height="88" rx="17" fill="#2563b8"/>${pluginGlyph}`);

for (const [name, color] of Object.entries(keyColors)) {
	writeImage(path.join("actions", name), buildSvg(drawGlyph(name, "#ffffff", 7)), 20);
	const badge = `<circle cx="50" cy="50" r="32" fill="${color}"/><g transform="translate(29 29) scale(0.42)">${drawGlyph(name, "#ffffff", 10)}</g>`;
	writeImage(path.join("keys", name), buildSvg(`<rect width="100" height="100" fill="#14161c"/>${badge}`), 72);
}
writeImage(path.join("plugin", "category"), buildSvg(pluginGlyph), 28);
writeImage(path.join("plugin", "plugin"), logoSvg, 256);
fs.writeFileSync(path.join("docs", "logo.png"), render(logoSvg, 256));

function writeImage(name, svg, size) {
	const target = path.join(imagesDir, name);
	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.writeFileSync(`${target}.png`, render(svg, size));
	fs.writeFileSync(`${target}@2x.png`, render(svg, size * 2));
}

function render(svg, width) {
	return new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng();
}
