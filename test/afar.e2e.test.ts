// The cards of a grid from afar: with nothing on them but their colour they are there all the same, to be seen, pressed,
// carried, read out and reached by the keys. Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium>
// npm test.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { CARD, CELL, card, countOf, LARGE, SELECTED } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, type World } from "./kit.ts";

const NAMES = Array.from({ length: 12 }, (_, at) => `A${at + 1}`);
const ASKS = call("ask_person", {
	about: "Colours",
	questions: [{ question: "Which one?", choices: ["Red", "Blue"], suggested: [] }],
});
/** An answer that can't be read: its agent fails. */
const BREAKS = call("bash", {}).slice(0, -1);
const SAYS: Readonly<Record<string, string[]>> = { A2: [ASKS, "Asked."], A3: [BREAKS] };
/** How many things on the cards move just now. */
const MOVING = `document.getAnimations().filter(({ effect }) => effect.target.closest(${JSON.stringify(CARD)}) !== null).length`;
describe("a grid from afar", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const paper = (name: string) =>
		h.js<string>(`getComputedStyle(document.querySelector(${JSON.stringify(card(name))})).backgroundColor`);
	const label = (name: string) => h.js<string>(`document.querySelector(${JSON.stringify(card(name))}).ariaLabel`);
	before(async () => {
		d = await desk();
		({ h, w } = d);
		for (const [at, name] of NAMES.entries()) {
			await w.add(name, SAYS[name] ?? ["Done with it."], {
				x: at * 500,
				y: 0,
				...(name === "A4" ? { h: 380 } : {}),
			});
		}
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Pair", members: [], x: 0, y: 800 }, ctx));
		for (const name of Object.keys(SAYS)) {
			await w.tell((await w.agent(name)).id, "Go");
		}
		await h.there(CELL);
	});
	after(() => d?.close());

	it("has nothing on a card out of sight, and all of it as one goes there", async () => {
		await h.gridKey("0");
		await h.there(`${card("A1")}:not([data-bare]) header`);
		await h.see(`document.querySelector(${JSON.stringify(card("A12"))}).matches("[data-bare]:empty")`);
		await h.gridKey("/");
		await h.write("A12");
		await h.key("Enter");
		await h.there(`${card("A12")}:not([data-bare]) header`);
		await h.see(`document.querySelector(${JSON.stringify(card("A1"))}).matches("[data-bare]:empty")`);
		// Whoever listens to the page hears of it all the same.
		assert.equal(await label("A1"), "A1: Ready");
		await h.gridKey("Escape");
	});
	it("has face, sign and name on a card that small, the names of a row on one line, and nothing there moves", async () => {
		await h.fit();
		await h.click(card("A5"));
		await h.gridKey("c");
		await h.gridKey("Escape");
		await h.away(card("A1"), "name");
		assert.equal(await h.words(card("A1")), "ReadyA1");
		const [name, lower] = [await h.box(`${card("A1")} strong`), await h.box(`${card("A4")} strong`)];
		assert.ok(name.height > 11 && name.height < 16, `its letters are ${name.height} high`);
		assert.equal(lower.top, name.top);
		const { height } = await h.box(`${card("A1")} [data-kurowire-mood]`);
		assert.ok(height > 12 && height < 14, `its face is ${height} high`);
		// One too low for both has its name and its sign.
		const [low, face, sign] = [
			await h.box(card("A5")),
			await h.box(`${card("A5")} [data-kurowire-mood]`),
			await h.box(`${card("A5")} [data-kurowire-pill]`),
		];
		assert.ok(face.left >= low.right && sign.right < low.right && sign.bottom < low.bottom, "its face is in the way");
		await h.see(`${MOVING} === 0`);
		await h.shot("names");
	});
	it("has nothing on a mark, and fills those of who needs one and who failed", async () => {
		await h.away(card("A1"), "mark");
		await h.see(`${countOf(`${CARD} *`)} === 0`);
		assert.equal(await label("A2"), "A2: Needs you");
		assert.match(await label("A3"), /^A3: Failed/u);
		assert.deepEqual([await paper("A2"), await paper("A3")], ["rgb(255, 182, 46)", "rgb(255, 102, 128)"]);
		assert.notEqual(await paper("A1"), await paper("A2"));
		assert.equal(await h.count(`${CELL} *`), 0);
		await h.shot("marks");
	});
	it("carries a mark, selects it and opens it, as any card", async () => {
		const { x } = await w.agent("A3");
		const at = await h.at(card("A3"));
		await h.drag(at, [{ x: at.x, y: at.y + 60 }]);
		await w.settled("agents", (all) => all.some(({ name, y }) => name === "A3" && y > 300));
		assert.equal((await w.agent("A3")).x, x);
		assert.equal(await h.js(`document.querySelector(${JSON.stringify(SELECTED)}).dataset.kurowireName`), "A3");
		await h.gridKey("z", { meta: true });
		await w.settled("agents", (all) => all.every(({ y }) => y === 0));
		await h.twice(card("A4"));
		await h.there(LARGE);
		await h.key("Escape");
		await h.gone(LARGE);
	});
	it("comes to each by Tab, which selects it, and the view goes along", async () => {
		await h.gridKey("Escape");
		await h.gridKey("0");
		await nap(600);
		await h.js("document.querySelector('[data-kurowire-stage]').focus()");
		await h.away(card("A1"), "glance");
		await h.js("document.querySelector('[data-kurowire-stage]').focus()");
		const seen: string[] = [];
		for (let presses = 0; presses < 20 && !seen.includes("A12"); presses++) {
			await h.key("Tab");
			await nap(60);
			seen.push(await h.js<string>("document.activeElement?.dataset.kurowireName ?? ''"));
		}
		assert.deepEqual(
			seen.filter((name) => name !== ""),
			NAMES,
		);
		await h.see(`document.querySelector(${JSON.stringify(SELECTED)})?.dataset.kurowireName === "A12"`);
		await nap(600);
		const { left, right } = await h.box(card("A12"));
		const stage = await h.box("[data-kurowire-stage]");
		assert.ok(left > stage.left && right < stage.right, `A12 is at ${left} to ${right}`);
		// And the grid's own keys go on from there.
		await h.key("Enter");
		await h.see(`document.activeElement?.closest("[data-kurowire-card]")?.dataset.kurowireName === "A12"`);
	});
	it("wrote no error to the page", () => noErrors(h));
});
