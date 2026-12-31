// The list of sectors, as its agents work, report and come to rest.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { card, sectorRow, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { assign, call, type World } from "./kit.ts";

const sleep = (seconds: number) => call("bash", { command: `sleep ${seconds}` });
const reports = (words: string, state: string, steps?: readonly [done: number, of: number]) =>
	call("report_status", { text: words, state, ...(steps === undefined ? {} : { done: steps[0], of: steps[1] }) });
const RING = "[data-kurowire-ring]";

/** How near the middle counts as it, in pixels: Linux says how high letters are in whole ones. */
const CLOSE = process.platform === "darwin" ? 0.8 : 1.3;

describe("the list of sectors", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	let ann: SessionId;
	let bob: SessionId;
	const row = sectorRow("Side");
	const now = `${row} [data-kurowire-now]`;
	const STEPS = `${row} [data-kurowire-steps]`;
	const high = async () => (await h.box(row)).height;

	before(async () => {
		d = await desk();
		({ h, w } = d);
		const side = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side", kind: "shared" }, ctx));
		const at = { sector: side.id, y: 0 };
		ann = await w.add(
			"Ann",
			[
				reports("**Two** things to `fix`", "review"),
				"Read.",
				reports("Fixing", "working", [2, 5]),
				sleep(5),
				"Two of them are fixed.",
				reports("Fixed", "review"),
				"Fixed.",
				reports("Which one?", "blocked"),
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
		await w.add(
			"Boss",
			[assign([{ to: "Bob", title: "Build [it](https://example.com)", details: "x" }]), "Asked.", "Thanks."],
			{
				operator: true,
			},
		);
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
		assert.doesNotMatch(await h.words(row), /Ready to review/u);
		assert.equal(await high(), rests, "the row jumped");
		await h.shot("sector-at-work");
		const isOver = async () => {
			await h.says(now, "2 new answers");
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
	it("shows what one counted, between its turns and over a reload too, until it is through", async () => {
		await h.gone(`${row} ${RING}`);
		const rests = await high();
		await w.tell(ann, "Fix them");
		await h.says(now, "Ann · Fixing");
		await h.says(STEPS, "2 of 5");
		assert.equal(await h.count(`${STEPS} [data-done]`), 2);
		await h.shot("sector-steps");
		await w.heard(ann, /Two of them/u);
		await h.gone(`${row} ${RING}`);
		await h.says(STEPS, "2 of 5");
		await h.page.browser.reload();
		await h.says(STEPS, "2 of 5");
		assert.ok((await high()) >= rests);
		await w.tell(ann, "And the rest");
		await h.gone(STEPS);
		await h.says(row, "Ready to review Fixed");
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
		await h.there(`${row}[title*="Blocked Which one?"]`);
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
		await w.heard(ann, /Taken\./u);
		const isOver = async () => {
			await h.says(row, "new answer");
			assert.doesNotMatch(await h.words(row), /Blocked/u);
		};
		await isOver();
		await h.page.browser.reload();
		await h.there(card("Boss"));
		await isOver();
		// Once those are read, what was said last is all there is to tell.
		await h.click(row);
		await h.says(row, "Last: Which one?");
		await h.click(sectorRow("Core"));
	});
	it("doesn't say for a moment that one works there who was just moved away", async () => {
		await w.tell(bob, "Work");
		await h.says(now, "Bob at work");
		await w.as(({ edit }, ctx) => edit.moveAgents({ ids: [bob], sector: "core" }, ctx));
		// Sooner than what went on is let go of.
		await nap(700);
		assert.doesNotMatch(await h.words(now), /Bob/u);
	});
	it("keeps the one that is shown in sight, however many there are, and says a name whole that is cut", async () => {
		const LONG = "One with a name that is longer than its card";
		await w.as(async ({ edit }, ctx) => {
			for (let more = 0; more < 12; more++) {
				await edit.openSector({ name: more === 0 ? LONG : `More ${more}`, kind: "shared" }, ctx);
			}
		});
		await h.there(sectorRow("More 11"));
		const inSight = async (name: string) => {
			await h.there(`${sectorRow(name)}[aria-current]`);
			const [one, all] = [await h.box(sectorRow(name)), await h.box("[data-kurowire-rail] ul")];
			assert.ok(all.height < 800, "they all fit: nothing is proven");
			assert.ok(one.top >= all.top - 1 && one.bottom <= all.bottom + 1, `${name} is out of sight`);
		};
		await h.page.browser.size({ width: 1280, height: 620, phone: false });
		await inSight("Core");
		await h.gridKey("[");
		await inSight("More 11");
		await h.gridKey("]");
		await inSight("Core");
		assert.match(
			await h.js<string>(`document.querySelector('${sectorRow(LONG)} [title]').title`),
			new RegExp(LONG, "u"),
		);
		await h.page.browser.size({ width: 1680, height: 980, phone: false });
	});
	it("wrote no error to the page", () => noErrors(h));
});

describe("how a sector's branch stands, in the list", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const row = sectorRow("Side");
	const git = (folder: string, ...args: readonly string[]) =>
		new Promise<void>((done, failed) =>
			execFile("git", args, { cwd: folder }, (error) => (error === null ? done() : failed(error))),
		);
	const commit = async (folder: string, name: string) => {
		await writeFile(join(folder, name), `${name}\n`);
		await git(folder, "add", "-A");
		await git(folder, "commit", "-qm", name);
	};
	const SAYS = [
		"2 commits to merge into main",
		"main has 1 commit that isn't here",
		"1 changed file not committed yet",
	] as const;
	const SIGNS = `${row} [data-kurowire-git]`;

	before(async () => {
		d = await desk();
		({ h, w } = d);
		const { folder } = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
		await h.there(row);
		assert.equal(await h.count(SIGNS), 0, "there is nothing to say of it yet");
		await commit(folder, "one");
		await commit(folder, "two");
		await commit(w.folder, "theirs");
		await writeFile(join(folder, "three"), "3\n");
		await h.page.browser.reload();
		await h.thereAre(3, SIGNS);
	});
	after(() => d?.close());

	it("is three signs, each with a sentence where it is pointed at, and in what the row is called", async () => {
		assert.deepEqual(
			await h.js(`[...document.querySelectorAll('${SIGNS}')].map((one) => [one.ariaLabel, one.textContent])`),
			SAYS.map((says, at) => [says, ["2", "1", "1"][at]]),
		);
		const { nodes } = (await h.page.browser.call("Accessibility.getFullAXTree", {})) as {
			nodes: { role?: { value: string }; name?: { value: string } }[];
		};
		const called = nodes.find(({ role, name }) => role?.value === "button" && name?.value.startsWith("Side"));
		for (const says of SAYS) {
			assert.ok(called?.name?.value.includes(says), called?.name?.value);
		}
		for (const [at, of] of ["ahead", "behind", "dirty"].entries()) {
			await h.hover(await h.at(`${row} [data-kurowire-git="${of}"]`));
			await h.there(text("[data-kurowire-look]", SAYS[at] ?? ""));
			await h.hover(await h.bare());
			await h.see(
				`![...document.querySelectorAll("[data-kurowire-look]")].some((one) => one.textContent === ${JSON.stringify(SAYS[at])})`,
			);
		}
	});
	it("is said to who comes by the keys, too", async () => {
		await h.focus(sectorRow("Core"));
		await h.key("Tab");
		assert.ok(await h.js(`document.activeElement === document.querySelector('${row}')`));
		for (const says of SAYS) {
			await h.there(
				`js:[...document.querySelectorAll("[data-kurowire-look] div")].find((one) => one.textContent === ${JSON.stringify(says)})`,
			);
		}
		await h.shot("sector-by-keys");
		await h.key("Escape");
	});
	it("has its signs in the middle of their digits, all of one size, in each look", async () => {
		/** How far the middle of each sign is from that of the digits beside it, and how large it is. */
		const measured = () =>
			h.js<[off: number, size: number][]>(`[...document.querySelectorAll('${SIGNS}')].map((one) => {
				const { top, height } = one.querySelector("svg").getBoundingClientRect();
				const range = document.createRange();
				range.selectNodeContents(one.lastChild);
				const line = range.getBoundingClientRect();
				const pen = document.createElement("canvas").getContext("2d");
				pen.font = getComputedStyle(one).font;
				const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down, actualBoundingBoxAscent: high } = pen.measureText("0");
				const baseline = line.top + (line.height - up - down) / 2 + up;
				return [Math.abs(top + height / 2 - (baseline - high / 2)), height];
			})`);
		for (const look of ["pi", "neon"]) {
			const all = await measured();
			assert.equal(all.length, 3);
			for (const [off, size] of all) {
				assert.ok(off < CLOSE, `${off} px off in ${look}`);
				assert.equal(size, all[0]?.[1]);
			}
			await h.gridKey("n", { shift: true });
			await nap(300);
		}
	});
	it("wrote no error to the page", () => noErrors(h));
});
