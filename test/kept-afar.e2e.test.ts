// What one has typed into a widget and not sent yet is there still after a look from afar: a widget is a page of its own, and
// loaded anew it begins with nothing. So is a name one is writing. Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { type ThingId, until, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { CELL, card, found } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import type { World } from "./kit.ts";

/** A field above, and below it a button that has Pi keep what is in it. How often is counted there: the page may be a new one. */
const FORM = `<style>body { margin: 0 } input, button { position: fixed; inset: 0 0 50%; box-sizing: border-box; width: 100% } button { inset: 50% 0 0 }</style>
<input><button>Save</button>
<script type="module">
	document.querySelector("button").onclick = () => pi.state.change((draft) => {
		draft.times = (draft.times ?? 0) + 1;
		draft.said = document.querySelector("input").value;
	});
</script>`;
const GROUP = "[data-kurowire-group]";

describe("what one has typed into a widget", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const made = new Map<string, ThingId>();
	const widget = async (name: string, x: number) => {
		const { thing } = await w.asServer(async (ctx) => {
			const by = { kind: "person", person: w.owner.person } as const;
			const input = { html: FORM };
			return makeThing(await ctx.get(Things, {}), WidgetKind, { workspace: w.home, name, input, by }, ctx);
		});
		made.set(name, thing);
		const pin = { thing, kind: WidgetKind.name, name, sector: "core", x, y: 0, w: 420, h: 420 };
		await w.as(({ edit }, ctx) => edit.pin(pin, ctx));
	};
	before(async () => {
		d = await desk();
		({ h, w } = d);
		await widget("Alone", 0);
		await widget("Grouped", 700);
		const { id } = await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", text: "# Plan", x: 700, y: 560 }, ctx));
		const pin = sure((await w.settled("pins")).find(({ name }) => name === "Grouped"));
		await w.as(({ edit }, ctx) => edit.groupNotes({ notes: [pin.id, id], name: "Work", x: 700, y: 0 }, ctx));
		await h.there(`${GROUP} iframe`);
	});
	after(() => d?.close());

	/** What widget `name` had in its field as it was told to keep that for the `times`th time. */
	const said = (name: string, times: number) =>
		w.as(async (_grid, ctx) => {
			const at = { workspace: w.home as WorkspaceId, thing: sure(made.get(name)) as never };
			const { widgetState } = sure(withTicks(await ctx.get(WidgetKind.contract, at), "read"));
			const { value } = await until(
				widgetState,
				(state) => (state.value as { times?: number }).times === times,
				ctx,
			);
			return (value as { said?: string }).said;
		});
	/** Presses the upper or the lower half of the widget in `frame`. */
	const press = async (frame: string, part: 0.25 | 0.75) => {
		const { left, top, width, height } = await h.box(frame);
		await h.point({ x: left + width / 2, y: top + height * part });
		await nap(150);
	};
	const goesFar = async (
		what: string,
		frame: string,
		name: string,
		levels: readonly ("glance" | "name" | "mark")[],
	) => {
		await h.fit();
		await h.there(frame);
		await nap(800);
		await press(frame, 0.25);
		await h.write("Half a thought");
		await press(frame, 0.75);
		assert.equal(await said(name, 1), "Half a thought", "it can't be typed into: this proves nothing");
		const isSeen = `${found(frame)}?.checkVisibility({ visibilityProperty: true }) === true`;
		for (const level of levels) {
			await h.away(what, level);
			await nap(300);
			assert.equal(await h.js(isSeen), false, `it is seen through a ${level}`);
		}
		await h.fit();
		await h.see(isSeen);
		// And out of sight.
		await h.wheel(await h.bare(), { right: 6000 });
		await nap(700);
		assert.equal(await h.js(`${found(frame)} !== null`), true, "it is gone out of sight");
		await h.fit();
		await h.see(isSeen);
		await nap(500);
		await press(frame, 0.75);
		assert.equal(await said(name, 2), "Half a thought", "it was loaded anew");
	};

	it("is there after a look from afar", () =>
		goesFar(card("Alone"), `${card("Alone")} iframe`, "Alone", ["glance", "name", "mark"]));
	// It is so wide that it says its name from furthest away.
	it("is there in a group too", () => goesFar(GROUP, `${GROUP} iframe`, "Grouped", ["glance", "name"]));
	it("wrote no error to the page", () => noErrors(h));
});

describe("a name one is writing", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	before(async () => {
		d = await desk();
		({ h, w } = d);
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Pair", members: [], x: 0, y: 0 }, ctx));
		await h.there(CELL);
		await nap(500);
	});
	after(() => d?.close());

	it("is kept as one zooms out, where there is no field for it", async () => {
		await h.twice(`${CELL} header button`);
		await h.there(`${CELL} input:focus`);
		await h.js("document.activeElement.select()");
		await h.write("Crew");
		const at = await h.bare();
		for (let n = 0; n < 14; n++) {
			await h.wheel(at, { down: 10 }, { ctrl: true });
		}
		await h.there(`${CELL}[data-far]`);
		await nap(500);
		assert.deepEqual(
			(await w.settled("cells")).map(({ name }) => name),
			["Crew"],
		);
	});
	it("wrote no error to the page", () => noErrors(h));
});
