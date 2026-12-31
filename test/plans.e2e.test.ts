// An agent's plan in its card: how it goes, how it ends, and how it looks once nobody is at it. Runs with the browser
// tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { neon } from "../themes/neon.ts";
import { type Desk, desk } from "./desk.ts";
import { CELL, card, collapsed, LARGE, member, READER, SELECTED } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { assign, call, type World } from "./kit.ts";
import { named } from "./lists.ts";
import { wears } from "./wearing.ts";

const [NEON, PLAIN] = [wears(neon), wears(undefined)];
const STEPS = ["Read the code", "Write it", "Test it"];
const says = (args: object) => call("report_status", args as never);
const runs = (seconds: number) => call("bash", { command: `sleep ${seconds}` });
const plan = (name: string, look = "") => `${card(name)} section[data-kurowire-plan${look === "" ? "" : `="${look}"`}]`;

describe("an agent's plan", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	let bob: SessionId;
	const at = async (name: string, answers: readonly string[], more: object) => {
		const id = await w.add(name, answers, more);
		await w.tell(id, "Go");
		return id;
	};
	/** What goes on moving on a card beside the conversation, which is Pi's, and the face, which is how it does too: the words it is in. */
	const moving = (name: string) =>
		h.js<string>(`[...new Set(document.querySelector('${card(name)}').getAnimations({ subtree: true })
			.filter((one) => one.effect.getTiming().iterations === Infinity && one.effect.target.closest("[data-shows], [data-kurowire-mood]") === null)
			.map((one) => one.effect.target.closest("[data-kurowire-pill], [data-kurowire-plan], [data-kurowire-run]")?.textContent ?? one.effect.target.outerHTML))].join(" | ")`);
	before(async () => {
		d = await desk();
		({ h, w } = d);
	});
	after(() => d?.close());

	it("is one line in its card, with the step it is at, and all of them by a press", async () => {
		await at("Ann", [says({ steps: STEPS }), says({ done: 1 }), runs(90)], { x: 0, y: 0 });
		await h.fit();
		await h.says(plan("Ann", "goes"), "1 of 3");
		await h.says(plan("Ann"), "Write it");
		assert.equal(await h.count(`${plan("Ann")} li`), 0);
		await h.click(`${plan("Ann")} button`);
		await h.thereAre(3, `${plan("Ann")} li`);
		assert.equal(await h.words(`${plan("Ann")} li[aria-current]`), "Write it");
		// What moves on a card is how its agent does, and that alone.
		assert.equal(await moving("Ann"), "Running");
		// It is in its card, and takes no more room than that.
		const [inside, all] = [await h.box(plan("Ann")), await h.box(card("Ann"))];
		assert.ok(inside.top > all.top && inside.bottom < all.bottom && inside.right <= all.right);
		await h.page.browser.call("Page.reload", {});
		await h.thereAre(3, `${plan("Ann")} li`);
		await h.click(`${plan("Ann")} button`);
		await h.thereAre(0, `${plan("Ann")} li`);
	});
	it("is told of on the sector's bar, and in a small card", async () => {
		await h.see(`document.querySelector("[data-kurowire-steps='1/3']")?.title.includes("Write it")`);
		await h.click(`${card("Ann")} [data-kurowire-collapse]`);
		await h.says(`${collapsed("Ann")} footer [data-kurowire-plan]`, "1 of 3");
	});
	it("goes a moment after it is done, not before its agent is", async () => {
		await at("Cy", [says({ steps: STEPS }), says({ done: 3 }), runs(8), "All of it."], { x: 960, y: 0 });
		await h.fit();
		await h.says(plan("Cy", "done"), "All done");
		await nap(6500);
		await h.there(plan("Cy", "done"));
		await h.says(card("Cy"), "All of it.");
		await h.there(`${card("Cy")} [data-kurowire-pill="Done"]`);
		await h.there(plan("Cy", "done"));
		const seen = Date.now();
		await h.gone(plan("Cy"));
		const took = Date.now() - seen;
		assert.ok(took > 2500 && took < 9000, `it went after ${took} ms`);
		// Nor does it come back with the page.
		await h.page.browser.call("Page.reload", {});
		await h.says(card("Cy"), "All of it.");
		await nap(500);
		assert.equal(await h.count(plan("Cy")), 0);
	});
	it("turns grey where its agent stopped before the end, says since when, and goes on as it does", async () => {
		bob = await at(
			"Bob",
			[says({ steps: STEPS }), says({ done: 1 }), "Which one?", runs(4), says({ done: 2 }), runs(90)],
			{
				x: 480,
				y: 0,
			},
		);
		await w.heard(bob, /Which one/u);
		await h.fit();
		await h.there(plan("Bob", "old"));
		// It answered, and by its own plan there is more to do.
		await h.there(`${card("Bob")} [data-kurowire-pill="Answered"]`);
		assert.equal(await h.count(`${card("Bob")} [data-kurowire-pill="Done"]`), 0);
		assert.equal(await moving("Bob"), "");
		assert.doesNotMatch(await h.words(plan("Bob")), /ago/u);
		// Five minutes later.
		await h.js("(() => { const now = Date.now.bind(Date); Date.now = () => now() + 300000; })()");
		await h.says(plan("Bob"), "5m ago");
		await h.shot("plan-old");
		// At work again, nobody knows on what until it says so.
		await w.tell(bob, "The first");
		await h.there(`${card("Bob")}[data-tone="working"]`);
		await h.there(plan("Bob", "old"));
		await h.says(plan("Bob", "goes"), "2 of 3");
	});
	it("is another one as its agent gives it anew", async () => {
		await at(
			"Eve",
			[says({ steps: STEPS, done: 2 }), runs(6), says({ steps: ["Ask first", "Begin again"] }), runs(90)],
			{
				x: 1440,
				y: 0,
			},
		);
		await h.fit();
		await h.says(plan("Eve"), "2 of 3");
		await h.says(plan("Eve", "goes"), "Ask first");
		await h.says(plan("Eve"), "0 of 2");
	});
	it("is its steps on the card from afar, and a bar on one too small for them", async () => {
		await h.fit();
		await h.away(card("Eve"), "glance");
		await h.says(`${card("Eve")}[data-far] ol > [data-step="next"]`, "Ask first");
		assert.equal(await h.count(`${card("Eve")}[data-far] > div > div > [data-kurowire-plan]`), 0);
		const bar = `${card("Ann")}[data-far] > div > div > [data-kurowire-plan="goes"]`;
		await h.there(bar);
		const [inside, all] = [await h.box(bar), await h.box(card("Ann"))];
		assert.ok(inside.width > all.width / 2 && inside.height > 0.5, JSON.stringify([inside, all]));
		assert.ok(inside.top >= all.top && inside.bottom <= all.bottom, JSON.stringify([inside, all]));
		assert.equal(await h.words(bar), "");
	});
	it("is a bar in a cell's row, and a line over what is read there", async () => {
		await w.as(async ({ edit }, ctx) => {
			await edit.makeCell({ name: "Pair", members: [], x: 0, y: 700 }, ctx);
		});
		const [cell] = await w.settled("cells", (cells) => cells.length === 1);
		await at("Dee", [says({ steps: STEPS }), says({ done: 2 }), runs(90)], { cell: cell?.id });
		await h.fit();
		await h.there(`${CELL} ${member("Dee")} [data-kurowire-plan="goes"]`);
		await h.click(`${CELL} ${member("Dee")} button`);
		await h.says(`${READER} [data-kurowire-plan]`, "Test it");
		// Its steps stand as far in as on a card, not at the edge.
		await h.click(`${READER} [data-kurowire-plan] button`);
		await h.thereAre(3, `${READER} [data-kurowire-plan] li`);
		const step = await h.box(`${READER} [data-kurowire-plan] li`);
		const line = await h.box(`${READER} [data-kurowire-plan]`);
		assert.ok(step.left - line.left > line.width * 0.02, `${step.left - line.left} of ${line.width}`);
	});
	it("stands over what runs in the background as one line over another, the words of both where the conversation's are", async () => {
		const nohup = call("bash", { command: "nohup sleep 90 > sleep.log 2>&1 & echo on" });
		await at("Fay", [says({ steps: STEPS }), nohup, runs(90)], { x: 960, y: 700 });
		const line = `${card("Fay")} [data-kurowire-run]`;
		await h.there(line);
		await h.fit();
		await h.select("Fay");
		await h.gridKey("@", { shift: true });
		await nap(450);
		const edges = await h.js<Record<string, number>>(`(() => {
			const box = (what) => document.querySelector(what).getBoundingClientRect();
			const over = box('${plan("Fay")} button');
			const words = document.querySelector('${plan("Fay")} button > span').getBoundingClientRect();
			return {
				plan: words.left, run: box('${line} strong').left,
				talk: box('${card("Fay")} [data-composer-field]').left,
				over: over.height, under: document.querySelector('${line}').parentElement.getBoundingClientRect().height,
			};
		})()`);
		assert.ok(Math.abs(Number(edges.plan) - Number(edges.run)) < 1, JSON.stringify(edges));
		assert.ok(Math.abs(Number(edges.plan) - Number(edges.talk)) < 1.5, JSON.stringify(edges));
		assert.ok(Math.abs(Number(edges.over) - Number(edges.under)) < 1.5, JSON.stringify(edges));
		assert.equal(await moving("Fay"), "Running");
		await h.shot("plan-and-run");
		await h.js(NEON);
		// Its colours come slowly.
		await nap(500);
		await h.shot("plan-and-run-neon");
		await h.click(`${plan("Fay")} button`);
		await h.shot("plan-and-run-neon-open");
		await h.click(`${plan("Fay")} button`);
		await h.js(PLAIN);
	});
	it("keeps Done from a cell too, while one of it isn't through", async () => {
		await w.as(async ({ edit }, ctx) => {
			await edit.makeCell({ name: "Rest", members: [], x: 1440, y: 700 }, ctx);
		});
		const cells = await w.settled("cells", (all) => all.length === 2);
		const pill = '[data-kurowire-cell-name="Rest"] [data-kurowire-cell-head] [data-kurowire-pill]';
		const gus = await at("Gus", [says({ steps: STEPS }), "Which one?", says({ done: 3 }), "All of it."], {
			cell: named(cells, "Rest").id,
		});
		await w.heard(gus, /Which one/u);
		await h.fit();
		await h.says(pill, "Answered");
		await w.tell(gus, "The first");
		await w.heard(gus, /All of it/u);
		await h.says(pill, "Done");
	});
	it("goes once the task it was for is answered, though not all of it was done, and never opens the card by two presses", async () => {
		await w.add("Kim", [says({ steps: STEPS }), says({ done: 1 }), runs(6), "That is enough."], { x: 2400, y: 0 });
		const boss = await w.add(
			"Lead",
			[assign([{ to: "Kim", title: "Build it", details: "x" }]), "Asked.", "Thanks."],
			{ x: 2400, y: 700, operator: true },
		);
		await w.tell(boss, "Go");
		await h.fit();
		// From afar its head can't be pressed, only all of it.
		await h.click(card("Kim"));
		await h.there(`${SELECTED}${card("Kim")}`);
		await h.gridKey("@", { shift: true });
		await h.says(plan("Kim", "goes"), "1 of 3");
		await h.twice(`${plan("Kim")} button`);
		await nap(300);
		assert.equal(await h.count(LARGE), 0);
		await h.says(card("Kim"), "That is enough.");
		await h.gone(plan("Kim"));
	});
	it("wrote no error to the page", () => noErrors(h));
});
