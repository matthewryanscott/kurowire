// Who is looked at isn't started: an agent's process runs while it works, is written to or something of it is opened, and for
// nobody who only passes by. Pi starts one for each session somebody holds something of, and keeps it for as long. Runs with
// the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { EndStore } from "../ends/store.ts";
import { addressOf, type Desk, desk } from "./desk.ts";
import { card, composer, dialog, STAGE, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, type World } from "./kit.ts";

/** What each says, one after the other; the first before anybody looks. */
const SAYS = {
	Ann: ["The parser counts twice.", "It counts once now."],
	Bob: ["The queue is empty. See `notes.md`.", "Two came in."],
	Cy: ["Nothing failed.", "One failed."],
	Dee: [
		call("ask_person", {
			about: "Colours",
			questions: [{ question: "Which one?", choices: ["Red", "Blue"], suggested: [] }],
		}),
		"Asked.",
	],
} as const;
const HEARD = { Ann: /twice/u, Bob: /empty/u, Cy: /Nothing/u, Dee: /Asked/u } as const;

/** Has the page draw nothing for a second after each key, as on a slow machine, until `fast()`. */
const SLOW = `(() => {
	const draw = requestAnimationFrame;
	let until = 0;
	addEventListener("keydown", () => { until = performance.now() + 1000; }, true);
	globalThis.requestAnimationFrame = (then) =>
		draw(function again(now) { return performance.now() < until ? draw(again) : then(now); });
	globalThis.fast = () => { globalThis.requestAnimationFrame = draw; };
})()`;

/** Counts the patterns Pi makes to colour code, in `patterns`: most of a second in Safari, which stops the page for it. */
const COUNTED = `(() => {
	globalThis.patterns = 0;
	globalThis.RegExp = new Proxy(RegExp, {
		construct(made, given, by) {
			if (given[1]?.includes("v")) globalThis.patterns++;
			return Reflect.construct(made, given, by);
		},
	});
})()`;

/** What stands in front on a card: the conversation itself, or its end. */
const way = (name: string, which: "alive" | "still") => `${card(name)} [data-way="${which}"]:not([data-behind])`;
/** The field of the one that stands in front. */
const field = (name: string) => `${composer(name)}:not([data-behind] *)`;

