// What a phone shows the first time: what the fingers can do. Runs with the browser tests:
// PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { type Hands, noErrors } from "./hands.ts";

const onMap = (name: string) => `[data-kurowire-stage] [data-kurowire-name="${name}"]`;
const HINT = "[data-kurowire-hint]";
const NAME = '[data-kurowire-bar] [data-place="0"] strong';
/** Longer than it takes until a hint comes where nobody touches anything. */
const LATE = 4000;

describe("the hints of a phone", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	/** Whether finger `n` of light is down, the first or the second. */
	const isDown = (n: number) => `Number(document.querySelectorAll('${HINT} i')[${n}]?.style.opacity) > 0.9`;

	before(async () => {
		d = await desk({ phone: true, hints: true });
		({ h } = d);
		await d.w.add("Ann", ["Here."], { x: 0, y: 0 });
		await d.w.add("Bob", ["Here."], { x: 520, y: 0 });
		await h.there(onMap("Bob"));
	});
	after(() => d?.close());

	it("shows one finger for a swipe, though the two of the hint before were broken off, and none of it again", async () => {
		await h.there('[data-kurowire-hint="move"]');
		await h.see(isDown(1));
		await h.tap(await h.at(onMap("Ann")));
		await h.says(NAME, "Ann");
		await h.there('[data-kurowire-hint="swipe"]');
		await h.says(HINT, "Swipe: Bob is next");
		await h.see(isDown(0));
		assert.equal(await h.js(isDown(1)), false, "the second finger");
		await h.shot("phone-hint-swipe");
		await h.swipe({ x: 320, y: 500 }, { x: -260 }, 10, true);
		await h.says(NAME, "Bob");
		await h.gone(HINT);
		await h.swipe({ x: 60, y: 500 }, { x: 260 }, 10, true);
		await h.says(NAME, "Ann");
		await nap(LATE);
		assert.equal(await h.has(HINT), false, "one who swiped is told again");
		await noErrors(h);
	});
});
