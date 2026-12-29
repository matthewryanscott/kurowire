// A Kurowire to drive by hand: a Pi of its own with a grid open in a browser, that does what it is told over a socket
// (`verify do …`), one line of JSON each way. Started by `verify launch`, ended by `verify stop`, or by itself when
// nobody told it anything for half an hour.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT, SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { Browser, person } from "@earendil-works/pi-roam/v1/testing";
import { TOOLS } from "../../../../briefing.ts";
import { sure } from "../../../../sure.ts";
import { addressOf, desk } from "../../../../test/desk.ts";
import {
	card,
	composer,
	dialog,
	found,
	head,
	item,
	STAGE,
	submit,
	text,
	type What,
} from "../../../../test/elements.ts";
import { Hands, type Point } from "../../../../test/hands.ts";
import { call, type Part, script } from "../../../../test/kit.ts";
import { wears } from "../../../../test/wearing.ts";
import { THEMES } from "../../../../themes/list.ts";
import { scripted } from "../../../../tools/on-grid.ts";

const [folder, ...how] = process.argv.slice(2) as [string, ...string[]];
const socket = join(folder, "socket");
const shots = join(folder, "proof");
mkdirSync(shots, { recursive: true });
const {
	h: first,
	w,
	close,
} = await desk({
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
	return [sure(parts.at(-1)), { shift: has("shift"), meta: has("mod"), ctrl: has("ctrl"), alt: has("alt") }] as const;
}
/** How long a step may take: what isn't there by then won't come. */
const PATIENCE = 10_000;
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

const SPOT = /^(?<x>\d+),(?<y>\d+)$/u;
/** How long a note is held over another one that means it: longer than that asks for (`grid/joining.ts`). */
const RESTS = 700;

type Steps = Readonly<Record<string, (...args: string[]) => Promise<unknown>>>;
/** What can be done with the hands `h`, on their page. */
function stepsOf(h: Hands): Steps {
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
	/** Where to press: on what one says, or at a spot of the page, `120,340`. */
	async function at(said: string | undefined): Promise<Point> {
		const spot = SPOT.exec(sure(said))?.groups;
		return spot === undefined ? await h.at(await wait(said)) : { x: Number(spot.x), y: Number(spot.y) };
	}

	return {
		// What a person does.
		click: async (on, held = "") => h.point(await at(on), 1, keysOf(`${held}+x`)[1]),
		double: async (on) => h.point(await at(on), 2),
		menu: async (on) => h.menuAt(await at(on)),
		// Looked for first: one that waited on would press what a later menu has.
		choose: async (words) => {
			await wait(`item:${sure(words)}`);
			return h.choose(sure(words));
		},
		drag: async (from, ...to) => {
			const rests = to.at(-1) === "rest";
			const through: Point[] = [];
			for (const each of rests ? to.slice(0, -1) : to) {
				through.push(await at(each));
			}
			return h.drag(await at(from), through, { hold: rests ? RESTS : 120 });
		},
		hover: async (on) => h.hover(await at(on)),
		// As a swipe comes: one turn of the wheel after the other, at one place.
		swipe: async (on, by, times = "8", held = "") => {
			const [spot, [right = 0, down = 0]] = [await at(on), sure(by).split(",").map(Number)];
			for (let turn = 0; turn < Number(times); turn++) {
				await h.wheel(spot, { right, down }, keysOf(`${held}+x`)[1]);
				await nap(16);
			}
		},
		// Two fingers on a screen, so many pixels to the left and the right of what one says at first, and then.
		pinch: async (on, from, to) => {
			const { x, y } = await at(on);
			const apart = (half: unknown) =>
				[
					{ x: x - Number(half), y },
					{ x: x + Number(half), y },
				] as const;
			await h.fingers("touchStart", apart(from)[0]);
			await h.fingers("touchStart", ...apart(from));
			await h.spread(apart(from), apart(to));
			await h.fingers("touchEnd");
		},
		// Fingers by themselves: `start`, `move` or `end`, and where each is that is down then.
		touch: async (does, ...spots) => {
			const kinds = { start: "touchStart", move: "touchMove", end: "touchEnd" } as const;
			const down = await Promise.all(spots.map(at));
			return h.fingers(kinds[does as keyof typeof kinds], ...down);
		},
		// The page: loaded again, in another window, in another look.
		reload: async () => {
			await h.page.browser.call("Page.reload", {});
			await nap(500);
			return h.there(STAGE);
		},
		size: (wide, high) => h.page.browser.size({ width: Number(wide), height: Number(high), phone: false }),
		wear: (id) => {
			const theme = THEMES.find((each) => each.id === id);
			if (theme === undefined && id !== "pi" && id !== "pi-dark") {
				throw new Error(`no such look; there are: pi, pi-dark, ${THEMES.map((each) => each.id).join(", ")}`);
			}
			return h.js(
				`${wears(theme)}; ${id === "pi-dark" ? 'document.documentElement.setAttribute("data-color-scheme", "dark")' : ""}`,
			);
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
			const parts =
				pick === undefined ? (["agents", "cells", "links", "sectors", "tasks"] as const) : [pick as Part];
			return Object.fromEntries(await Promise.all(parts.map(async (part) => [part, await w.settled(part)])));
		},
		folder: async () => w.folder,
		// Seeds: an agent whose model answers what it is given, one answer a request, as JSON; a note; a session that is on no grid.
		agent: async (name, answers = '["Done."]', more = "{}") => {
			const place = { x: (await w.agents()).length * 520, y: 0 };
			const said = (JSON.parse(answers) as Answer[]).map(answerOf);
			return w.add(sure(name), said, { ...place, ...(JSON.parse(more) as object) });
		},
		note: async (name, words = "", more = "{}") =>
			w.as(({ edit }, ctx) => edit.addNote({ name: sure(name), text: words, ...(JSON.parse(more) as object) }, ctx)),
		session: (name) => w.makeSession(sure(name)),
	};
}
/** The steps that answer something. */
const SEEN = new Set(["read", "eval", "errors", "shot", "state", "folder", "agent", "note", "session"]);

/** Another person who may edit the project, on a page of their own: opened as they first do something. */
async function otherPerson(): Promise<Hands> {
	const mo = await person(w.t, { name: "Mo" }, BACKGROUND_CONTEXT);
	await w.share({ kind: "person", person: mo.person }, "editor");
	const { token } = await w.asServer(async (ctx) =>
		(await ctx.get(SignIns, {})).issue(
			{ ...mo, provider: "test", subject: mo.person, label: "browser test", kind: "browser" },
			ctx,
		),
	);
	const { origin } = first.page;
	otherBrowser = await Browser.start();
	await otherBrowser.size({ width: 1680, height: 980, phone: false });
	await otherBrowser.open(`${origin}/_pi-roam/signed-in`);
	await otherBrowser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
	await otherBrowser.open(`${origin}${addressOf(w)}`);
	const hands = new Hands({ ...first.page, browser: otherBrowser });
	await hands.there(STAGE);
	return hands;
}
let otherBrowser: Browser | undefined;
const mine = stepsOf(first);
let second: Steps | undefined;

const late = (step: string, args: readonly string[]) =>
	new Promise<never>((_, failed) =>
		setTimeout(
			() => failed(new Error(`not within ${PATIENCE / 1000} seconds: ${[step, ...args].join(" ")}`)),
			PATIENCE,
		).unref(),
	);
/** Does a step, and says what came of it or why nothing did. `other` before it: on the other person's page. */
async function answerTo(said: readonly string[]): Promise<{ ok: unknown } | { error: string }> {
	if (said[0] === "stop") {
		return { ok: "stopped" };
	}
	const isOther = said[0] === "other";
	const [step = "", ...args] = isOther ? said.slice(1) : said;
	try {
		if (isOther) {
			second ??= stepsOf(await otherPerson());
		}
		const run = (isOther ? second : mine)?.[step];
		if (run === undefined) {
			return { error: `no such step; there are: ${Object.keys(mine).join(", ")}; and other before one` };
		}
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
		const words = JSON.parse(said) as string[];
		last = Date.now();
		// One after another, however they come.
		queue = queue.then(async () => {
			from.end(`${JSON.stringify(await answerTo(words))}\n`);
			if (words[0] === "stop") {
				await end();
			}
		});
	});
});
async function end(): Promise<void> {
	server.close();
	rmSync(socket, { force: true });
	rmSync(join(folder, "pid"), { force: true });
	await otherBrowser?.close();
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