describe("a look at the grid", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	/** The agents whose process runs now, by name. */
	const running = async (): Promise<string[]> => {
		const all = Object.keys(await w.t.workers(context));
		return (await w.agents()).filter(({ id }) => all.includes(id)).map(({ name }) => name);
	};
	const until = async (holds: () => Promise<boolean>, what: string) => {
		for (let tries = 0; !(await holds()); tries++) {
			assert.ok(tries < 200, `${what}: ${await running()} run`);
			await nap(200);
		}
	};
	const asleep = () => until(async () => (await running()).length === 0, "nobody is left alone");
	/** Whom a process was started for while one looks on for five seconds. */
	const startedNow = async (): Promise<string[]> => {
		const started = new Set<string>();
		for (let tries = 0; tries < 25; tries++) {
			for (const name of await running()) {
				started.add(name);
			}
			await nap(200);
		}
		return [...started];
	};
	const open = async () => {
		await h.page.open(addressOf(w));
		await h.there(STAGE);
		await h.fit();
	};
	const leave = async () => {
		await h.page.browser.call("Page.navigate", { url: "about:blank" });
		await asleep();
	};
	before(async () => {
		d = await desk({ idleMs: 1200 });
		({ h, w } = d);
		await h.page.browser.call("Page.addScriptToEvaluateOnNewDocument", { source: COUNTED });
		await writeFile(join(w.folder, "notes.md"), "# Notes\n");
		for (const [at, name] of (["Ann", "Bob", "Cy", "Dee"] as const).entries()) {
			const id = await w.add(name, SAYS[name], { x: at * 520, y: 0 });
			await w.tell(id, "Go");
			await w.heard(id, HEARD[name]);
		}
		await leave();
	});
	after(() => d?.close());

	it("starts nobody, however near, and shows what each said last, and what it asks", async () => {
		await open();
		assert.deepEqual(await startedNow(), [], "a look started them");
		for (const name of ["Ann", "Bob", "Cy", "Dee"] as const) {
			await h.there(way(name, "still"));
		}
		await h.says(way("Ann", "still"), "The parser counts twice.");
		await h.says(way("Cy", "still"), "Nothing failed.");
		await h.there(`${way("Dee", "still")} [data-kurowire-choice="Blue"]`);
	});
	it("has Pi's colours for code ready before anybody is woken: that stops the page", async () => {
		await h.see("patterns > 100");
		let was = 0;
		for (let now = 1; now !== was; now = await h.js<number>("patterns")) {
			was = now;
			await nap(300);
		}
		await h.js("(() => { globalThis.patterns = 0; })()");
	});
	it("starts the one whose field one goes to, and nothing jumps as its own conversation comes", async () => {
		const said = text(`${way("Ann", "still")} p`, "The parser counts twice.");
		const was = await h.box(said);
		await h.js(SLOW);
		await h.click(field("Ann"));
		await h.write("one two");
		for (const _ of "two") {
			await h.key("ArrowLeft");
		}
		await h.there(way("Ann", "alive"));
		await h.js("fast()");
		const is = await h.box(text(`${way("Ann", "alive")} p`, "The parser counts twice."));
		assert.ok(
			Math.abs(is.top - was.top) < 1 && is.left === was.left,
			`${was.left},${was.top} to ${is.left},${is.top}`,
		);
		// The caret is where it was, in what was begun.
		await h.write("more ");
		await h.says(field("Ann"), "one more two");
		assert.deepEqual(await running(), ["Ann"]);
		assert.equal(await h.js("patterns"), 0, "the first to wake made Pi ready its colours");
		await h.key("Enter");
		await h.says(way("Ann", "alive"), "It counts once now.");
		assert.match(await w.spoken((await w.agent("Ann")).id), /one more two/u);
	});
	it("shows one alive while it works, though nobody asked for it, but not while one presses on it", async () => {
		const at = await h.at(text(`${way("Cy", "still")} p`, "Nothing failed."));
		await h.hover(at);
		await h.grab(at);
		await w.tell((await w.agent("Cy")).id, "Look again");
		await h.there(`${card("Cy")} [data-way="alive"][data-behind] [data-row-key]`);
		await nap(1500);
		assert.match(
			await h.words(way("Cy", "still")),
			/Nothing failed/u,
			"what one presses on went from under the pointer",
		);
		await h.drop(at);
		await h.there(way("Cy", "alive"));
		await h.says(way("Cy", "alive"), "One failed.");
	});
	it("opens a file named in what one said, though it sleeps", async () => {
		assert.ok(!(await running()).includes("Bob"));
		await h.click(text(`${way("Bob", "still")} button`, "notes.md"));
		await h.there(way("Bob", "alive"));
		await h.says(`${dialog("shown")} h1`, "Notes");
		await h.key("Escape");
		await h.gone(dialog("shown"));
	});
	it("lets each go once nobody is with it, and shows its last words again", async () => {
		await h.key("Escape");
		await h.hover(await h.bare());
		for (const [name, said] of [
			["Ann", "It counts once now."],
			["Bob", "The queue is empty."],
			["Cy", "One failed."],
		] as const) {
			await h.there(way(name, "still"));
			await h.says(way(name, "still"), said);
		}
		await asleep();
	});
	it("reads what one said from its session once, where nobody kept it", async () => {
		await leave();
		const session = (await w.agent("Cy")).id;
		await w.asServer(async (ctx) => (await ctx.get(EndStore, {})).forget({ session }, ctx));
		await open();
		await h.says(way("Cy", "still"), "One failed.");
		assert.deepEqual(await running(), ["Cy"]);
		await leave();
		await open();
		assert.deepEqual(await startedNow(), []);
		await h.says(way("Cy", "still"), "One failed.");
	});
	it("wrote no error to the page", () => noErrors(h));
});
