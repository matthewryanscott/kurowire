// The feature map, held against the plugin: each test it names is there, and everything there is, a test, a command,
// a tool of the agents', is on it, and on a page of the documentation too (`docs.ts`). So a feature nobody mapped is found by `verify doctor`, not by a person. The same for
// what a person's press changes (`references/actions.md`): a new one says there whether it asks first.
import { globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { sure } from "../../../../sure.ts";
import { REPO, SKILL } from "./bench.ts";
import { sources } from "./count.ts";
import { toolNames, undocumented } from "./docs.ts";

export interface Feature {
	readonly id: string;
	readonly title: string;
	readonly tests: readonly string[];
}
/** A test: its file, and the group it runs in; `undefined`: it stands by itself. */
export interface Test {
	readonly file: string;
	readonly group: string | undefined;
}
/** Every test there is, by its name. */
export type Tests = ReadonlyMap<string, readonly Test[]>;

const SECTIONS = ["Sub-features", "How to get to it (user POV)", "Driving it with verify", "Gotchas"];
/** The last test of each group: nothing went wrong on the page, or on the server's log, all the while. */
const ALWAYS = "wrote no error to the page";

/** A test that is named as proof. */
const PROVES = /`verify prove "(?<name>[^`]+)"`/gu;

const read = (...path: string[]) => readFileSync(join(...path), "utf8");
/** The name in `pattern`, each time it is in `text`. */
const namesIn = (text: string, pattern: RegExp) =>
	[...text.matchAll(pattern)].map(({ groups }) => sure(sure(groups).name));

