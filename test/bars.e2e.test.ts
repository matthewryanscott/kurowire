// What stands at the top of the grid, and an empty sector's page: never one under another, however wide the window is and
// whatever goes on. Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { sectorRow, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, run, type World } from "./kit.ts";

const NAME = "A sector with a name longer than there is room for";
const BAR = "[data-kurowire-sector-bar]";
const TITLE = "[data-kurowire-welcome] h2";
/** What gives way in the sector's bar, the first first. */
const GIVES = ["lines", "worktree", "standing"] as const;

interface Look {
	/** Which two are over each other. */
	readonly over: readonly string[];
	/** What is not whole within the grid's middle. */
	readonly out: readonly string[];
	readonly below: boolean;
	/** Which of what gives way is seen whole; which is seen in part. */
	readonly seen: readonly string[];
	readonly cut: readonly string[];
	readonly merge: boolean;
	/** How much of the name is seen, in pixels. */
	readonly name: number;
}
const LOOK = `(() => {
	const box = (what) => (typeof what === "string" ? document.querySelector(what) : what).getBoundingClientRect();
	const bar = document.querySelector("${BAR}");
	const right = document.querySelector("[data-kurowire-find]").closest("[data-kurowire-solid]");
	const page = document.querySelector("[data-kurowire-welcome]");
	const all = Object.entries({ bar, right, page, dock: document.querySelector("[data-kurowire-stage] ~ [role=toolbar]") });
	const middle = box("[data-kurowire-stage]");
	const meet = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
	const within = (a, b) => a.left >= b.left && a.right <= b.right + 0.5 && a.top >= b.top && a.bottom <= b.bottom + 0.5;
	const inBar = (what) => box(bar.querySelector(what));
	const gives = ${JSON.stringify(GIVES)}.map((name) => [name, inBar("[data-kurowire-" + name + "]")]);
	return {
		over: all.flatMap(([a, one], at) => all.slice(at + 1).filter(([, other]) => meet(box(one), box(other))).map(([b]) => a + " " + b)),
		out: [...all, ["title", page.querySelector("h2")], ["name", page.querySelector("h2 span")], ...[...right.querySelectorAll("button")].map((one) => [one.textContent, one])]
			.filter(([, one]) => !within(box(one), middle)).map(([name]) => name),
		below: box(bar).top >= box(right).bottom,
		seen: gives.filter(([, one]) => within(one, box(bar))).map(([name]) => name),
		cut: gives.filter(([, one]) => meet(one, box(bar)) && !within(one, box(bar))).map(([name]) => name),
		merge: within(inBar("[data-kurowire-merge]"), box(bar)) && inBar("[data-kurowire-merge]").width > 80,
		name: inBar("code").width,
	};
})()`;

describe("the top of the grid", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	let bob: SessionId;
	const size = async (width: number, height: number, phone = false) => {
		await h.page.browser.size({ width, height, phone });
		await h.js("new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)))");
	};
	/** What holds at every width. */
	const clear = async (width: number) => {
		const look = await h.js<Look>(LOOK);
		assert.deepEqual([look.over, look.out, look.cut, look.merge], [[], [], [], true], `at ${width}`);
		// In order: whatever is seen, so is all that gives way after it.
		assert.deepEqual(look.seen, GIVES.slice(GIVES.length - look.seen.length), `at ${width}`);
		assert.ok(look.name > 60, `at ${width} ${look.name} px of the name are seen`);
		return look;
	};
	const commit = async (folder: string, name: string) => {
		await writeFile(join(folder, name), `${name}\n`.repeat(40));
		await run(folder, "git", "add", "-A");
		await run(folder, "git", "commit", "-qm", name);
	};

	before(async () => {
		d = await desk();
		({ h, w } = d);
		const asks = call("ask_person", { about: "Plan", questions: [{ question: "Go on?" }] } as never);
		const ann = await w.add("Ann", [
			call("bash", { command: "nohup sleep 300 >/dev/null 2>&1 &" }),
			asks,
			"I asked.",
		]);
		bob = await w.add("Bob", [call("bash", { command: "sleep 300" })], { x: 700, y: 0 });
		await w.tell(ann, "Go");
		await w.tell(bob, "Go");
		const { folder } = await w.as(({ edit }, ctx) => edit.openSector({ name: NAME }, ctx));
		await commit(folder, "ours");
		await commit(w.folder, "theirs");
		await writeFile(join(folder, "more"), "more\n");
		await h.click(sectorRow(NAME));
		await h.page.browser.reload();
		await h.thereAre(3, `${BAR} [data-kurowire-git]`);
		await h.there(TITLE);
		await h.says("[data-kurowire-next]", "1 for you");
		await h.says("[data-kurowire-working]", "1 running");
		await h.says("[data-kurowire-behind]", "1 in the background");
	});
	after(async () => {
		await w?.as(({ edit }, ctx) => edit.stop({ ids: [bob] }, ctx)).catch(() => undefined);
		await d?.close();
	});

	it("has its two bars and an empty sector's page clear of each other at every width", async () => {
		const looks: Look[] = [];
		for (let width = 1920; width >= 900; width -= 20) {
			await size(width, 980);
			looks.push(await clear(width));
			if (width === 1680 || width === 1280 || width === 900) {
				await h.shot(`bars-${width}`);
			}
		}
		assert.deepEqual([looks[0]?.seen.length, looks[0]?.below], [3, false], "a wide window has room for all of it");
		assert.ok(
			looks.some(({ below }) => below),
			"in a narrow one the sector's bar is below",
		);
	});
	it("has them clear of each other on a phone", async () => {
		await size(390, 844, true);
		await h.page.browser.reload();
		await h.there(TITLE);
		await h.thereAre(3, `${BAR} [data-kurowire-git]`);
		await h.says("[data-kurowire-behind]", "1 in the background");
		await h.shot("bars-phone");
		assert.ok((await clear(390)).below);
	});
	it("says how the branch stands in signs, and the whole of a name that is cut where it is pointed at", async () => {
		await size(1680, 980);
		await h.hover(await h.at(`${BAR} [data-kurowire-git="behind"]`));
		await h.there(text("[data-kurowire-look]", "main has 1 commit that isn't here"));
		const name = `${TITLE} span`;
		assert.ok(
			await h.js(`document.querySelector("${name}").scrollWidth > document.querySelector("${name}").clientWidth`),
		);
		await h.hover(await h.at(name));
		await h.there(text("[data-kurowire-look]", NAME));
	});
	it("wrote no error to the page", () => noErrors(h));
});
