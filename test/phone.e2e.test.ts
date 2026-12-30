// The grid on a phone: a map, and a card is a place one steps into. Runs with the browser tests:
// PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { type Hands, noErrors, type Point } from "./hands.ts";
import type { World } from "./kit.ts";

const onMap = (name: string) => `[data-kurowire-stage] [data-kurowire-name="${name}"]`;
/** The page one is on, inside. */
const HERE = "[data-kurowire-page]:not([inert])";
const FIELD = `${HERE} [data-way]:not([data-behind]) [data-composer-field] [contenteditable]`;
const BAR = "[data-kurowire-bar]";
const NAME = `${BAR} [data-place="0"] strong`;
const BACK = `${BAR} [data-kurowire-back]`;
/** As long as a page grows, and a little. */
const GROWS = 420;

describe("the grid on a phone", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const middle = async (what: string): Promise<Point> => {
		const { left, top, width, height } = await h.box(what);
		return { x: left + width / 2, y: top + height / 2 };
	};
	const tap = async (what: string) => h.tap(await h.at(what));
	const enters = async (name: string) => {
		await tap(onMap(name));
		await h.says(NAME, name);
		await nap(GROWS);
	};
	const leaves = async () => {
		await tap(BACK);
		await h.gone("[data-kurowire-page]");
	};
	const address = () => h.js<string>("location.pathname");

	before(async () => {
		d = await desk({ phone: true });
		({ h, w } = d);
		const ann = await w.add("Ann", ["All of it is built."], { x: 0, y: 0 });
		await w.tell(ann, "Build it");
		await w.heard(ann, /built/u);
		await w.add("Bob", ["Read it twice."], { x: 520, y: 0 });
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", text: "# Plan\n\nFirst this.", x: 0, y: 600 }, ctx));
		await h.there(onMap("Plan"));
		await nap(300);
	});
	beforeEach(async () => {
		await h.fingers("touchEnd").catch(() => undefined);
		if (await h.has(HERE)) {
			await leaves();
		}
	});
	after(() => d?.close());

	it("shows the sector as a map, with its name in Pi's bar and one line for the thumb", async () => {
		await h.there(`${BAR} [data-kurowire-sector-name]`);
		await h.there("[data-kurowire-thumb]");
		assert.equal(await h.has("[data-kurowire-rail]"), false, "the sectors at the side");
		const [ann, bob] = [await h.box(onMap("Ann")), await h.box(onMap("Bob"))];
		assert.ok(ann.left >= 0 && bob.right <= 390, JSON.stringify([ann, bob]));
		await h.shot("phone-map");
		await noErrors(h);
	});
	it("steps into a card by a tap, says so in the address, and is there again once the page is loaded anew", async () => {
		const map = await address();
		await enters("Ann");
		assert.notEqual(await address(), map);
		await h.says(HERE, "All of it is built.");
		await h.shot("phone-inside");
		await h.page.open(await address());
		await h.says(NAME, "Ann");
		await h.says(HERE, "All of it is built.");
		await leaves();
		await h.there(`${BAR} [data-kurowire-sector-name]`);
		assert.equal(await address(), map);
	});
	it("writes to who is inside, and goes on with it after a look at the next", async () => {
		await enters("Bob");
		await tap(FIELD);
		await h.write("Read it, please");
		const { left, width, top } = await h.box(HERE);
		const from = { x: left + width - 40, y: top + 200 };
		await h.swipe({ x: 60, y: from.y }, { x: 280 }, 14, true);
		await h.says(NAME, "Ann");
		await h.swipe(from, { x: -280 }, 14, true);
		await h.says(NAME, "Bob");
		await h.says(FIELD, "Read it, please");
		await tap(`${HERE} [data-way]:not([data-behind]) button[type="submit"]`);
		await h.says(HERE, "Read it twice.");
		await h.shot("phone-written");
		await noErrors(h);
	});
	it("goes back to the map by the phone's own way, wherever one swiped", async () => {
		await enters("Ann");
		await h.swipe({ x: 330, y: 400 }, { x: -280 }, 14, true);
		await h.says(NAME, "Bob");
		await nap(400);
		await h.js("history.back()");
		await h.gone("[data-kurowire-page]");
		await h.there(`${BAR} [data-kurowire-sector-name]`);
		await noErrors(h);
	});
	it("moves the map by one finger, and opens nothing by that", async () => {
		const was = await middle(onMap("Ann"));
		await h.swipe({ x: 200, y: 560 }, { x: 40, y: -120 }, 10);
		await nap(120);
		await h.fingers("touchEnd");
		await nap(500);
		const now = await middle(onMap("Ann"));
		assert.ok(now.x > was.x + 20 && now.y < was.y - 80, JSON.stringify([was, now]));
		assert.equal(await h.has(HERE), false);
	});
});
