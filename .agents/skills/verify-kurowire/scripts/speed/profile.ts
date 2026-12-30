// Where the time of an act goes: which plugin's code, which of its functions, and what the browser does itself. For names
// that say something the page is built with them (`names.mjs`), so its times are a little longer than they are for people.
import type { Watching } from "./page.ts";

interface Node {
	readonly id: number;
	readonly callFrame: { readonly functionName: string; readonly url: string; readonly lineNumber: number };
	readonly children?: readonly number[];
}
interface Profile {
	readonly nodes: readonly Node[];
	readonly samples?: readonly number[];
	readonly timeDeltas?: readonly number[];
}

/** Where a line of a page's script comes from: its plugin or package, and its file. */
type Home = (url: string, line: number) => { readonly of: string; readonly file: string };

/** Each plugin's part of the combined script begins with its name. */
const PART = /^[^\n]{0,80}?\("(?<name>[a-z0-9.-]+)",/u;
const FILE = /^\s*\/\/ (?<path>[\w./@~-]+\.(?:tsx?|m?js|cjs|css))$/u;
const PACKAGE = /node_modules\/(?<name>(?:@[\w.-]+\/)?[\w.-]+)/gu;

async function homesOf({ page }: Watching, urls: readonly string[]): Promise<Home> {
	const texts = await Promise.all(
		urls.map(
			async (url) => [url, await page.evaluate((at) => fetch(at).then((answer) => answer.text()), url)] as const,
		),
	);
	const lines = new Map(
		texts.map(([url, text]) => {
			let [of, file] = ["", ""];
			return [
				url,
				text.split("\n").map((line) => {
					const name = PART.exec(line)?.groups?.name;
					if (name !== undefined && line.includes("function (require, module, exports)")) {
						[of, file] = [name, ""];
					}
					file = FILE.exec(line)?.groups?.path ?? file;
					return { of, file };
				}),
			] as const;
		}),
	);
	return (url, line) => {
		const { of = "", file = "" } = lines.get(url)?.[line] ?? {};
		const inPackage = [...file.matchAll(PACKAGE)].at(-1)?.groups?.name;
		return { of: of || inPackage || (url === "" ? "the browser" : "Pi's page"), file };
	};
}

export interface Share {
	readonly name: string;
	readonly ms: number;
}
/** What an act's time went to. */
export interface Spending {
	/** All of the page's own script, in milliseconds, and what each plugin and package had of it by itself. */
	readonly script: number;
	readonly by: readonly Share[];
	/** Functions with all they called, those that took most first. */
	readonly functions: readonly Share[];
	/** The same alone, without what they called. */
	readonly alone: readonly Share[];
	/** What the browser did, by its own names, each without what is inside it. */
	readonly browser: readonly Share[];
	/** What it did on its other threads: drawing the pictures. */
	readonly drawing: readonly Share[];
}

const sorted = (all: ReadonlyMap<string, number>, least = 0.5): readonly Share[] =>
	[...all]
		.map(([name, ms]) => ({ name, ms: Math.round(ms * 10) / 10 }))
		.filter(({ ms }) => ms >= least)
		.toSorted((a, b) => b.ms - a.ms);
const put = (all: Map<string, number>, name: string, ms: number) => all.set(name, (all.get(name) ?? 0) + ms);

const NOT_SCRIPT = new Set(["(root)", "(idle)", "(program)", "(garbage collector)"]);

/** Adds up a profile's times by who had them. */
class Sums {
	readonly by = new Map<string, number>();
	readonly functions = new Map<string, number>();
	readonly alone = new Map<string, number>();
	script = 0;
	readonly #nodes: ReadonlyMap<number, Node>;
	readonly #own: ReadonlyMap<number, number>;
	readonly #home: Home;

	constructor({ nodes, samples = [], timeDeltas = [] }: Profile, home: Home) {
		const own = new Map<number, number>();
		for (const [at, id] of samples.entries()) {
			own.set(id, (own.get(id) ?? 0) + (timeDeltas[at] ?? 0) / 1000);
		}
		[this.#nodes, this.#own, this.#home] = [new Map(nodes.map((node) => [node.id, node])), own, home];
		const [root] = nodes;
		if (root !== undefined) {
			this.#walk(root, new Set());
		}
	}

	/** Takes in `node` and all it called; `above`: who called it, each counted once however often it calls itself. */
	#walk(node: Node, above: ReadonlySet<string>): number {
		const { functionName, url, lineNumber } = node.callFrame;
		const { of, file } = this.#home(url, lineNumber);
		const where = file === "" ? of : `${of} · ${file.split("node_modules/").at(-1)}`;
		const name = `${functionName || "(no name)"} · ${where}`;
		const own = this.#own.get(node.id) ?? 0;
		const isScript = !NOT_SCRIPT.has(functionName);
		if (isScript) {
			this.script += own;
			put(this.by, of, own);
			put(this.alone, name, own);
		} else if (functionName === "(garbage collector)") {
			put(this.by, functionName, own);
		}
		const isFirst = isScript && !above.has(name);
		const inside = isFirst ? new Set([...above, name]) : above;
		const called = (node.children ?? []).flatMap((id) => this.#nodes.get(id) ?? []);
		const all = called.reduce((sum, each) => sum + this.#walk(each, inside), own);
		if (isFirst) {
			put(this.functions, name, all);
		}
		return all;
	}
}

function spendingOf(profile: Profile, home: Home) {
	const { script, by, functions, alone } = new Sums(profile, home);
	return { script, by: sorted(by), functions: sorted(functions, 2).slice(0, 120), alone: sorted(alone).slice(0, 50) };
}

interface TraceEvent {
	readonly name: string;
	readonly ph: string;
	readonly ts: number;
	readonly dur?: number;
	readonly pid: number;
	readonly tid: number;
	readonly args?: { readonly name?: string };
}

/** What a thread did, by its names, each without what is inside it. */
function aloneIn(events: readonly TraceEvent[]): ReadonlyMap<string, number> {
	const all = new Map<string, number>();
	const open: { readonly name: string; readonly end: number; own: number }[] = [];
	const close = (until: number) => {
		for (let last = open.at(-1); last !== undefined && last.end <= until; last = open.at(-1)) {
			put(all, last.name, last.own / 1000);
			open.pop();
		}
	};
	for (const { name, ts, dur = 0 } of events.toSorted((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0))) {
		close(ts);
		const around = open.at(-1);
		if (around !== undefined) {
			around.own -= dur;
		}
		open.push({ name, end: ts + dur, own: dur });
	}
	close(Number.POSITIVE_INFINITY);
	return all;
}

/** The threads that draw what the page's own one made. */
const DRAWS = /Compositor|Raster|Gpu|Viz/u;

function threadsOf(events: readonly TraceEvent[]) {
	const names = new Map(
		events
			.filter(({ name }) => name === "thread_name")
			.map(({ pid, tid, args }) => [`${pid} ${tid}`, args?.name ?? ""]),
	);
	const [browser, drawing] = [new Map<string, number>(), new Map<string, number>()];
	const threads = Map.groupBy(
		events.filter(({ ph, dur = 0 }) => ph === "X" && dur > 0),
		({ pid, tid }) => names.get(`${pid} ${tid}`) ?? "",
	);
	for (const [thread, all] of threads) {
		const isPage = thread === "CrRendererMain";
		for (const [name, ms] of isPage || DRAWS.test(thread) ? aloneIn(all) : []) {
			put(isPage ? browser : drawing, isPage ? name : `${thread}: ${name}`, ms);
		}
	}
	return { browser: sorted(browser, 1).slice(0, 40), drawing: sorted(drawing, 1).slice(0, 25) };
}

const CATEGORIES = [
	"devtools.timeline",
	"disabled-by-default-devtools.timeline",
	"blink",
	"cc",
	"viz",
	"toplevel",
	"__metadata",
];

/** Does `act` twice, once for each of the two ways to look: what it was spent on. */
export async function profiled(watching: Watching, act: () => Promise<void>): Promise<Spending> {
	const { cdp, page } = watching;
	await cdp.send("Profiler.enable");
	await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
	await cdp.send("Profiler.start");
	await act();
	const { profile } = (await cdp.send("Profiler.stop")) as unknown as { profile: Profile };
	const urls = [...new Set(profile.nodes.map(({ callFrame }) => callFrame.url))].filter((url) =>
		url.startsWith("http"),
	);
	const home = await homesOf(watching, urls);
	const browser = page.context().browser();
	await browser?.startTracing(page, { categories: CATEGORIES });
	await act();
	const trace = await browser?.stopTracing();
	const { traceEvents = [] } = JSON.parse(trace?.toString() ?? "{}") as { traceEvents?: readonly TraceEvent[] };
	return { ...spendingOf(profile, home), ...threadsOf(traceEvents) };
}
