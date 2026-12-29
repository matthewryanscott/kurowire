// An agent's plan in its card: how it goes, how it ends, and how it looks once nobody is at it. Runs with the browser
// tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { CELL, card, collapsed, member, READER } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, type World } from "./kit.ts";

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
		assert.equal(await h.count(`${plan("Ann")} [data-kurowire-ring]`), 1);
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
		assert.equal(await h.count(`${plan("Bob")} [data-kurowire-ring]`), 0);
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
	it("is a bar on the card from afar, whether that is small or not", async () => {
		await h.fit();
		for (let step = 0; step < 6; step++) {
			await h.gridKey("-");
		}
		for (const name of ["Ann", "Eve"]) {
			const bar = `${card(name)}[data-far] > div > div > [data-kurowire-plan="goes"]`;
			await h.there(bar);
			const [inside, all] = [await h.box(bar), await h.box(card(name))];
			assert.ok(inside.width > all.width / 2 && inside.height > 0.5, JSON.stringify([inside, all]));
			assert.ok(inside.top >= all.top && inside.bottom <= all.bottom, JSON.stringify([inside, all]));
			assert.equal(await h.words(bar), "");
		}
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
	it("wrote no error to the page", () => noErrors(h));
});
