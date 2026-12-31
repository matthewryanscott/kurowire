// A note carried by a finger on the grid as a desk has it: a tablet. A phone has its own (`phone.e2e.test.ts`). Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { card, SELECTED, STAGE } from "./elements.ts";
import { type Hands, noErrors, type Point } from "./hands.ts";
import type { World } from "./kit.ts";

/** Longer than a finger is held before it lifts something. */
const HELD = 480;
const GROUP = "[data-kurowire-group]";
const JOINS = "[data-kurowire-joins]";
const RING = "[data-kurowire-ring]";
const BACK = "[data-kurowire-group-back]";
const HELD_CARD = `${card("Draft")}[data-held]`;
/** More than a card shows, so that a finger on it could scroll; with a link in each line. */
const LONG = Array.from({ length: 30 }, (_, n) => `Words of line ${n}, and [a link](https://example.com/${n}).`).join(
	"\n\n",
);
const NOTES = { Plan: 0, Draft: 320, Far: 1500 };

describe("a note and a finger", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const lifts = () => h.fingers("touchEnd");
	const zoom = () =>
		h.js<number>(`new DOMMatrix(getComputedStyle(document.querySelector("${STAGE} > div")).transform).a`);
	/** Puts the notes where they were at first, and shows `what` in the middle, at `share` of its size. */
	const shows = async (what: string, share = 1) => {
		await h.gridKey("0");
		await nap(420);
		for (let tries = 0; tries < 14 && (await zoom()) > share * 1.08; tries++) {
			await h.gridKey("-");
			await nap(260);
		}
		await h.js(`(() => {
			const [stage, box] = ["${STAGE}", ${JSON.stringify(what)}].map((each) => document.querySelector(each));
			const [all, one] = [stage.getBoundingClientRect(), box.getBoundingClientRect()];
			const deltaX = one.left + one.width / 2 - all.left - all.width / 2;
			stage.dispatchEvent(new WheelEvent("wheel", { deltaX, deltaY: one.top - all.top - all.height * 0.5, cancelable: true }));
		})()`);
		await nap(600);
	};
	const goes = async (from: Point, to: Point, steps = 12) => {
		for (let step = 1; step <= steps; step++) {
			const part = step / steps;
			await h.fingers("touchMove", { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part });
			await nap(20);
		}
	};
	/** Where a finger goes that has Draft at `from`, to put it onto Plan. */
	const ontoPlan = async (from: Point) => {
		const [draft, plan] = [await h.box(card("Draft")), await h.box(card("Plan"))];
		return { x: from.x + plan.left - draft.left + 6, y: from.y + plan.top - draft.top + 10 };
	};
	const inDraft = async (across: number, down: number) => {
		const { left, top, width, height } = await h.box(card("Draft"));
		return { x: left + width * across, y: top + height * down };
	};
	const grouped = (notes: number) =>
		w.settled("groups", (groups) => (notes === 0 ? groups.length === 0 : groups[0]?.notes.length === notes));
	/** Holds Draft at `at`, carries it onto Plan and lets go. */
	const joins = async (at: Point, how: string) => {
		await h.fingers("touchStart", at);
		await nap(HELD);
		assert.equal(await h.count(HELD_CARD), 1, `not lifted ${how}`);
		assert.equal(await h.js("String(getSelection())"), "", `its text is selected ${how}`);
		await goes(at, await ontoPlan(at));
		await h.see(`document.querySelector("${JOINS}")?.textContent === "Group with Plan"`);
		await lifts();
		await grouped(2);
	};

	before(async () => {
		d = await desk({ tablet: true });
		({ h, w } = d);
	});
	beforeEach(async () => {
		// One that failed may have left a finger down.
		await lifts().catch(() => undefined);
		await h.key("Escape");
		await w.as(async ({ edit, read }, ctx) => {
			const ids = read.pins.value.map(({ id }) => id);
			if (ids.length > 0) {
				await edit.remove({ ids, archive: true }, ctx);
			}
			for (const [name, y] of Object.entries(NOTES)) {
				await edit.addNote({ name, text: `# ${name}\n\n${LONG}`, x: 0, y, w: 300, h: 260 }, ctx);
			}
		});
		await h.there(card("Draft"));
		await h.there(card("Plan"));
	});
	after(() => d?.close());

	const groupsAt = async (share: number) => {
		await shows(card("Draft"), share);
		await joins(await inDraft(0.62, 0.05), "at its head");
		await h.gridKey("z", { meta: true });
		await grouped(0);
		await h.there(card("Draft"));
		await shows(card("Draft"), share);
		await joins(await inDraft(0.8, 0.6), "on its text");
	};
	it("groups a note held at its head or on its text, at 100%", () => groupsAt(1));
	it("groups a note held at its head or on its text, at 64%", () => groupsAt(0.64));
	it("groups a note held at its head or on its text, at 41%", () => groupsAt(0.41));
	it("groups a note held at its head or on its text, at 13%", () => groupsAt(0.13));
	it("lifts a note by a link in it, which isn't followed nor carried off", async () => {
		await shows(card("Draft"));
		const at = await h.js<Point>(`(() => {
			const { bottom, top } = document.querySelector('${card("Draft")}').getBoundingClientRect();
			const link = [...document.querySelectorAll('${card("Draft")} a')]
				.map((each) => each.getBoundingClientRect())
				.find((each) => each.top > top + 80 && each.bottom < bottom - 10);
			return { x: link.left + link.width / 2, y: link.top + link.height / 2 };
		})()`);
		await joins(at, "by a link");
	});
	it("lifts it though the finger shakes", async () => {
		await shows(card("Draft"));
		const at = await inDraft(0.62, 0.05);
		await h.fingers("touchStart", at);
		for (let step = 0; step < 8; step++) {
			await nap(HELD / 8);
			await h.fingers("touchMove", { x: at.x + (step % 2) * 9, y: at.y });
		}
		await h.there(HELD_CARD);
		await lifts();
	});
	it("says what comes of it above the finger, on the screen, with the ring around it", async () => {
		await shows(card("Draft"), 0.13);
		const at = await inDraft(0.5, 0.5);
		await h.fingers("touchStart", at);
		await nap(HELD);
		const to = await ontoPlan(at);
		await goes(at, to);
		await h.there(JOINS);
		await h.shot("finger-joins");
		const [words, ring, stage] = [await h.box(JOINS), await h.box(RING), await h.box(STAGE)];
		assert.ok(words.top + words.height <= to.y - 40, "the finger lies on the words");
		assert.ok(words.left >= stage.left && words.left + words.width <= stage.left + stage.width, "cut off");
		assert.ok(ring.width >= 88 && ring.height >= 88, `a ring of ${ring.width} by ${ring.height}`);
		await lifts();
	});
	it("puts it into a group, and takes one out of it by its row", async () => {
		await w.as(async ({ edit, read }, ctx) => {
			const of = (name: string) => read.pins.value.find((each) => each.name === name)?.id ?? "";
			await edit.groupNotes({ notes: [of("Plan"), of("Far")], name: "Work" }, ctx);
		});
		await h.there(GROUP);
		await shows(card("Draft"), 0.64);
		const [at, group] = [await inDraft(0.8, 0.6), await h.box(GROUP)];
		await h.fingers("touchStart", at);
		await nap(HELD);
		await h.there(HELD_CARD);
		await goes(at, { x: group.left + group.width / 2, y: group.top + group.height / 2 });
		await h.see(`document.querySelector("${JOINS}")?.textContent === "Put into Work"`);
		await h.there(RING);
		await lifts();
		await grouped(3);
		// A group shows what lies in it from there on.
		await shows(GROUP, 0.8);
		// It shows what was put in: held on that text the group is lifted, and its rows are a step back.
		const { left, top: high, width, height: tall } = await h.box(GROUP);
		await h.fingers("touchStart", { x: left + width * 0.8, y: high + tall * 0.4 });
		await nap(HELD);
		await h.there(`${GROUP}[data-held]`);
		await lifts();
		await h.key("Escape");
		await h.tap(await h.at(BACK));
		await h.there(`${GROUP} [data-kurowire-list]`);
		await nap(300);
		const row = await h.box(`${GROUP} [data-kurowire-list] [data-kurowire-note-id] > button`);
		const from = { x: row.left + row.width / 2, y: row.top + row.height / 2 };
		await h.fingers("touchStart", from);
		await nap(HELD);
		await h.there("[data-kurowire-note-id][data-held]");
		await goes(from, { x: from.x, y: (await h.box(GROUP)).top - 80 });
		await lifts();
		await grouped(2);
	});
	it("selects it by a tap and scrolls it by a swipe still, and lifts none that is written in", async () => {
		await shows(card("Draft"));
		const scroller = `[...document.querySelectorAll('${card("Draft")} *')].find((each) => each.scrollHeight > each.clientHeight + 20 && ["auto", "scroll"].includes(getComputedStyle(each).overflowY))`;
		const at = await inDraft(0.8, 0.6);
		await h.swipe(at, { y: -90 }, 10);
		await lifts();
		await h.see(`${scroller}.scrollTop > 40`);
		await nap(500);
		await h.tap(at);
		await h.there(`${SELECTED}${card("Draft")}`);
		await h.tap(await h.at(`${card("Draft")} [data-markdown-documents-edit]`));
		const editor = `${card("Draft")} [data-text-editor]`;
		await h.there(editor);
		// Only what one reads can't be selected.
		await h.thereAre(0, `${card("Draft")} [data-markdown-documents-text] [data-text-editor]`);
		await nap(400);
		await h.fingers("touchStart", at);
		await nap(HELD);
		assert.equal(await h.count("[data-held]"), 0);
		await lifts();
	});
	it("moves the map along near the edge of the screen, to a note that was out of sight", async () => {
		await shows(card("Draft"));
		const stage = await h.box(STAGE);
		const at = await inDraft(0.62, 0.05);
		assert.ok((await h.box(card("Far"))).top > stage.top + stage.height, "it is in sight already");
		await h.fingers("touchStart", at);
		await nap(HELD);
		const low = { x: at.x, y: stage.top + stage.height - 14 };
		await goes(at, low);
		// The finger rests there: the map goes on by itself.
		await h.see(
			`document.querySelector('${card("Far")}').getBoundingClientRect().top < ${stage.top + stage.height - 330}`,
		);
		const far = await h.box(card("Far"));
		const to = { x: far.left + far.width / 2, y: Math.max(far.top + 40, stage.top + 90) };
		await goes(low, to);
		await nap(150);
		const was = await h.box(card("Far"));
		await nap(300);
		assert.deepEqual(await h.box(card("Far")), was, "away from the edge it goes on");
		await h.see(`document.querySelector("${JOINS}")?.textContent === "Group with Far"`);
		await lifts();
		await grouped(2);
	});
	it("moves it no further than a third of a screen past the last card", async () => {
		await shows(card("Draft"));
		const stage = await h.box(STAGE);
		const at = await inDraft(0.62, 0.05);
		await h.fingers("touchStart", at);
		await nap(HELD);
		await goes(at, { x: stage.left + 3, y: at.y });
		await nap(1800);
		const past = (await h.box(card("Plan"))).left - stage.left;
		assert.ok(past > 60 && Math.abs(past - stage.width / 3) < 4, `${past} of ${stage.width}`);
		await h.key("Escape");
		await lifts();
	});
	it("wrote no error to the page", () => noErrors(h));
});
