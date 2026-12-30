// What an agent names opens over the grid: a file, a folder, a picture, steps, a terminal. Runs with the browser tests:
// PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { CELL, card, composer, dialog, head, LARGE, member, READER, SELECTED, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, script, type World } from "./kit.ts";

const SHOWN = dialog("shown");
const FILE = (path: string) => `${SHOWN} [data-files-pane-file$="${path}"]`;
/** The chip of what an answer names as `path`, on what `within` finds. */
const chip = (path: string, within: string) => text(`${within} [data-mention-open]`, path);
const LINES = Array.from({ length: 300 }, (_, n) => `Line ${n + 1}`).join("\n");
const NAMED = "I **wrote** `docs/plan.md`, then `long.txt`. See `shot.png`, all of `docs/`, and `gone/none.md`.";

describe("what an agent names", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	/** What the grid is like, which nothing opened over it may change. */
	const grid = async () => ({
		view: await h.view(),
		selected: await h.js<string[]>(
			`[...document.querySelectorAll(${JSON.stringify(SELECTED)})].map((each) => each.dataset.kurowireName)`,
		),
		draft: await h.words(composer("Ann")),
	});
	const answered = async (name: string, answers: readonly string[], more: object, words: RegExp) => {
		const id = await w.add(name, answers, more);
		await w.tell(id, "Go");
		await w.heard(id, words);
		return id;
	};

	before(async () => {
		d = await desk();
		({ h, w } = d);
		await mkdir(join(w.folder, "docs"));
		await writeFile(join(w.folder, "docs/plan.md"), "# The plan\n\n- One\n- **Two**\n");
		await writeFile(join(w.folder, "long.txt"), LINES);
		await h.page.browser.screenshot(join(w.folder, "shot.png"));
		await answered("Ann", [NAMED, "More."], { x: 0, y: 0 }, /gone/u);
		await h.fit();
		await h.click(composer("Ann"));
		await h.write("Half a word");
		await h.there(`${SELECTED}${card("Ann")}`);
	});
	beforeEach(async () => {
		// One that failed may have left it open.
		if (await h.has(SHOWN)) {
			await h.click(`${SHOWN} [aria-label="Close"]`);
		}
		await h.gone(SHOWN);
	});
	after(() => d?.close());

	it("opens as Pi shows it over the grid, which is as it was once it is closed by Escape", async () => {
		await h.says(`${card("Ann")} p strong`, "wrote");
		const was = await grid();
		assert.deepEqual([was.selected, was.draft], [["Ann"], "Half a word"]);
		await h.click(chip("docs/plan.md", card("Ann")));
		await h.there(FILE("docs/plan.md"));
		await h.says(`${SHOWN} h1`, "The plan");
		await h.says(`${SHOWN} li strong`, "Two");
		// Its lists have their marks, as in Pi.
		assert.notEqual(
			await h.js(`getComputedStyle(document.querySelector(${JSON.stringify(`${SHOWN} li`)})).listStyleType`),
			"none",
		);
		const { width, height } = await h.box(SHOWN);
		assert.ok(width > 1000 && height > 850, `${width} by ${height}`);
		await h.key("Escape");
		await h.gone(SHOWN);
		assert.deepEqual(await grid(), was);
		// The keys are where they were: at what was pressed.
		await h.see(`document.activeElement.closest("[data-mention-open]")?.textContent.includes("docs/plan.md")`);
		await h.key("Enter");
		await h.there(FILE("docs/plan.md"));
		await h.key("Escape");
	});
	it("closes by its cross, and by a press beside it", async () => {
		const was = await grid();
		await h.click(chip("long.txt", card("Ann")));
		await h.there(FILE("long.txt"));
		await h.click(`${SHOWN} [aria-label="Close"]`);
		await h.gone(SHOWN);
		await h.click(chip("long.txt", card("Ann")));
		await h.there(FILE("long.txt"));
		const { left, top, height } = await h.box(SHOWN);
		await h.point({ x: left - 60, y: top + height / 2 });
		await h.gone(SHOWN);
		assert.deepEqual(await grid(), was);
	});
	it("opens a folder, and a file from it in its place", async () => {
		await h.click(chip("docs/", card("Ann")));
		await h.click(`${SHOWN} [data-files-entry="plan.md"]`);
		await h.there(FILE("docs/plan.md"));
		assert.equal(await h.count(SHOWN), 1);
		await h.key("Escape");
	});
	it("shows a picture large", async () => {
		await h.click(chip("shot.png", card("Ann")));
		const picture = "[...document.images].find((each) => each.checkVisibility())";
		await h.see(`${picture}?.getBoundingClientRect().width > 1000`);
		// Once it has faded in.
		await nap(400);
		await h.shot("picture-from-card");
		await h.key("Escape");
		await h.see(`!${picture}`);
	});
	it("says at the chip where there is no such file", async () => {
		await h.click(chip("gone/none.md", card("Ann")));
		await h.says("[data-path-none]", "gone/none.md");
		assert.equal(await h.count(SHOWN), 0);
		await h.key("Escape");
		await h.gone("[data-path-none]");
	});
	it("opens from an agent that is large beside its conversation, as in its session", async () => {
		await h.twice(head("Ann"));
		await h.click(chip("long.txt", LARGE));
		await h.there(`${LARGE} [data-files-pane-file$="long.txt"]`);
		assert.equal(await h.count(SHOWN), 0);
		await h.gridKey("Escape");
		await h.gone(LARGE);
	});
	it("opens from what is read in a cell", async () => {
		await w.as(async ({ edit }, ctx) => {
			await edit.makeCell({ name: "Pair", members: [], x: 520, y: 0 }, ctx);
		});
		const [cell] = await w.settled("cells", (cells) => cells.length === 1);
		await answered("Bob", ["It is in `long.txt`."], { cell: cell?.id }, /long/u);
		await h.fit();
		await h.click(`${CELL} ${member("Bob")} button`);
		await h.click(chip("long.txt", READER));
		await h.there(FILE("long.txt"));
		await h.key("Escape");
		await h.gone(SHOWN);
		await h.there(READER);
	});
	it("opens from what a question says to look at first", async () => {
		const look = [{ name: "The plan", at: "docs/plan.md" }];
		const question = { question: "Is it good?", choices: ["Yes", "No"], suggested: [] };
		await answered(
			"Cy",
			[call("ask_person", { about: "Plan", look, questions: [question] } as never), "I've asked."],
			{ x: 0, y: 700 },
			/asked/u,
		);
		await h.fit();
		await h.click(text(`${card("Cy")} [data-kurowire-questions] button`, "The plan"));
		await h.there(FILE("docs/plan.md"));
		await h.key("Escape");
	});
	it("shows its steps, what it changed, and that file at its line", async () => {
		const edits = [{ oldText: "Line 200\n", newText: "Line two hundred\n" }];
		await answered(
			"Dee",
			[call("read", { path: "long.txt" }), call("edit", { path: "long.txt", edits }), "Changed."],
			{ x: 520, y: 700 },
			/Changed/u,
		);
		await h.fit();
		await h.click(`${card("Dee")} [data-transcript-activity]`);
		const step = `${SHOWN} [data-transcript-step="edit"]`;
		await h.click(`${step} button`);
		await h.says(step, "Line two hundred");
		// It unfolds for a moment, and what is in it moves.
		await nap(500);
		await h.click(`${step} [data-tools-line="200"]`);
		await h.there(FILE("long.txt"));
		const line = `${SHOWN} [data-files-line-mark="200"]`;
		await h.there(line);
		const [mark, all] = [await h.box(line), await h.box(SHOWN)];
		assert.ok(mark.top > all.top && mark.bottom < all.bottom, "its line is out of sight");
		await h.key("Escape");
	});
	it("opens a document an agent made, once one presses its card and not by itself", async () => {
		const makes = `const { document } = await tools.pi__markdown_documents__document__make({ name: "Report", markdown: "# All of it" });
			await tools.pi__things__workspace__open({ thing: document });`;
		await answered("Fay", [script(makes), "Read it."], { x: 1100, y: 0 }, /Read it/u);
		await h.fit();
		await h.there(`${card("Fay")} [data-things-shown]`);
		await nap(500);
		assert.equal(await h.count(SHOWN), 0, "it came over what one looks at");
		await h.click(`${card("Fay")} [data-things-shown-open]`);
		await h.says(`${SHOWN} h1`, "All of it");
		await h.says(`${SHOWN} > h2`, "Report");
		await h.key("Escape");
		await h.gone(SHOWN);
	});
	it("goes back to a widget's earlier version, in the same window", async () => {
		const makes = `const { widget } = await tools.pi__html_widgets__widget__make({ name: "Dice", html: "<p>One</p>" });
			await tools.pi__html_widgets__widget__write({ widget, html: "<p>Two</p>" });
			await tools.pi__things__workspace__open({ thing: widget });`;
		await answered("Gus", [script(makes), "Made it."], { x: 1580, y: 0 }, /Made it/u);
		await h.fit();
		await h.click(`${card("Gus")} [data-things-shown-open]`);
		await h.there(`${SHOWN} [data-html-widgets-view="2"]`);
		await h.click(`${SHOWN} [data-html-widgets-older]`);
		await h.there(`${SHOWN} [data-html-widgets-view="1"]`);
		assert.equal(await h.count(SHOWN), 1);
		await h.click(`${SHOWN} [aria-label="Close"]`);
		await h.gone(SHOWN);
	});
	it("leaves Escape to a terminal that has the keys", async () => {
		await answered(
			"Eve",
			[script(`return await tools.pi__terminals__tools__open({ command: "cat > keys.txt" })`), "It runs."],
			{ x: 1100, y: 700 },
			/runs/u,
		);
		await h.fit();
		await h.click(`${card("Eve")} [data-terminals-open]`);
		await h.click(`${SHOWN} [data-terminals-pane]`);
		await h.see(`document.activeElement?.matches(${JSON.stringify(`${SHOWN} textarea`)})`);
		const got = () => readFile(join(w.folder, "keys.txt"), "utf8");
		// What is typed before the terminal is on is lost: a person types it again.
		for (let tries = 0; tries < 40 && !(await got()).includes("\u001B"); tries++) {
			await h.key("Escape");
			assert.equal(await h.count(SHOWN), 1, "Escape closed it");
			await h.key("Enter");
			await nap(250);
		}
		assert.ok((await got()).includes("\u001B"), "the program never got it");
		await h.there(SHOWN);
		await h.click(`${SHOWN} [aria-label="Close"]`);
	});
	it("opens another terminal beside the first, in the same window", async () => {
		await h.click(`${card("Eve")} [data-terminals-open]`);
		const shown = () =>
			h.js<string | null>(
				`document.querySelector('${SHOWN} [data-terminals-footer]')?.dataset.terminalsFooter ?? null`,
			);
		await h.there(`${SHOWN} [data-terminals-footer]`);
		const first = await shown();
		await h.click(`${SHOWN} [data-terminals-new]`);
		await h.see(
			`(document.querySelector('${SHOWN} [data-terminals-footer]')?.dataset.terminalsFooter ?? "${first}") !== "${first}"`,
		);
		assert.equal(await h.count(SHOWN), 1);
		await h.click(`${SHOWN} [aria-label="Close"]`);
		await h.gone(SHOWN);
	});
	it("wrote no error to the page", () => noErrors(h));
});
