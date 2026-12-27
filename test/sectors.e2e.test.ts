// The list of sectors, as its agents work, report and come to rest.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { card, sectorRow } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { assign, call, type World } from "./kit.ts";

const sleep = (seconds: number) => call("bash", { command: `sleep ${seconds}` });
const says = (text: string, state: string, progress?: number) =>
	call("report_status", { text, state, ...(progress === undefined ? {} : { progress }) });
const RING = "[data-kurowire-ring]";

describe("the list of sectors", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	let ann: SessionId;
	let bob: SessionId;
	const row = sectorRow("Side");
	const now = `${row} [data-kurowire-now]`;
	const high = async () => (await h.box(row)).height;

	before(async () => {
		d = await desk();
		({ h, w } = d);
		const side = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side", kind: "shared" }, ctx));
		const at = { sector: side.id, y: 0 };
		ann = await w.add(
			"Ann",
			[
				says("Two things to fix", "review"),
				"Read.",
				says("Fixing", "working", 0.4),
				sleep(5),
				"Fixed.",
				says("Which one?", "blocked"),
				"Asked.",
				sleep(4),
				"Taken.",
			],
			{ ...at, x: 0 },
		);
		const runs = [
			sleep(6),
			"Built.",
			sleep(2),
			"Once.",
			sleep(2),
			"Twice.",
			sleep(5),
			"Again.",
			sleep(5),
			"Beside.",
			sleep(20),
			"Moved.",
		];
		bob = await w.add("Bob", runs, { ...at, x: 520 });
		await w.add("Boss", [assign([{ to: "Bob", title: "Build it", details: "x" }]), "Asked.", "Thanks."], {
			operator: true,
		});
		await h.there(card("Boss"));
	});
	after(() => d?.close());

	it("says that work goes on in one that was ready for review, and never again that it is ready, over a reload too", async () => {
		await h.says(row, "Nobody at work");
		await w.tell(ann, "Review it");
		await h.says(row, "Ready to review Two things to fix");
		const rests = await high();
		await w.tell((await w.agent("Boss")).id, "Go on");
		await h.says(now, "Bob · Build it");
		await h.there(`${row} ${RING}`);
		await h.says(row, "Last: Two things to fix");
		assert.doesNotMatch(await h.words(row), /Ready to review/u);
		assert.equal(await high(), rests, "the row jumped");
		await h.shot("sector-at-work");
		const isOver = async () => {
			await h.says(now, "Nobody at work");
			await h.says(row, "Last: Two things to fix");
			assert.doesNotMatch(await h.words(row), /Ready to review/u);
			assert.equal(await high(), rests, "the row jumped");
		};
		await h.gone(`${row} ${RING}`);
		await isOver();
		await h.page.browser.reload();
		await h.there(card("Boss"));
		await isOver();
	});
	it("doesn't flicker between a run and the one that follows on it", async () => {
		await h.js(`(() => {
			globalThis.__said = [];
			const row = ${`document.querySelector('${row}')`};
			new MutationObserver(() => __said.push(row.querySelector("[data-kurowire-now]")?.textContent ?? "none"))
				.observe(row, { subtree: true, childList: true, characterData: true });
		})()`);
		await w.tell(bob, "One");
		await w.tell(bob, "Two");
		await w.heard(bob, /Twice\./u);
		await nap(300);
		const said = (await h.js<string[]>("__said")).filter((each, index, all) => each !== all[index - 1]);
		assert.deepEqual(said.at(-1), "Bob at work");
		assert.equal(said.filter((each) => each === "Bob at work").length, 1, said.join(" | "));
	});
	it("shows how far one is that says so, and forgets that once it is through", async () => {
		await h.gone(`${row} ${RING}`);
		const rests = await high();
		await w.tell(ann, "Fix them");
		await h.says(row, "Working Fixing");
		await h.says(`${row} [data-kurowire-progress]`, "40%");
		assert.equal(await high(), rests, "the row jumped");
		await h.shot("sector-progress");
		// It is known over a reload: from the sessions, not from what this page saw.
		await h.page.browser.reload();
		await h.says(`${row} [data-kurowire-progress]`, "40%");
		await h.gone(`${row} [data-kurowire-progress]`);
		await h.says(row, "Last: Fixing");
		await h.says(now, "Nobody at work");
	});
	it("tells the same folded, here and in Pi's sidebar", async () => {
		const group = '[data-kurowire-folder-group="Side"] > div';
		await h.click('[aria-label="Fold the sectors"]');
		await h.click('[data-kurowire-folder="Kurowire"]');
		await h.click(`${group} button[aria-expanded="true"]`);
		await w.tell(bob, "Again");
		await h.there(`${row} ${RING}`);
		await h.there(`${group} [aria-label="Working"]`);
		await h.shot("sectors-folded");
		await h.gone(`${row} ${RING}`);
		await h.gone(`${group} [aria-label="Working"]`);
		await h.there(`${row} [data-tone="answered"]`);
	});
	it("keeps saying what one needs while another works, and names it in the folded list's tooltip", async () => {
		await w.tell(ann, "Pick one");
		await h.there(`${row} [title^="Blocked: Which one?"]`);
		await h.click('[aria-label="Show the sectors"]');
		await h.says(row, "Blocked Which one?");
		await w.tell(bob, "Work beside it");
		await h.there(`${row} ${RING}`);
		await h.says(row, "Blocked Which one?");
		await h.shot("sector-blocked-beside-work");
		await h.gone(`${row} ${RING}`);
		await h.says(row, "Blocked Which one?");
		// A person helps it where it is, and it is through again.
		await w.tell(ann, "The first");
		await h.says(row, "Last: Which one?");
		await w.heard(ann, /Taken\./u);
		await h.says(now, "Nobody at work");
		await h.says(row, "Last: Which one?");
		await h.page.browser.reload();
		await h.there(card("Boss"));
		await h.says(row, "Last: Which one?");
	});
	it("doesn't say for a moment that one works there who was just moved away", async () => {
		await w.tell(bob, "Work");
		await h.says(now, "Bob at work");
		await w.as(({ edit }, ctx) => edit.moveAgents({ ids: [bob], sector: "core" }, ctx));
		// Sooner than what went on is let go of.
		await nap(700);
		assert.doesNotMatch(await h.words(now), /Bob/u);
	});
	it("wrote no error to the page", () => noErrors(h));
});
