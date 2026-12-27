// What shows where one points, or moves with the keys: it lies over nothing. By the boxes of all that is seen.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { CELL, card, member } from "./elements.ts";
import type { Hands } from "./hands.ts";
import { call, type World } from "./kit.ts";
import "./proof.ts";

const FOOT = "[data-kurowire-cell-foot]";
const TOOLS = ["add", "notes", "write"].map((name) => `[data-kurowire-cell-${name}]`);
const SECTOR = 'li:has([data-kurowire-show-sector^="A sector"])';
const GOAL = "Learn how it works inside out, and make a film of it that nobody has seen before";
const LONG = "Bloodshot: what it can do, and what it can't";

/** Which words, signs and buttons seen in `inside` lie over each other, or end outside of it. */
const laps = (h: Hands, inside: string) =>
	h.js<string[]>(`(() => {
		const root = document.querySelector(${JSON.stringify(inside)});
		const says = (one) => [...one.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim() !== "");
		// A face is two drawings, one over the other.
		const seen = [...root.querySelectorAll("*")].filter((one) =>
			(says(one) || one.matches("svg, [data-kurowire-pill]")) && one.closest("svg *, [data-kurowire-mood], [data-kurowire-port]") === null &&
			one.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
		const boxOf = (one) => {
			let { left, top, right, bottom } = one.getBoundingClientRect();
			for (let up = one.parentElement; up !== null && root.contains(up); up = up.parentElement) {
				if (getComputedStyle(up).overflow !== "visible") {
					const cut = up.getBoundingClientRect();
					[left, top] = [Math.max(left, cut.left), Math.max(top, cut.top)];
					[right, bottom] = [Math.min(right, cut.right), Math.min(bottom, cut.bottom)];
				}
			}
			return { left, top, right, bottom };
		};
		const nameOf = (one) => (one.textContent.trim() || one.closest("[aria-label], [title]")?.getAttribute("aria-label") || one.localName).slice(0, 40);
		const all = seen.map((one) => ({ one, box: boxOf(one) })).filter(({ box }) => box.right > box.left && box.bottom > box.top);
		if (all.length < 2) return ["nothing is seen"];
		const edge = root.getBoundingClientRect();
		return all.flatMap(({ one, box }, at) => [
			...(box.right > edge.right + 0.5 || box.left < edge.left - 0.5 ? [nameOf(one) + " ends outside"] : []),
			...all.slice(at + 1)
				.filter(({ one: other }) => !one.contains(other) && !other.contains(one))
				.filter(({ box: other }) =>
					Math.min(box.right, other.right) - Math.max(box.left, other.left) > 0.5 &&
					Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 0.5)
				.map(({ one: other }) => nameOf(one) + " and " + nameOf(other)),
		]);
	})()`);

/** A cell that has everything, a card, two notes and a sector. */
async function fill({ h, w }: Desk): Promise<void> {
	const boss = await w.add("Boss", ["ok"], { x: -480, y: 0, operator: true });
	const { id: cell } = await w.as(({ edit }, ctx) =>
		edit.makeCell({ name: "Film crew", members: [], x: 0, y: 0, goal: GOAL, spawner: boss }, ctx),
	);
	for (const [name, role] of [
		["Lumen", "3D and light"],
		["Fenn", "Motion and type"],
	] as const) {
		const id = await w.add(name, [call("bash", { command: "sleep 100" }), "ok"], { cell, role });
		await w.tell(id, "Your idea, then close your studio and say that you did");
	}
	const text =
		"A first line that is long enough to reach the other side of the note, and goes on below it for a while.";
	for (const [n, name] of [LONG, "Rules", "Log"].entries()) {
		const note = await w.as(({ edit }, ctx) => edit.addNote({ name, text, x: 480, y: n * 480 }, ctx));
		await w.as(({ edit }, ctx) => edit.link({ a: note.id, b: cell }, ctx));
	}
	await w.as(({ edit }, ctx) => edit.openSector({ name: "A sector with quite a long name", kind: "shared" }, ctx));
	await h.there(`${CELL} ${member("Fenn")}`);
	await h.says(`${FOOT} [data-kurowire-cell-more]`, "+2");
}
/** Has the foot say `words` before the time: a scripted model costs nothing. */
const costs = (h: Hands, words: string) =>
	h.js(`(() => {
		const spent = document.querySelector('${FOOT}').firstElementChild;
		window.cost ??= spent.insertBefore(document.createTextNode(""), spent.firstChild);
		window.cost.data = ${JSON.stringify(words)};
	})()`);

