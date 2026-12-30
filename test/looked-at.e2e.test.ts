// Who is looked at isn't started: an agent's process runs while it works, is written to or something of it is opened, and for
// nobody who only passes by. Pi starts one for each session somebody holds something of, and keeps it for as long. Runs with
// the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { agentTool, BACKGROUND_CONTEXT as context, Workspace } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { EndStore } from "../ends/store.ts";
import { addressOf, type Desk, desk } from "./desk.ts";
import { card, composer, dialog, SELECTED, STAGE, talk, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, script, type World } from "./kit.ts";

/** What each says, one after the other; the first before anybody looks. */
const SAYS = {
	Ann: ["The parser counts twice.", "It counts once now."],
	Bob: ["The queue is empty. See `notes.md`.", "Two came in."],
	Cy: ["Nothing failed.", call("bash", { command: "sleep 6" }), "One failed.", "None failed."],
	Dee: [
		call("ask_person", {
			about: "Colours",
			look: [{ name: "What there is", at: "notes.md" }],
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

/** What an agent at work does just now, on its card. */
const step = (name: string) => `${card(name)} [data-kurowire-step]`;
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
		// What it says to look at first is there to be pressed, and nobody was started for that either.
		await h.there(text(`${way("Dee", "still")} button`, "What there is"));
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
	it("says what one at work does and said, as still text, and all of it comes by a press", async () => {
		const { id } = await w.agent("Cy");
		await w.tell(id, "Look again");
		await h.says(step("Cy"), "sleep 6");
		await h.says(way("Cy", "still"), "Look again");
		// What it said before stands there still.
		assert.match(await h.words(way("Cy", "still")), /Nothing failed/u);
		await w.tell(id, "And once more");
		await h.says(`${way("Cy", "still")} [data-kurowire-waits]`, "And once more");
		assert.equal(await h.has(`${card("Cy")} [data-way="alive"]`), false, "nobody asked for its conversation");
		await h.click(text(`${way("Cy", "still")} p`, "Nothing failed."));
		await h.there(way("Cy", "alive"));
		await h.says(way("Cy", "alive"), "One failed.");
		await h.says(way("Cy", "alive"), "None failed.");
	});
	it("takes an answer for seen once its end is in sight, still text or not", async () => {
		const { id } = await w.agent("Dee");
		await h.click(`${way("Dee", "still")} [data-kurowire-skip]`);
		await w.heard(id, /Asked/u);
		await w.tell(id, "Anything else?");
		await w.heard(id, /Anything else/u);
		await h.there(`${card("Dee")}[data-tone="idle"]`);
		assert.ok(await h.has(way("Dee", "still")));
	});
	it("changes nothing from under a press: that would be lost", async () => {
		const at = await h.at(text(`${way("Bob", "still")} button`, "notes.md"));
		await h.hover(at);
		await h.grab(at);
		await h.js(`document.querySelector(${JSON.stringify(field("Bob"))}).focus()`);
		await h.there(`${card("Bob")} [data-way="alive"][data-behind] [data-row-key]`);
		await nap(1500);
		assert.match(await h.words(way("Bob", "still")), /The queue is empty/u, "it went from under the pointer");
		await h.drop(at);
		await h.there(way("Bob", "alive"));
		await h.says(`${dialog("shown")} h1`, "Notes");
		await h.key("Escape");
		await h.gone(dialog("shown"));
	});
	it("has three awake at most: the one left longest ago goes back", async () => {
		// None of them is left alone meanwhile, however slow the machine is.
		await h.gridKey("a", { meta: true });
		await h.thereAre(4, SELECTED);
		for (const name of ["Bob", "Ann", "Cy", "Dee"] as const) {
			await h.click(field(name));
			await h.there(way(name, "alive"));
		}
		await h.there(way("Bob", "still"));
		assert.equal(await h.count("[data-way='alive']:not([data-behind])"), 3);
	});
	it("opens a file named in what one said, though it sleeps", async () => {
		await h.key("Escape");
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
			["Cy", "None failed."],
		] as const) {
			await h.there(way(name, "still"));
			await h.says(way(name, "still"), said);
		}
		await asleep();
	});
	it("has of a long answer what fills its card, and all of it once one scrolls, there and back", async () => {
		const long = Array.from({ length: 160 }, (_, n) => `- Point ${n} of **all** there is to say`).join("\n");
		const eve = await w.add("Eve", [long], { x: 0, y: 640 });
		await w.tell(eve, "Go");
		await w.heard(eve, /Point 159/u);
		await open();
		const point = (which: "alive" | "still", n: number) => text(`${way("Eve", which)} li`, `Point ${n} of`);
		await h.there(point("still", 159));
		const drawn = () => h.js<number>(`document.querySelector('${card("Eve")}').querySelectorAll("li").length`);
		assert.ok((await drawn()) < 80, `${await drawn()} of 160 are drawn`);
		const up = async (which: "alive" | "still", by: number) => {
			const { x, y } = await h.at(point(which, 156));
			await h.page.browser.call("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: -by });
			await nap(600);
		};
		await up("still", 60);
		await h.see(`document.querySelector('${card("Eve")}').querySelectorAll("li").length === 160`);
		assert.equal(await h.js(`Math.round(document.querySelector('${talk("Eve")}').scrollTop)`), -60);
		// Further up in its own conversation one reads on at the same line once that goes.
		await h.click(field("Eve"));
		await h.there(way("Eve", "alive"));
		await up("alive", 900);
		const line = async (which: "alive" | "still") => (await h.box(point(which, 128))).top;
		const was = await line("alive");
		await h.gridKey("Escape");
		await h.hover(await h.bare());
		await h.there(way("Eve", "still"));
		assert.ok(Math.abs((await line("still")) - was) < 4, `from ${was} to ${await line("still")}`);
	});
	it("shows what one asked by Pi's own way, to be answered right there, and starts nobody for it", async () => {
		await leave();
		const asks = script(`return tools.${agentTool(Workspace.name, "ask")}({ question: "What is it called?" });`);
		const fay = await w.add("Fay", [asks, "I've asked.", "So be it."], { x: 520, y: 640 });
		await w.tell(fay, "Go");
		await w.heard(fay, /I've asked/u);
		await asleep();
		await open();
		await h.says(way("Fay", "still"), "What is it called?");
		await h.there(`${way("Fay", "still")} form textarea`);
		assert.deepEqual(await startedNow(), [], "a look at the question started somebody");
		await h.click(`${way("Fay", "still")} form textarea`);
		await h.write("Nemo");
		await h.click(text(`${way("Fay", "still")} form button`, "Submit"));
		await w.heard(fay, /So be it/u);
	});
	it("reads what one said from its session once, where nobody kept it", async () => {
		await leave();
		const session = (await w.agent("Cy")).id;
		await w.asServer(async (ctx) => (await ctx.get(EndStore, {})).forget({ session }, ctx));
		await open();
		await h.says(way("Cy", "still"), "None failed.");
		assert.deepEqual(await running(), ["Cy"]);
		await leave();
		await open();
		assert.deepEqual(await startedNow(), []);
		await h.says(way("Cy", "still"), "None failed.");
	});
	it("wrote no error to the page", () => noErrors(h));
});
