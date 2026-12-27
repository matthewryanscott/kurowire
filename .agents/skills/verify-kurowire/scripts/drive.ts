// A Kurowire to drive by hand: a Pi of its own with a grid open in a browser, that does what it is told over a socket
// (`verify do …`), one line of JSON each way. Started by `verify launch`, ended by `verify stop`, or by itself when
// nobody told it anything for half an hour.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as nap } from "node:timers/promises";
import { TOOLS } from "../../../../briefing.ts";
import { sure } from "../../../../sure.ts";
import { desk } from "../../../../test/desk.ts";
import { card, composer, dialog, found, head, item, submit, text, type What } from "../../../../test/elements.ts";
import type { Point } from "../../../../test/hands.ts";
import { call, type Part, script } from "../../../../test/kit.ts";
import { scripted } from "../../../../tools/on-grid.ts";

const [folder, ...how] = process.argv.slice(2) as [string, ...string[]];
const socket = join(folder, "socket");
const shots = join(folder, "proof");
mkdirSync(shots, { recursive: true });
const { h, w, close } = await desk({
	phone: how.includes("phone"),
	dark: how.includes("dark"),
	looksOnly: how.includes("viewer"),
});

const TARGET = /^(?<kind>[a-z]+):(?<name>.+)$/u;
const TARGETS: Readonly<Record<string, (name: string) => What>> = {
	card,
	head,
	write: composer,
	item,
	dialog,
	button: (name) => text("button", name),
	submit,
};
/** What to press, as one says it: `card:Ann`, `item:Merge`, `dialog:agent`, `button:Done`; or a selector. */
function what(said: string): What {
	const { kind = "", name = "" } = TARGET.exec(said)?.groups ?? {};
	return TARGETS[kind]?.(name) ?? said;
}
/** A key and what is held with it, as one says it: `mod+z`, `shift+!`. */
function keysOf(said: string) {
	const parts = said === "+" ? ["+"] : said.split("+");
	const has = (name: string) => parts.slice(0, -1).includes(name);
	return [sure(parts.at(-1)), { shift: has("shift"), meta: has("mod"), alt: has("alt") }] as const;
}
/** How long a step may take: what isn't there by then won't come. */
const PATIENCE = 10_000;
/** Waits until what one says is there, or gone. Looked for from here, not on the page: a step that gave up does nothing later. */
async function wait(on: string | undefined, there = true): Promise<What> {
	const target = what(sure(on));
	for (const until = Date.now() + PATIENCE - 1000; Date.now() < until; await nap(100)) {
		if ((await h.js<boolean>(`Boolean(${found(target)})`)) === there) {
			return target;
		}
	}
	throw new Error(there ? `it isn't there: ${on}` : `it is still there: ${on}`);
}
const SPOT = /^(?<x>\d+),(?<y>\d+)$/u;
/** Where to press: on what one says, or at a spot of the page, `120,340`. */
async function at(said: string | undefined): Promise<Point> {
	const spot = SPOT.exec(sure(said))?.groups;
	return spot === undefined ? await h.at(await wait(said)) : { x: Number(spot.x), y: Number(spot.y) };
}

/** Tools a model calls by itself. All others are the grid's, which are only there for scripts: Pi's Code Mode. */
const DIRECT = new Set<string>([...Object.values(TOOLS), "bash", "read", "write", "edit", "codemode"]);
/** What an agent's model says at one request: words, or a tool it calls, `{ "bash": { "command": "sleep 5" } }`. */
type Answer = string | Readonly<Record<string, Parameters<typeof call>[1]>>;
function answerOf(answer: Answer): string {
	if (typeof answer === "string") {
		return answer;
	}
	const [name, args] = sure(Object.entries(answer)[0]);
	return DIRECT.has(name)
		? call(name, args)
		: script(`return await tools.${scripted(name).name}(${JSON.stringify(args)});`);
}

