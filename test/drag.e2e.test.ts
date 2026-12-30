// What one drags sticks to the pointer: it is carried along by itself, and all else on the grid stays as it is drawn. Runs
// with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test. How far behind it is: `verify speed drag`.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { CELL, card, head, NOTE, SELECTED } from "./elements.ts";
import { type Hands, noErrors, type Point } from "./hands.ts";
import type { World } from "./kit.ts";

describe("what one drags", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	/** What is told of a mouse between two pictures, twelve moves of it: how often `what` was put somewhere, and where it is. */
	const told = (what: string, from: Point) =>
		h.js<{ times: number; by: Point }>(`(async () => {
			const item = document.querySelector(${JSON.stringify(what)});
			const stage = document.querySelector("[data-kurowire-stage]");
			const at = () => item.getBoundingClientRect();
			const was = at();
			let times = 0;
			const seen = new MutationObserver((all) => { times += all.filter((one) => one.attributeName === "style").length; });
			seen.observe(item, { attributes: true });
			for (let n = 1; n <= 12; n++) {
				stage.dispatchEvent(new PointerEvent("pointermove", {
					bubbles: true, pointerId: 1, buttons: 1, altKey: true, clientX: ${from.x} + n * 5, clientY: ${from.y} + n * 3,
				}));
			}
			await new Promise(requestAnimationFrame);
			await new Promise(requestAnimationFrame);
			seen.disconnect();
			return { times, by: { x: at().x - was.x, y: at().y - was.y } };
		})()`);
	/** Takes `what` by `by` and moves it a little, with Alt: it lines up with nothing. Where the pointer is then. */
	const take = async (by: string): Promise<Point> => {
		const from = await h.at(by);
		const to = { x: from.x + 30, y: from.y + 12 };
		await h.hover(from);
		await h.grab(from);
		await h.carry(from, to);
		return to;
	};

	before(async () => {
		d = await desk();
		({ h, w } = d);
		const boss = await w.add("Boss", ["ok"], { x: 0, y: 0, operator: true });
		await w.add("Ann", ["ok"], { x: 560, y: 0, linkTo: [boss] });
		await w.add("Bob", ["ok"], { x: 1120, y: 0, linkTo: [boss] });
		await w.as(async ({ edit }, ctx) => {
			const { id } = await edit.makeCell({ name: "Pair", members: [], x: 0, y: 620, spawner: boss }, ctx);
			await edit.addAgent({ name: "Cy", cell: id }, ctx);
			await edit.addNote({ name: "Plan", text: "# Plan", x: 560, y: 620 }, ctx);
		});
		await h.there(NOTE);
		await h.fit();
	});
	after(() => d.close());

	it("goes to where the pointer went last, once for a picture, however often the browser tells of it", async () => {
		const things = [
			["a card", card("Ann"), head("Ann")],
			["an operator with its uplinks", card("Boss"), head("Boss")],
			["a cell", CELL, `${CELL} header`],
			["a note", NOTE, `${NOTE} header strong`],
		] as const;
		for (const [name, item, by] of things) {
			const at = await take(by);
			await told(item, at);
			const { times, by: went } = await told(item, { x: at.x + 60, y: at.y + 36 });
			assert.equal(times, 1, `${name} was put somewhere ${times} times for one picture`);
			assert.ok(Math.hypot(went.x - 60, went.y - 36) < 2, `${name} went ${JSON.stringify(went)}`);
			await h.key("Escape");
			await h.drop(at);
		}
	});
	it("is a picture of its own while it is carried, with all that goes along, and no longer than that", async () => {
		await h.select("Ann", "Bob");
		const at = await take(head("Ann"));
		assert.equal(await h.count(`${SELECTED}[data-lifted]`), 2);
		assert.equal(await h.count("[data-lifted]"), 2, "nothing else is");
		await h.drop(at);
		await h.gone("[data-lifted]");
	});
	it("ends where it was let go, though no picture was made since the last move", async () => {
		const at = await take(head("Bob"));
		const { x } = await w.agent("Bob");
		// In one go: the move, and the button let go of before anything is drawn.
		await h.js(`(() => {
			const stage = document.querySelector("[data-kurowire-stage]");
			const say = (type) => stage.dispatchEvent(new PointerEvent(type, {
				bubbles: true, pointerId: 1, button: type === "pointerup" ? 0 : -1, clientX: ${at.x} + 200, clientY: ${at.y},
			}));
			say("pointermove");
			say("pointerup");
		})()`);
		await h.drop({ x: at.x + 200, y: at.y });
		const { zoom } = await h.js<{ zoom: number }>(
			`({ zoom: new DOMMatrix(getComputedStyle(document.querySelector("[data-kurowire-stage] > div")).transform).a })`,
		);
		await w.settled("agents", (all) => all.some((one) => one.name === "Bob" && one.x > x + 150 / zoom));
	});
	it("keeps to the card what that wears by how its agent does: its conversation isn't styled anew with it", async () => {
		/** What the card and its corners wear, and all that is in it. */
		const worn = () =>
			h.js<{ shine: string; corner: string; inside: string[] }>(`(() => {
				const card = document.querySelector(${JSON.stringify(card("Ann"))});
				const of = (element, name, pseudo) => getComputedStyle(element, pseudo).getPropertyValue(name);
				return {
					shine: of(card, "--shine"),
					corner: of(card, "--sight", "::before"),
					inside: [card, ...card.querySelectorAll("*")].flatMap((each) =>
						each === card ? [of(each, "--sight")] : [of(each, "--sight"), of(each, "--shine")]),
				};
			})()`);
		await h.gridKey("Escape");
		const rests = await worn();
		await h.select("Ann");
		const selected = await worn();
		assert.ok(
			rests.shine !== "" && selected.corner !== "" && selected.corner !== rests.corner,
			JSON.stringify(rests),
		);
		assert.deepEqual([...new Set([...rests.inside, ...selected.inside])], [""], "handed down to what is in the card");
	});
	it("wrote no error to the page", () => noErrors(h));
});
