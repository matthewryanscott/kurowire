// The documentation (docs/), held against the plugin, both ways: each command with its keys, each tool of the agents', each
// setting and each theme is on its page, and what the page lists is there. And what the README, CONTRIBUTING.md and the
// former guide link to is there; links between the pages are for their own build (site/docs/build.ts).
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { TOOLS } from "../../../../briefing.ts";
import { COMMANDS } from "../../../../commands.ts";
import { sure } from "../../../../sure.ts";
import { THEMES } from "../../../../themes/list.ts";
import { REPO } from "./bench.ts";
import { sources } from "./count.ts";

const read = (path: string) => readFileSync(join(REPO, path), "utf8");
const namesIn = (text: string, pattern: RegExp): readonly string[] =>
	[...text.matchAll(pattern)].map(({ groups }) => sure(sure(groups).name));

/** The tools agents have, and any agent of a project has for grids. */
export function toolNames(): readonly string[] {
	const plugin = sources(REPO).map(read).join("\n");
	return [
		...Object.values(TOOLS),
		...namesIn(plugin, /\.\.\.scripted\("(?<name>[a-z_]+)"/gu),
		"make",
		"begin",
		"rename",
	];
}

/** How the page writes a key that isn't a letter. */
const KEYS: Readonly<Record<string, string>> = {
	mod: "⌘/Ctrl",
	shift: "⇧",
	escape: "Esc",
	backspace: "Backspace",
	delete: "Delete",
	enter: "Enter",
	left: "←",
	right: "→",
	up: "↑",
	down: "↓",
};
const keysOf = (keys: (typeof COMMANDS.undo)["keys"] = []) =>
	keys
		.map((one) => (typeof one === "string" ? one : one.key))
		.map((all) =>
			all
				.split("+")
				.map((key) => `\`${KEYS[key] ?? key.toUpperCase()}\``)
				.join(" "),
		)
		.join(", ") || "none";
const commandLines = () =>
	Object.values(COMMANDS).map(({ id, keys }) => `\`${id.split(".").at(-1)}\` | ${keysOf(keys)}`);

/** What `page` lists by `pattern` against what there is, `all`. */
function against(page: string, kind: string, pattern: RegExp, all: readonly string[]): readonly string[] {
	const listed = new Set(namesIn(read(page), pattern));
	const there = new Set(all);
	return [
		...[...there].filter((name) => !listed.has(name)).map((name) => `${page} lacks this ${kind}: ${name}`),
		...[...listed]
			.filter((name) => !there.has(name))
			.map((name) => `${page} has a ${kind} that isn't there: ${name}`),
	];
}

/** A heading as GitHub makes an address of it. */
const anchor = (heading: string) =>
	heading
		.toLowerCase()
		.replaceAll(/[^\p{L}\p{N} _-]/gu, "")
		.replaceAll(" ", "-");

/** The links of `page` to a file of the repository, or to a heading in one, that lead nowhere. */
const lost = (page: string): readonly string[] =>
	namesIn(read(page), /\]\((?<name>[^)\s:]+)\)/gu).filter((link) => {
		const [path = "", heading] = link.split("#");
		const file = path === "" ? page : join(dirname(page), path);
		return (
			!existsSync(join(REPO, file)) ||
			(heading !== undefined &&
				!namesIn(read(file), /^#+ (?<name>.+)$/gmu)
					.map(anchor)
					.includes(heading))
		);
	});

/** What is wrong with the documentation; empty when it says what there is. */
export function undocumented(): readonly string[] {
	const settings = globSync("settings/*.tsx", { cwd: REPO }).map(read).join("\n");
	const sections = namesIn(settings, /\{\s*id: "\w+",\s*name: "(?<name>[^"]+)"/gu);
	return [
		...against("docs/keys.md", "command", /^\| [^|]+ \| (?<name>`[a-z-]+` \| .+) \|$/gmu, commandLines()),
		...against("docs/tools.md", "tool", /^\| `(?<name>\w+)` \|/gmu, toolNames()),
		...against("docs/settings.md", "setting", /^\| \*\*(?<name>[^*]+)\*\* \|/gmu, [
			...sections,
			...namesIn(settings, /\slabel(?:=|: )"(?<name>[^"]+)"/gu),
			"Delete this grid…",
		]),
		...against("docs/themes.md", "theme", /^- \*\*(?<name>[^*]+)\*\* is /gmu, [
			"Pi's own",
			...THEMES.map(({ name }) => name),
		]),
		...["README.md", "CONTRIBUTING.md", "docs/guide.md"].flatMap((page) =>
			lost(page).map((link) => `${page} links to nothing: ${link}`),
		),
	];
}
