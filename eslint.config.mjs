import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
	{ ignores: ["node_modules/", "dist/", "**/bin/", "**/ui/sdpi-components.js"] },
	js.configs.recommended,
	...tseslint.configs.recommended,
	{
		languageOptions: {
			globals: { process: "readonly", console: "readonly", Buffer: "readonly", URL: "readonly", document: "readonly", window: "readonly", navigator: "readonly", setTimeout: "readonly", SDPIComponents: "readonly" }
		},
		rules: {
			"@typescript-eslint/naming-convention": [
				"error",
				{ selector: "default", format: ["camelCase"], leadingUnderscore: "allow" },
				{ selector: "import", format: ["camelCase", "PascalCase"] },
				{ selector: ["typeLike"], format: ["PascalCase"] },
				// Names imposed by external formats (HTTP headers, action UUIDs, Claude Code events).
				{ selector: ["objectLiteralProperty", "typeProperty"], modifiers: ["requiresQuotes"], format: null },
				{ selector: "objectLiteralProperty", filter: { regex: "^[A-Z][A-Za-z]+$", match: true }, format: ["PascalCase"] }
			],
			"@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }]
		}
	}
);