export const features = (): readonly Feature[] =>
	globSync(join(SKILL, "features/*.md"))
		.filter((file) => basename(file) !== "README.md")
		.toSorted()
		.map((file) => {
			const text = read(file);
			return {
				id: basename(file, ".md"),
				title: namesIn(text, /^# (?<name>.+)$/gmu)[0] ?? "",
				tests: namesIn(text, PROVES),
			};
		});

/** Every test there is. Some of a group go on from what those before them did: a group runs whole. */
export function tests(): Tests {
	const found = new Map<string, Test[]>();
	for (const path of globSync(join(REPO, "test/*.test.ts")).toSorted()) {
		/** The groups around a line, the outermost first. */
		let groups: readonly { readonly depth: number; readonly name: string }[] = [];
		for (const { groups: line } of read(path).matchAll(/^(?<tabs>\t*)(?<kind>describe|it)\(\s*"(?<name>[^"]+)"/gmu)) {
			const { tabs, kind, name } = line as { tabs: string; kind: string; name: string };
			groups = groups.filter(({ depth }) => depth < tabs.length);
			if (kind === "describe") {
				groups = [...groups, { depth: tabs.length, name }];
			} else {
				found.set(name, [...(found.get(name) ?? []), { file: basename(path), group: groups.at(-1)?.name }]);
			}
		}
	}
	return found;
}

/** What is wrong with a feature's page. */
function wrongOn({ id, tests: named }: Feature, there: Tests): readonly string[] {
	const headings = namesIn(read(SKILL, "features", `${id}.md`), /^## (?<name>.+)$/gmu);
	const isLinked = read(SKILL, "features/README.md").includes(`(./${id}.md)`);
	return [
		...(named.length === 0 ? [`${id}: proves nothing`] : []),
		...named.filter((name) => !there.has(name)).map((name) => `${id}: no such test: ${name}`),
		...(headings.join() === SECTIONS.join() ? [] : [`${id}: its sections are ${headings.join(", ")}`]),
		...(isLinked ? [] : [`${id}: not in features/README.md`]),
	];
}

/** What a person's press changes on the server, by the methods of the grid and the library that people may call. */
function methods(): readonly string[] {
	const text = read(REPO, "contract.ts");
	const given = namesIn(text, /for: "people",\s*gives: \[(?<name>[^\]]*)\]/gu).flatMap((list) =>
		namesIn(list, /"(?<name>\w+)"/gu),
	);
	// Roles aren't a thing's: what one may do with them is all their remote has.
	const [, roles = ""] = text.split('.remote("roles"');
	return [...new Set([...given, ...namesIn(roles.split("\n});")[0] ?? "", /^\t\t(?<name>\w+): method\(/gmu)])].filter(
		(name) => name !== "read",
	);
}
/** The files the page is made of. */
const isPage = (file: string) => file.endsWith(".tsx") || file.startsWith("grid/") || file === "roles/held.ts";
/** What has methods of the same names and isn't the server: the page's own hands and stores, and Pi's names of places. */
/* `roles` calls the server in `roles/held.ts` alone. */
const OWN = new Set(["acts", "steps", "names", "camera", "live", "sight", "caret", "roles"]);
/** Methods taken out of `edit` by their names. */
const TAKEN = /\{[^{}]*\}\s*=\s*(?:sure\()?edit\b/u;

/** Every change the page asks the server for, as `file edit.method`, each time it does. */
function changes(): readonly string[] {
	const name = methods().join("|");
	// `edit.stop(`, `edit?.stop(`, `edit["stop"](`, and the same of whatever else it is called.
	const calls = new RegExp(
		`(?<on>[\\w$]+)\\)?(?:\\?\\.|\\.|(?:\\?\\.)?\\[\\s*["'])(?<name>${name})(?:["']\\s*\\])?(?:\\?\\.)?\\(`,
		"gu",
	);
	return sources(REPO)
		.filter(isPage)
		.flatMap((file) =>
			[...read(REPO, file).matchAll(calls)]
				.filter(({ groups }) => !OWN.has(sure(sure(groups).on)))
				.map(({ groups }) => `${file} edit.${sure(groups).name}`),
		);
}
/** Where a method is taken out of `edit`, by its name: its call would look like any other's. */
const taken = (): readonly string[] =>
	sources(REPO)
		.filter(isPage)
		.filter((file) => TAKEN.test(read(REPO, file)));

/** What is wrong with the list of what a press does. */
function wrongActions(there: Tests): readonly string[] {
	const list = read(SKILL, "references/actions.md");
	/** Each as often as it is there: `×2` says that one line stands for two calls. */
	const listed = new Map<string, number>();
	for (const { groups } of list.matchAll(/`(?<name>\S+ edit\.\w+)`(?: ×(?<times>\d+))?/gu)) {
		const { name, times = "1" } = groups as { name: string; times?: string };
		listed.set(name, Math.max(listed.get(name) ?? 0, Number(times)));
	}
	const made = Map.groupBy(changes(), (each) => each);
	return [
		...[...made]
			.filter(([each, { length }]) => listed.get(each) !== length)
			.map(([each, { length }]) => `actions: ${each} is there ${length} times, listed ${listed.get(each) ?? 0}`),
		...[...listed.keys()].filter((each) => !made.has(each)).map((each) => `actions: nothing does this: ${each}`),
		...taken().map((file) => `actions: ${file} takes methods out of edit: call them as edit.x(…)`),
		...namesIn(list, PROVES)
			.filter((name) => !there.has(name))
			.map((name) => `actions: no such test: ${name}`),
	];
}

/** What notes how each test did (`test/proof.ts`), by itself or with a page's hands: without it `prove` takes none for run. */
const NOTES = /from "\.\/(?:desk|hands)\.ts"|import "\.\/proof\.ts"/u;
const unnoted = (): readonly string[] =>
	globSync(join(REPO, "test/*.test.ts"))
		.filter((file) => !NOTES.test(read(file)))
		.map((file) => `tests: ${basename(file)} notes nothing down: import "./proof.ts"`);

/** What is wrong with the map; empty when all there is is on it. */
export function gaps(): readonly string[] {
	const there = tests();
	const mapped = features();
	const proven = new Set([ALWAYS, ...mapped.flatMap((feature) => feature.tests)]);
	const pages = mapped.map(({ id }) => read(SKILL, "features", `${id}.md`)).join("\n");
	const plugin = sources(REPO)
		.map((file) => read(REPO, file))
		.join("\n");
	const commands = namesIn(plugin, /\bcommand\("(?<name>[^"]+)"/gu);
	const unsaid = (kind: string, names: readonly string[]) =>
		names.filter((name) => !pages.includes(`\`${name}\``)).map((name) => `on no feature: ${kind}: ${name}`);
	return [
		...mapped.flatMap((feature) => wrongOn(feature, there)),
		...[...there.keys()].filter((name) => !proven.has(name)).map((name) => `on no feature: test: ${name}`),
		...unsaid("command", commands),
		...unsaid("agents' tool", toolNames()),
		...wrongActions(there),
		...unnoted(),
		...undocumented(),
	];
}
