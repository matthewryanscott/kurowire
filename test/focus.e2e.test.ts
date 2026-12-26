// Where the view is when one comes to a sector: always on its agents, whatever happened there meanwhile. Runs with the
// browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../sure.ts";
import { addressOf, type Desk, desk } from "./desk.ts";
import { CARD, card, dialog, found, STAGE, sectorRow, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import type { World } from "./kit.ts";

/** Which of the cards `names` can't be seen whole: off the grid's view, or under its controls. */
const hidden = (names: readonly string[]) => `${JSON.stringify(names)}.filter((name) => {
	const card = document.querySelector('[data-kurowire-name="' + name + '"]')?.getBoundingClientRect();
	if (!card) return true;
	const stage = document.querySelector("[data-kurowire-stage]").getBoundingClientRect();
	const over = (box) => card.left < box.right && card.right > box.left && card.top < box.bottom && card.bottom > box.top;
	const bars = [...document.querySelectorAll(":is([data-kurowire-stage] ~ [data-kurowire-solid])")];
	return card.left < stage.left || card.right > stage.right || card.top < stage.top || card.bottom > stage.bottom ||
		bars.some((bar) => over(bar.getBoundingClientRect()));
})`;

describe("coming to a sector", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	/** The sector one comes to, another for each test: none is found as an earlier one left it. */
	let side: string | undefined;
	let name = "Side 0";
	/** Waits until the cards `names` are seen whole, and nothing moves any more. */
	const inSight = async (...names: string[]) => {
		const look = () => h.js<string[]>(hidden(names));
		for (let tries = 0; tries < 30 && (await look()).length > 0; tries++) {
			await nap(100);
		}
		await nap(450);
		assert.deepEqual(await look(), [], `not in sight, the view is ${await h.view()}`);
	};
	const zoom = () => h.js<number>(`Number(document.querySelector("[data-kurowire-zoom]").dataset.kurowireZoom)`);
	const add = (who: string, x: number, y: number) =>
		w.as(({ edit }, ctx) => edit.addAgent({ name: who, sector: sure(side), x, y }, ctx));
	const put = async (who: string, x: number, y: number) => {
		const { id } = await w.agent(who);
		await w.as(({ edit }, ctx) => edit.place({ boxes: [{ id, x, y }] }, ctx));
	};
	const toSide = () => h.click(sectorRow(name));
	const toCore = async () => {
		await h.click(sectorRow("Core"));
		await h.there(card("Ann"));
	};
	const size = async (width: number, height: number) => {
		await h.page.browser.call("Emulation.setDeviceMetricsOverride", {
			width,
			height,
			deviceScaleFactor: 1,
			mobile: false,
		});
		await nap(200);
	};

	before(async () => {
		d = await desk();
		({ h, w } = d);
		await w.add("Ann", ["Done."], { x: 0, y: 0 });
	});
	beforeEach(async () => {
		await size(1680, 980);
		await toCore();
		const [was, next] = [side, `Side ${Number(name.slice(5)) + 1}`];
		await w.as(async ({ edit }, ctx) => {
			({ id: side } = await edit.openSector({ name: next, kind: "shared" }, ctx));
			if (was !== undefined) {
				await edit.closeSector({ id: was }, ctx);
			}
		});
		name = next;
		await h.there(sectorRow(name));
	});
	after(() => d?.close());

	it("shows who came to it while one was elsewhere", async () => {
		await add("Bob", 0, 0);
		await toSide();
		await inSight("Bob");
		await toCore();
		await add("Cid", 2400, 0);
		await add("Dee", 2400, 1600);
		await h.gridKey("]");
		await inSight("Bob", "Cid", "Dee");
	});
	it("shows who came while one looked on, once one is back", async () => {
		await add("Bob", 0, 0);
		await toSide();
		await inSight("Bob");
		await add("Cid", 3000, 0);
		await h.there(card("Cid"));
		await nap(400);
		await toCore();
		await toSide();
		await inSight("Bob", "Cid");
	});
	it("shows the first who come to one that was empty, wherever they are put", async () => {
		await toSide();
		await h.gone(CARD);
		await nap(400);
		await toCore();
		await add("Bob", 5000, 3000);
		await toSide();
		await inSight("Bob");
	});
	it("shows them where they were moved to, and those that are left", async () => {
		await add("Bob", 0, 0);
		await add("Cid", 520, 0);
		await toSide();
		await inSight("Bob", "Cid");
		await toCore();
		await put("Bob", 6000, 6000);
		await put("Cid", 6600, 6000);
		await toSide();
		await inSight("Bob", "Cid");
		await toCore();
		const { id } = await w.agent("Bob");
		await w.as(({ edit }, ctx) => edit.remove({ ids: [id], archive: true }, ctx));
		await toSide();
		await inSight("Cid");
		assert.equal(await zoom(), 100, "it is seen from as far as when there were two");
	});
	it("finds the card one had zoomed in on again, though others came, and after it was moved", async () => {
		await add("Bob", 0, 0);
		await add("Cid", 1400, 900);
		await toSide();
		await inSight("Bob", "Cid");
		await h.click(card("Cid"));
		await h.gridKey("@", { shift: true });
		await nap(500);
		await h.gridKey("-");
		await nap(300);
		const was = await h.view();
		await toCore();
		await add("Dee", 4000, 0);
		await toSide();
		await h.there(card("Dee"));
		await nap(300);
		assert.equal(await h.view(), was);
		await toCore();
		await put("Cid", 1400, 5000);
		await toSide();
		await inSight("Cid");
		assert.equal(await zoom(), 80);
	});
	it("keeps where one went a moment before one left it", async () => {
		await add("Bob", 0, 0);
		await add("Cid", 1400, 900);
		await toSide();
		await inSight("Bob", "Cid");
		await h.click(card("Bob"));
		await h.focus(STAGE);
		await nap(80);
		await h.key("@", { shift: true });
		await h.key("[");
		await h.there(card("Ann"));
		await toSide();
		await inSight("Bob");
		assert.equal(await zoom(), 100, "it is where it was before that");
	});
	it("leaves no one looking at an empty place", async () => {
		await add("Bob", 0, 0);
		await toSide();
		await inSight("Bob");
		await h.wheel(await h.bare(), { right: 4000 });
		await nap(400);
		// The row of the sector one is in brings them back, too.
		await toSide();
		await inSight("Bob");
		await h.wheel(await h.bare(), { right: 4000 });
		await nap(400);
		await toCore();
		await toSide();
		await inSight("Bob");
	});
	it("fits what it showed to a window of another size", async () => {
		await add("Bob", 0, 0);
		await add("Cid", 1000, 0);
		await toSide();
		await inSight("Bob", "Cid");
		await toCore();
		await size(1100, 700);
		await toSide();
		await inSight("Bob", "Cid");
	});
	it("is asked for from the sidebar while another page is open", async () => {
		await add("Bob", 4000, 2000);
		await w.makeSession("Solo");
		const line = (words: string) =>
			`js:[...document.querySelectorAll("[data-coding-places] :is([data-coding-row], [data-coding-thing])")].find((each) => each.checkVisibility() && each.textContent.trim() === ${JSON.stringify(words)})`;
		await h.click('[data-kurowire-folder="Kurowire"]');
		await h.click(line("Solo"));
		await h.see(`!${found(STAGE)}?.checkVisibility()`);
		await h.click(`[data-kurowire-folder-group="${name}"] > div > button:not([aria-expanded])`);
		await h.see(`${found(STAGE)}?.checkVisibility()`);
		await inSight("Bob");
	});
	it("shows a card clear of the controls that lie over the grid", async () => {
		await add("Bob", 0, 0);
		await add("Cid", 700, 0);
		await toSide();
		await inSight("Bob", "Cid");
		// Down to the controls at the bottom, whole and yet not to be read.
		const [bob, stage] = [await h.box(card("Bob")), await h.box(STAGE)];
		await h.wheel(await h.bare(), { down: bob.bottom - stage.bottom + 10 });
		await nap(300);
		assert.notDeepEqual(await h.js(hidden(["Bob", "Cid"])), []);
		for (const who of ["Bob", "Cid"]) {
			await h.gridKey("/");
			await h.there(dialog("find"));
			await h.write(who);
			await h.click(text(`${dialog("find")} button`, who));
			await inSight(who);
		}
	});
	it("shows a card clear of the map in the corner", async () => {
		await add("Bob", 0, 0);
		await add("Cid", 700, 0);
		await toSide();
		await inSight("Bob", "Cid");
		// Into the corner: whole, above the dock, and under the map.
		const [cid, stage] = [await h.box(card("Cid")), await h.box(STAGE)];
		await h.wheel(await h.bare(), { right: cid.right - stage.right + 60, down: cid.bottom - stage.bottom + 110 });
		await nap(300);
		assert.deepEqual(await h.js(hidden(["Cid"])), ["Cid"]);
		await h.gridKey("/");
		await h.write("Cid");
		await h.click(text(`${dialog("find")} button`, "Cid"));
		await inSight("Cid");
	});
	it("keeps a view of one's own while everybody is in it, though somebody moved a little or the window did", async () => {
		await add("Bob", 0, 0);
		await add("Cid", 520, 0);
		await toSide();
		await inSight("Bob", "Cid");
		await h.gridKey("-");
		await h.gridKey("-");
		await h.wheel(await h.bare(), { right: 120, down: 80 });
		await nap(300);
		const was = await h.view();
		await toCore();
		await put("Cid", 560, 20);
		await toSide();
		await inSight("Bob", "Cid");
		assert.equal(await h.view(), was);
		await h.gridKey("i");
		await h.there("[data-kurowire-activity-panel]");
		await toCore();
		await toSide();
		await inSight("Bob", "Cid");
		assert.equal(await zoom(), 64, "it was fitted anew");
		await h.gridKey("i");
		await h.gone("[data-kurowire-activity-panel]");
	});
	it("shows the agents after the page is opened anew, wherever they went", async () => {
		await add("Bob", 0, 0);
		await toSide();
		await inSight("Bob");
		await h.page.open("/");
		await put("Bob", 7000, 100);
		await h.page.open(addressOf(w));
		await inSight("Bob");
		assert.equal(sure((await w.agents()).find((each) => each.name === "Bob")).x, 7000);
	});
	it("wrote no error to the page", () => noErrors(h));
});
