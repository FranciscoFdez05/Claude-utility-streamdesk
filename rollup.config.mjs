import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import path from "node:path";
import url from "node:url";

const isWatching = !!process.env.ROLLUP_WATCH;
const sdPlugin = "com.franciscofdez05.claudecode-utility-streamdesk.sdPlugin";

// Two entry points: the plugin itself and the hook installer, which travels inside
// the package so that it also works without a clone of the repository.
const config = {
	input: { plugin: "src/plugin.ts", hooksCli: "src/hooks/hooksCli.ts" },
	output: {
		dir: `${sdPlugin}/bin`,
		format: "es",
		entryFileNames: "[name].js",
		chunkFileNames: "shared-[name].js",
		sourcemap: isWatching,
		sourcemapPathTransform: (relativeSourcePath, sourcemapPath) => {
			return url.pathToFileURL(path.resolve(path.dirname(sourcemapPath), relativeSourcePath)).href;
		}
	},
	plugins: [
		{
			name: "watch-externals",
			buildStart() {
				this.addWatchFile(`${sdPlugin}/manifest.json`);
			}
		},
		typescript({ include: ["src/**/*.ts"], mapRoot: isWatching ? "./" : undefined }),
		nodeResolve({ browser: false, exportConditions: ["node"], preferBuiltins: true }),
		commonjs(),
		!isWatching && terser(),
		{
			name: "emit-module-package-file",
			generateBundle() {
				this.emitFile({ fileName: "package.json", source: `{ "type": "module" }`, type: "asset" });
			}
		}
	]
};

export default config;
