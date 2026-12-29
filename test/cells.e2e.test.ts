// The rows of a cell with everything in them, from narrow to wide: nothing lies over anything, and a name is cut last.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { CELL, card, member } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, type World } from "./kit.ts";
import { laps } from "./laps.ts";
import { sorted } from "./lists.ts";
import "./proof.ts";

/** How wide the list of a cell is tried, in pixels. */
const WIDTHS = [240, 270, 300, 337, 400, 480];
const LONG = "Isolde Montgomery";
const CREW = [
	["Mira", "Director and script"],
	[LONG, "Editor of everything that is cut"],
	["Io", "3D"],
] as const;
/** Later than it is, so that a step counts as long. */
const LATER = 424_000;

describe("the rows of a cell", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;

	before(async () => {
		d = await desk({ models: { "claude-demo": "Claude Demo" } });
		({ h, w } = d);
		const { id: cell } = await w.as(({ edit }, ctx) =>
			edit.makeCell({ name: "Film crew", members: [], x: 0, y: 0 }, ctx),
		);
		const leaves = call("bash", { command: "nohup sleep 301 >/dev/null 2>&1 &" });
		for (const [name, role] of CREW) {
			const says = [leaves, call("bash", { command: "sleep 300" }), "ok"];
			const id = await w.add(name, says, { cell, role }, "claude-demo");
			await w.tell(id, "Cut the second act to forty seconds, and keep the joke about the lamp");
		}
		const lone = await w.add("Bartholomew Winterbottom", [call("bash", { command: "sleep 300" }), "ok"], {
			x: 900,
			y: 0,
			role: "Keeper of the longest role there is",
		});
		await w.tell(lone, "Look after the rest");
		await w.as(({ edit }, ctx) => edit.place({ boxes: [{ id: lone, x: 900, y: 0, w: 365, h: 420 }] }, ctx));
		await w.settled("runs", (all) => all.length === CREW.length);
		await h.page.browser.call("Page.addScriptToEvaluateOnNewDocument", {
			source: `(() => { const now = Date.now; Date.now = () => now() + ${LATER}; })()`,
		});
		await h.page.browser.reload();
		await h.says(`${CELL} ${member("Mira")}`, "step 7m");
		await h.there(`${CELL} ${member("Io")} [data-kurowire-run="1"]`);
		await h.gridKey("0");
		await h.wheel(await h.bare(), { right: -200 });
		await nap(300);
	});
	after(async () => {
		const ids = (await w.settled("runs")).map(({ id }) => id);
		await w.as(({ edit }, ctx) => edit.stopRuns({ ids }, ctx));
		await d?.close();
	});

	/** Makes the list of the cell `wide`. */
	const widen = (wide: number) =>
		h.js(`(() => {
			const cell = document.querySelector("${CELL}");
			cell.style.width = "${wide + 3}px";
			cell.querySelector("ul").parentElement.style.inlineSize = "${wide}px";
		})()`);
	/** What is seen of the first line of `name`'s row, and whether the name is whole. */
	const line = (name: string) =>
		h.js<{ whole: boolean; seen: string[] }>(`(() => {
			const row = document.querySelector('${member(name)}');
			const name = row.querySelector("strong");
			const seen = [...row.querySelectorAll("[data-yields]")].filter((one) => {
				const [box, inside] = [one.getBoundingClientRect(), one.firstElementChild?.getBoundingClientRect()];
				return inside !== undefined && inside.width > 0 && inside.top < box.bottom - 2;
			});
			return { whole: name.scrollWidth <= name.clientWidth, seen: seen.map((one) => one.dataset.yields) };
		})()`);

	const lieOverNothing = async (look: string) => {
		const order = ["last", "third", "second", "first"];
		for (const wide of WIDTHS) {
			await widen(wide);
			for (const [name] of CREW) {
				await h.hover(await h.bare());
				await nap(250);
				const rest = await h.box(`${member(name)} [data-kurowire-time]`);
				assert.deepEqual(await laps(h, member(name)), [], `${name} at ${wide}`);
				const { whole, seen } = await line(name);
				assert.ok(whole || seen.length === 0, `${name} is cut at ${wide} beside ${seen}`);
				assert.deepEqual(
					sorted(seen),
					sorted(order.slice(0, seen.length)),
					`${name} at ${wide}: the wrong one went`,
				);
				await h.hover(await h.at(`${member(name)} button`));
				await nap(250);
				assert.deepEqual(await laps(h, member(name)), [], `${name} at ${wide}, pointed at`);
				assert.deepEqual(await h.box(`${member(name)} [data-kurowire-time]`), rest, "it moved");
			}
			assert.deepEqual(await laps(h, "[data-kurowire-cell-foot]"), [], `the foot at ${wide}`);
		}
		await widen(240);
		await h.shot(`rows-narrow-${look}`);
		assert.ok((await line("Io")).seen.length > (await line(LONG)).seen.length);
		await widen(337);
	};
	it("lie over nothing at any width, pointed at or not, and the name is cut last", () => lieOverNothing("pi"));
	it("do so in neon, whose letters are wider", async () => {
		await h.gridKey("n", { shift: true });
		await nap(400);
		await lieOverNothing("neon");
		await h.gridKey("n", { shift: true });
		await nap(400);
	});
	it("say all of it beside them after a moment, over no neighbour", async () => {
		await h.hover(await h.at(`${member(LONG)} button`));
		const about = `js:[...document.querySelectorAll("[data-kurowire-look]")].find((one) => one.textContent.includes("In the background: sleep 301"))`;
		await nap(300);
		assert.equal(await h.has(about), false, "it came at once");
		await h.there(about);
		await nap(300);
		const [tip, cell] = [await h.box(about), await h.box(CELL)];
		assert.ok(tip.right <= cell.left || tip.left >= cell.right, "it lies over the rows");
		await h.shot("row-about");
	});
	it("have a relative in a card's head: its name is whole before a word on how it does", async () => {
		const head = `${card("Bartholomew Winterbottom")} header`;
		await h.wheel(await h.bare(), { right: 500 });
		await nap(300);
		await h.shot("card-head");
		assert.deepEqual(await laps(h, head), []);
		assert.ok(
			await h.js(
				`(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth)(document.querySelector('${head} strong'))`,
			),
		);
		assert.ok(await h.has(`${head} [data-kurowire-pill="Running"]`));
	});
	it("wrote no error to the page", () => noErrors(h));
});