describe("what shows where one points", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	/** Points at `what`, and waits until all that comes with it is there. */
	const pointAt = async (what: string) => {
		await h.hover(await h.at(what));
		await nap(350);
	};

	describe("with a mouse", () => {
		before(async () => {
			d = await desk();
			({ h, w } = d);
			await fill(d);
		});
		beforeEach(() => h.calm());
		after(() => d?.close());

		it("leaves the foot of a cell as it is: what can be given to it has a place of its own", async () => {
			const boxes = () => Promise.all(TOOLS.map((tool) => h.box(tool)));
			for (const cost of ["", "$73.82 · ", "$12,345.67 · 123h "]) {
				await costs(h, cost);
				await h.hover(await h.bare());
				await nap(350);
				const rest = await boxes();
				assert.deepEqual(await laps(h, FOOT), [], `at rest, ${cost}`);
				await pointAt(FOOT);
				assert.deepEqual(await laps(h, FOOT), [], `pointed at, ${cost}`);
				assert.deepEqual(await boxes(), rest, "they moved");
			}
			await costs(h, "$73.82 · ");
			for (const theme of ["dark", "light"]) {
				await h.page.browser.call("Emulation.setEmulatedMedia", {
					features: [{ name: "prefers-color-scheme", value: theme }],
				});
				await pointAt(FOOT);
				await h.shot(`pointed-${theme}`);
				await h.hover(await h.bare());
				await nap(350);
				await h.shot(`rest-${theme}`);
			}
		});
		it("does so with one of the cell read beside it, and with no notes", async () => {
			await h.click(`${CELL} ${member("Fenn")} button`);
			await h.there("[data-kurowire-reader]");
			await pointAt(FOOT);
			assert.deepEqual(await laps(h, FOOT), []);
			await h.click("[data-kurowire-reader-close]");
			const links = await w.settled("links");
			const notes = new Set((await w.settled("pins")).map(({ id }) => id));
			const own = links.filter(({ a, b }) => notes.has(a) || notes.has(b));
			await w.as(async ({ edit }, ctx) => {
				for (const { a, b } of own) {
					await edit.unlink({ a, b }, ctx);
				}
			});
			await h.gone(`${FOOT} [data-kurowire-cell-note]`);
			await pointAt(FOOT);
			assert.deepEqual(await laps(h, FOOT), []);
			await w.as(async ({ edit }, ctx) => {
				for (const { a, b } of own) {
					await edit.link({ a, b }, ctx);
				}
			});
			await h.says(`${FOOT} [data-kurowire-cell-more]`, "+2");
		});
		it("covers nothing in a cell's head and rows, nor on a card, open and collapsed, nor in the list of sectors", async () => {
			const parts = [
				`${CELL} header`,
				`${CELL} ${member("Fenn")}`,
				`${CELL} ${member("Lumen")}`,
				card("Boss"),
				SECTOR,
			];
			for (const part of parts) {
				await pointAt(part);
				assert.deepEqual(await laps(h, part), [], part);
			}
			await h.gridKey("c", { shift: true });
			await h.there(`${card("Boss")}[data-collapsed]`);
			await pointAt(card("Boss"));
			assert.deepEqual(await laps(h, card("Boss")), []);
			await h.gridKey("c", { shift: true });
		});
		it("reaches all of a cell's foot by the keys", async () => {
			await h.js(`document.querySelector('${FOOT} [data-kurowire-cell-note]').focus()`);
			for (const next of ["[data-kurowire-cell-more]", ...TOOLS]) {
				await h.key("Tab");
				assert.ok(await h.js(`document.activeElement.matches('${next}')`), next);
				assert.deepEqual(await laps(h, FOOT), []);
			}
		});
		it("does all that in neon, too", async () => {
			await h.gridKey("n", { shift: true });
			await pointAt(FOOT);
			assert.deepEqual(await laps(h, FOOT), []);
			await h.shot("pointed-neon");
			await h.hover(await h.bare());
			await nap(350);
			await h.shot("rest-neon");
			await h.gridKey("n", { shift: true });
		});
	});

	describe("by touch", () => {
		before(async () => {
			d = await desk({ phone: true });
			({ h, w } = d);
			await fill(d);
			// Shown whole, a phone shows it from afar.
			await h.calm();
			await h.click(CELL);
			await h.there(`${CELL}[data-selected]`);
			await h.gridKey("@", { shift: true });
			await h.at(`${CELL} ${member("Fenn")} button`);
		});
		after(() => d?.close());

		it("covers nothing in a cell and its rows, selected or not", async () => {
			const row = `${CELL} ${member("Fenn")}`;
			assert.deepEqual(await laps(h, FOOT), []);
			assert.deepEqual(await laps(h, row), []);
			await h.click(`${row} button`);
			await h.there(`${row}[data-selected]`);
			await nap(350);
			assert.deepEqual(await laps(h, row), []);
			assert.deepEqual(await laps(h, `${CELL} header`), []);
			assert.deepEqual(await laps(h, FOOT), []);
			await h.shot("touch-cell");
		});
	});
});
