// The view moves over what is on the grid, and nothing there is told: neither how far away one is, nor that a pan goes on.
// What is told to a card is handed down to its whole conversation, and the browser styles all of that anew. Runs with the
// browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test. How long a picture takes: `verify speed`.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { card, SELECTED, STAGE, TALK, text } from "./elements.ts";
import { type Hands, noErrors, type Point } from "./hands.ts";
import type { World } from "./kit.ts";
import { named } from "./lists.ts";

const LONG = Array.from({ length: 60 }, (_, n) => `Line ${n}.`).join("\n\n");
const BUTTON = `<button style="position:fixed;inset:0;width:100%" onclick="this.textContent='Pressed'">Roll</button>`;
/** What a pan goes over: a conversation, a note, a board and a widget. */
const OVER = {
	Ann: TALK,
	Long: "[data-markdown-documents-view]",
	Sketch: "[data-canvas-surface]",
	Dice: "iframe",
} as const;

describe("the view, moved over what is on the grid", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const zoom = async () => Number(/scale\((?<by>[\d.]+)/u.exec(await h.view())?.groups?.by);
	/** What is there for a pointer at `at`: which card it is on, whether that shows it, and whether one of its own takes it. */
	const under = (at: Point, name: string, what: string) =>
		h.js<{ takes: string; pointed: boolean; told: string }>(`(() => {
			const top = document.elementFromPoint(${at.x}, ${at.y});
			const card = document.querySelector('${card(name)}');
			return {
				takes: top === document.querySelector("${STAGE}") ? "the stage" : (top?.closest("[data-kurowire-name]")?.dataset.kurowireName ?? "nobody"),
				pointed: card.matches(":hover"),
				told: getComputedStyle(card.querySelector("${what}")).pointerEvents,
			};
		})()`);

	before(async () => {
		d = await desk();
		({ h, w } = d);
		const ann = await w.add("Ann", [LONG], { x: 0, y: 0 });
		await w.tell(ann, "Go");
		await w.heard(ann, /Line 59/u);
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Long", text: LONG, x: 520, y: 0 }, ctx));
		const by = { kind: "person", person: w.owner.person } as const;
		const made = await w.asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const at = { workspace: w.home as WorkspaceId, by };
			const dice = await makeThing(things, WidgetKind, { ...at, name: "Dice", input: { html: BUTTON } }, ctx);
			const sketch = await makeThing(things, BoardKind, { ...at, name: "Sketch", input: {} }, ctx);
			return { Dice: dice.thing, Sketch: sketch.thing };
		});
		await w.as(async ({ edit }, ctx) => {
			const at = { sector: "core", y: 620, w: 420, h: 420 };
			await edit.pin({ ...at, thing: made.Dice, kind: WidgetKind.name, name: "Dice", x: 0 }, ctx);
			await edit.pin({ ...at, thing: made.Sketch, kind: BoardKind.name, name: "Sketch", x: 520 }, ctx);
		});
		for (const [name, what] of Object.entries(OVER)) {
			await h.there(`${card(name)} ${what}`);
		}
		await h.there(text(`${card("Long")} *`, "Line 3"));
	});
	beforeEach(() => h.calm());
	after(() => d?.close());

	/** Selects card `name` and has it in the middle, as near as it goes. */
	const shown = async (name: string) => {
		await h.fit();
		await h.select(name);
		await h.gridKey("@", { shift: true });
		await nap(450);
	};
	/** Zooms out over Ann, and says who had it written on it on the way and as the view rests: the card, the letters it has from afar. */
	const zoomedOut = async () => {
		const told = () =>
			h.js<{ edge: number; letters: number; size: number; inside: string[]; talk: number; above: string }>(`(() => {
				const card = document.querySelector('${card("Ann")}');
				const of = (element) => getComputedStyle(element).getPropertyValue("--kurowire-unzoom");
				const all = [...card.querySelectorAll("*")];
				/** Its head, its rim, and the letters it has from afar. */
				const takers = all.filter((each) => each.style.getPropertyValue("--kurowire-unzoom") !== "");
				const letters = takers.find((each) => each.querySelector("[data-kurowire-port]") === null && each.closest("[data-kurowire-head]") === null);
				return {
					edge: Number(of(card)),
					letters: letters === undefined ? 0 : Number(of(letters)),
					size: letters === undefined ? 0 : parseFloat(getComputedStyle(letters).fontSize),
					inside: [...new Set(all.filter((each) => !takers.includes(each)).map(of))],
					talk: takers.filter((each) => each.querySelector("[data-row-key], [data-kurowire-rows]") !== null).length,
					above: ["${STAGE}", "${STAGE} > div"].map((each) => document.querySelector(each).style.cssText).join(" "),
				};
			})()`);
		const at = await h.at(card("Ann"));
		for (let n = 0; n < 4; n++) {
			await h.wheel(at, { down: 12 }, { ctrl: true });
		}
		const moving = await told();
		await nap(400);
		return { moving, rests: await told(), near: await zoom() };
	};
	it("tells how far away one is to a card's edge, and to nothing in the card", async () => {
		await shown("Ann");
		const { rests, near } = await zoomedOut();
		assert.ok(near > 0.5 && Math.abs(rests.edge * near - 1) < 0.04, `at ${near} its edge is told ${rests.edge}`);
		assert.deepEqual([rests.inside, rests.talk], [[""], 0], "handed down to what is in the card");
		assert.doesNotMatch(rests.above, /--/u);
	});
	it("tells it to the letters one sees from afar once the view rests, and not under way", async () => {
		const first = await zoomedOut();
		assert.equal(first.moving.letters, 0, "the letters came while the view still moved");
		assert.ok(first.near < 0.65 && first.rests.size * first.near > 9, `${first.rests.size} at ${first.near}`);
		const { moving, rests, near } = await zoomedOut();
		assert.equal(moving.letters, first.rests.letters, "they were laid out anew under way");
		assert.ok(Math.abs(rests.letters * near - 1) < 0.04, `at ${near} they are told ${rests.letters}`);
	});
	it("tells it under way only to who is in sight, and in few steps", async () => {
		const names = ["Ann", "Far off"];
		await shown("Ann");
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Far off", text: "x", x: 9000, y: 0 }, ctx));
		await h.there(card("Far off"));
		await nap(400);
		const told = await h.js<Record<string, number>>(`(async () => {
			const stage = document.querySelector("${STAGE}");
			const { left, top, width, height } = stage.getBoundingClientRect();
			const told = Object.fromEntries(${JSON.stringify(names)}.map((name) => [name, 0]));
			const all = Object.keys(told).map((name) => {
				const seen = new MutationObserver((changes) => { told[name] += changes.length; });
				seen.observe(document.querySelector('[data-kurowire-name="' + name + '"]'), { attributeFilter: ["style"] });
				return seen;
			});
			for (let n = 0; n < 10; n++) {
				const at = { clientX: left + width / 2, clientY: top + height / 2 };
				stage.dispatchEvent(new WheelEvent("wheel", { ...at, deltaY: 4, ctrlKey: true, cancelable: true, bubbles: true }));
			}
			await new Promise(requestAnimationFrame);
			for (const each of all) each.disconnect();
			return told;
		})()`);
		assert.equal(told["Far off"], 0, "one out of sight was told");
		assert.ok((told.Ann ?? 0) > 0 && (told.Ann ?? 0) <= 4, `one in sight was told ${told.Ann} times`);
		const far = named(await w.settled("pins"), "Far off");
		await w.as(({ edit }, ctx) => edit.remove({ ids: [far.id], archive: true }, ctx));
		await h.gone(card("Far off"));
	});
	it("is panned under a sheet: nothing on it is told or pointed at, nor pressed, and all is as before after it", async () => {
		const board = () => h.js<string>(`document.querySelector("[data-canvas-surface]").innerHTML`);
		for (const [name, what] of Object.entries(OVER)) {
			for (const [key, tool] of [
				["h", "the hand"],
				[" ", "Space"],
			] as const) {
				await shown(name);
				await h.calm();
				const at = await h.at(`${card(name)} ${what}`);
				const to = { x: at.x + 40, y: at.y + 24 };
				await h.hover(at);
				const [was, view, drawn] = [await under(at, name, what), await h.view(), await board()];
				assert.deepEqual([was.takes, was.pointed], [name, true], `${name} isn't under the pointer`);
				await h.focus(STAGE);
				await (key === " " ? h.hold(key) : h.gridKey(key));
				await h.grab(at);
				await h.carry(at, to);
				assert.deepEqual(
					await under(to, name, what),
					{ takes: "the stage", pointed: false, told: was.told },
					`${name}, by ${tool}`,
				);
				await h.drop(to);
				await (key === " " ? h.letGo(key) : h.gridKey("v"));
				await h.hover({ x: to.x + 1, y: to.y });
				assert.deepEqual(await under(to, name, what), was, `${name}, after ${tool}`);
				assert.notEqual(await h.view(), view, `${tool} didn't move the view over ${name}`);
				assert.equal(await h.count(SELECTED), 0, `${name} was pressed by ${tool}`);
				assert.equal(await board(), drawn, "something was drawn on the board");
				assert.equal(await h.js("document.activeElement?.tagName"), "DIV", `${name} took the keys`);
			}
		}
		// The first press is a widget's own again.
		await h.point(await h.at(`${card("Dice")} iframe`));
		await h.see(`document.activeElement?.tagName === "IFRAME"`);
	});
	it("leaves a widget as it is while one looks from afar: it would begin anew, without what one typed", async () => {
		const frame = `document.querySelector('${card("Dice")} iframe')`;
		await shown("Dice");
		// Each that is loaded is another element.
		await h.js(`(() => { ${frame}.isSame = true; })()`);
		for (const level of ["glance", "name", "mark"] as const) {
			await h.away(card("Dice"), level);
			await nap(300);
			assert.equal(await h.js(`${frame}?.isSame`), true, `it is gone as a ${level}`);
			assert.equal(
				await h.js(`${frame}.checkVisibility({ visibilityProperty: true })`),
				false,
				`seen as a ${level}`,
			);
		}
		await shown("Dice");
		assert.equal(await h.js(`${frame}?.isSame`), true, "it was loaded anew");
		await h.see(`${frame}.checkVisibility({ visibilityProperty: true })`);
	});
	it("wrote no error to the page", () => noErrors(sure(h)));
});
