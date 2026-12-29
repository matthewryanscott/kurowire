// The first two laws of CONSTITUTION.md, as far as a machine can tell: nothing but Pi is needed, and of Pi only what it offers.
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { it } from "node:test";
import { sure } from "../sure.ts";
import "./proof.ts";

const ROOT = new URL("..", import.meta.url).pathname;
/** What isn't part of the plugin: it is not in the package either. */
const BESIDE = /^(?:node_modules|test|site|scripts|\.)/u;
/** Pi's public API, what Pi ships for plugins, Node itself, and the plugin's own files. */
const ALLOWED =
	/^(?:@earendil-works\/pi-roam\/v1(?:\/.+)?|@earendil-works\/elanor-react|react|react-dom|node:.+|\.{1,2}\/.+)$/u;
// The word itself may stand in quotes, as the end of a line that is drawn from here to there.
const IMPORTS = /(?<!["'.\w])(?:from|import)\s*\(?\s*["'](?<name>[^"'\s]+)["']/gu;

const foreign = (code: string) =>
	[...code.matchAll(IMPORTS)].map(({ groups }) => sure(groups?.name)).filter((name) => !ALLOWED.test(name));

it("needs Pi Roam and nothing else", () => {
	const { dependencies, optionalDependencies, bundleDependencies, peerDependencies } = JSON.parse(
		readFileSync(`${ROOT}package.json`, "utf8"),
	);
	assert.deepEqual([dependencies, optionalDependencies, bundleDependencies], [undefined, undefined, undefined]);
	assert.deepEqual(Object.keys(peerDependencies), ["@earendil-works/pi-roam"]);
});

it("imports only what Pi offers for plugins, Node and its own files", () => {
	const files = globSync("**/*.{ts,tsx}", { cwd: ROOT, exclude: (name) => name === "node_modules" }).filter(
		(file) => !BESIDE.test(file),
	);
	assert.ok(files.length > 100, `only ${files.length} files were looked at`);
	const found = files.flatMap((file) =>
		foreign(readFileSync(`${ROOT}${file}`, "utf8")).map((name) => `${file}: ${name}`),
	);
	assert.deepEqual(found, []);
});

it("would see one that isn't allowed, however it is written", () => {
	const code = [
		'import { a } from "lodash";',
		"import 'left-pad';",
		'const b = await import("three");',
		'export * from "@earendil-works/pi-roam/src/inner.ts";',
		'import { c } from "@earendil-works/pi-roam/v1/web";',
		'import { d } from "../board.ts";',
	].join("\n");
	assert.deepEqual(foreign(code), ["lodash", "left-pad", "three", "@earendil-works/pi-roam/src/inner.ts"]);
});