const steps: Readonly<Record<string, (...args: string[]) => Promise<unknown>>> = {
	// What a person does.
	click: async (on, held = "") => h.point(await at(on), 1, keysOf(`${held}+x`)[1]),
	double: async (on) => h.point(await at(on), 2),
	menu: async (on) => h.menuAt(await at(on)),
	choose: (words) => h.choose(sure(words)),
	drag: async (from, ...to) => {
		const through: Point[] = [];
		for (const each of to) {
			through.push(await at(each));
		}
		return h.drag(await at(from), through, { hold: 120 });
	},
	type: (words) => h.write(sure(words)),
	fill: async (on, words) => h.fill(await wait(on), sure(words)),
	key: (keys) => h.key(...keysOf(sure(keys))),
	gridkey: (keys) => h.gridKey(...keysOf(sure(keys))),
	// What there is to see.
	there: async (on) => h.there(await wait(on)),
	gone: async (on) => h.gone(await wait(on, false)),
	read: (on = "body") => h.js(`${found(what(on))}?.innerText ?? ""`),
	eval: (expression) => h.js(sure(expression)),
	errors: async () => h.page.browser.errors,
	shot: async (name = "now") => {
		const file = join(shots, `${name}.png`);
		await h.page.browser.screenshot(file);
		const page = await h.js<string>("document.body.innerText");
		writeFileSync(join(shots, `${name}.txt`), [...h.trace, "", page].join("\n"));
		return file;
	},
	// The grid's own state, read past the page: what a press really did.
	state: async (pick) => {
		const parts = pick === undefined ? (["agents", "cells", "links", "sectors", "tasks"] as const) : [pick as Part];
		return Object.fromEntries(await Promise.all(parts.map(async (part) => [part, await w.settled(part)])));
	},
	folder: async () => w.folder,
	// Seeds: an agent whose model answers what it is given, one answer a request, as JSON; a session that is on no grid.
	agent: async (name, answers = '["Done."]', more = "{}") => {
		const place = { x: (await w.agents()).length * 520, y: 0 };
		const said = (JSON.parse(answers) as Answer[]).map(answerOf);
		return w.add(sure(name), said, { ...place, ...(JSON.parse(more) as object) });
	},
	session: (name) => w.makeSession(sure(name)),
};
/** The steps that answer something. */
const SEEN = new Set(["read", "eval", "errors", "shot", "state", "folder", "agent", "session"]);

const late = (step: string, args: readonly string[]) =>
	new Promise<never>((_, failed) =>
		setTimeout(
			() => failed(new Error(`not within ${PATIENCE / 1000} seconds: ${[step, ...args].join(" ")}`)),
			PATIENCE,
		).unref(),
	);
/** Does a step, and says what came of it or why nothing did. */
async function answerTo(step: string, args: readonly string[]): Promise<{ ok: unknown } | { error: string }> {
	if (step === "stop") {
		return { ok: "stopped" };
	}
	const run = steps[step];
	if (run === undefined) {
		return { error: `no such step; there are: ${Object.keys(steps).join(", ")}` };
	}
	try {
		const did = await Promise.race([run(...args), late(step, args)]);
		return { ok: SEEN.has(step) ? did : "done" };
	} catch (error) {
		return { error: error instanceof Error ? error.message : String(error) };
	}
}

let last = Date.now();
let queue: Promise<unknown> = Promise.resolve();
const server = createServer((from) => {
	from.setEncoding("utf8");
	let said = "";
	from.on("error", () => undefined);
	from.on("data", (part) => {
		said += part;
		if (!said.endsWith("\n")) {
			return;
		}
		const [step = "", ...args] = JSON.parse(said) as string[];
		last = Date.now();
		// One after another, however they come.
		queue = queue.then(async () => {
			from.end(`${JSON.stringify(await answerTo(step, args))}\n`);
			if (step === "stop") {
				await end();
			}
		});
	});
});
async function end(): Promise<void> {
	server.close();
	rmSync(socket, { force: true });
	rmSync(join(folder, "pid"), { force: true });
	await close();
	process.exit(0);
}
server.listen(socket, () => {
	writeFileSync(join(folder, "pid"), String(process.pid));
	console.log("ready");
});
setInterval(() => {
	if (Date.now() - last > 30 * 60_000) {
		void end();
	}
}, 60_000);
process.on("SIGTERM", () => void end());
