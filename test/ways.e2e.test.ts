// Every way to notes, groups and what a conversation opens that the other suites leave out: each found by counting which of
// the plugin's functions had never run (`verify coverage`).
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { card, dialog, head, item, LARGE, NOTE, SELECTED, submit, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, type World } from "./kit.ts";
import { named } from "./lists.ts";

const GROUP = "[data-kurowire-group]";
const HEAD = "[data-kurowire-group-head]";
const row = (name: string) => `[data-kurowire-note-row="${name}"]`;

describe("each way to notes and groups", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	let ann: SessionId;
	before(async () => {
		d = await desk();
		({ h, w } = d);
		ann = await w.add("Ann", ["ok"], { x: 0, y: 700 });
		await w.as(({ edit }, ctx) => edit.openSector({ name: "Side", kind: "shared" }, ctx));
		await h.there(card("Ann"));
	});
	after(() => d?.close());
	/** Puts away what is said on the grid: it would lie over a card that is pressed next. */
	const quiet = async () => {
		for (const said = '[data-kurowire-toast] [aria-label="Dismiss"]'; await h.has(said); ) {
			await h.js(`document.querySelector('${said}').click()`);
			await nap(60);
		}
	};
	beforeEach(async () => {
		await h.key("Escape");
		await quiet();
		await w.as(async ({ edit, read }, ctx) => {
			const ids = read.pins.value.map(({ id }) => id);
			if (ids.length > 0) {
				await edit.remove({ ids, archive: true }, ctx);
			}
			for (const [at, name] of ["Plan", "Draft", "Log"].entries()) {
				await edit.addNote({ name, text: `# ${name}`, x: at * 480, y: 0, w: 380, h: 420 }, ctx);
			}
		});
		await h.thereAre(3, NOTE);
		await h.calm();
	});
	afterEach(() => noErrors(h));

	const ids = async (...of: string[]) => {
		const pins = await w.settled("pins");
		return of.map((name) => named(pins, name).id);
	};
	/** Plan and Draft as the group Work, with an uplink to Ann. */
	const grouped = async () => {
		const notes = await ids("Plan", "Draft");
		const { id } = await w.as(({ edit }, ctx) => edit.groupNotes({ notes, name: "Work" }, ctx));
		await w.as(({ edit }, ctx) => edit.link({ a: id, b: ann }, ctx));
		await h.there(GROUP);
		await h.fit();
		return id;
	};
	const undo = () => h.gridKey("z", { meta: true });
	const isLinked = (id: string) =>
		w.settled("links", (links) => links.some(({ a, b }) => [a, b].includes(id) && [a, b].includes(ann)));

	it("groups all that are selected from the menu of one, and puts more in by the arrows and a press", async () => {
		await h.select("Plan", "Draft");
		await h.menuOn(head("Draft"));
		await h.choose("Group 2 notes");
		await w.settled("groups", ([one]) => one?.notes.length === 2);
		await h.calm();
		await h.menuOn(head("Log"));
		await h.choose("Add to a group");
		const all = `${dialog("group-with")} [aria-current="true"]`;
		await h.says(all, "Plan and more");
		await h.key("ArrowDown");
		// It is the only one there is.
		await h.says(all, "Plan and more");
		await h.click(text(`${dialog("group-with")} button`, "Plan and more"));
		await w.settled("groups", ([one]) => one?.notes.length === 3);
	});
	it("keeps the tint that all have in common", async () => {
		const [plan, draft] = await ids("Plan", "Draft");
		const of = [sure(plan), sure(draft)].map((id) => ({ id, tint: "teal" as const }));
		await w.as(({ edit }, ctx) => edit.tint({ of }, ctx));
		await h.select("Plan", "Draft");
		await h.gridKey("g", { meta: true });
		await w.settled("groups", ([one]) => one?.tint === "teal");
	});
	it("names a group by two presses on its name, and opens a note of it large by its button and by two on its row", async () => {
		await grouped();
		await h.twice(`${HEAD} button`);
		await h.over("Week 2");
		await h.key("Enter");
		await w.settled("groups", ([one]) => one?.name === "Week 2");
		await h.click('[aria-label="Open Plan large"]');
		await h.there(LARGE);
		await h.gridKey("Escape");
		await h.gone(LARGE);
		await h.twice(`${row("Draft")} button`);
		await h.there(LARGE);
		await h.gridKey("Escape");
		await h.gone(LARGE);
		// The dots of a row are pressed, and nothing is dragged by them.
		await h.hover(await h.at(`${row("Draft")} button`));
		await h.click(`${row("Draft")} [data-kurowire-menu]`);
		await h.there(item("Take out of the group"));
		await h.key("Escape");
		await undo();
		await w.settled("groups", ([one]) => one?.name === "Work");
	});
	it("offers no undo beside a message any more, once its group was named or tinted since", async () => {
		const undoes = `js:[...document.querySelectorAll("[data-kurowire-toast]")].find((each) => each.textContent.includes("a group now"))?.querySelector("button:not([aria-label]):not([disabled])")`;
		const again = async () => {
			await h.select("Plan", "Draft");
			await h.gridKey("g", { meta: true });
			await h.there(undoes);
		};
		await again();
		await h.twice(`${HEAD} button`);
		await h.over("Week 3");
		await h.key("Enter");
		await h.gone(undoes);
		await undo();
		await undo();
		await w.settled("groups", ({ length }) => length === 0);
		await quiet();
		await h.calm();
		await again();
		await h.menuOn(HEAD);
		await h.click('[data-kurowire-tint="red"]');
		await h.gone(undoes);
	});
	it("moves a group and a note to another sector from their menus, and an undo brings its uplinks back too", async () => {
		const id = await grouped();
		await isLinked(id);
		await h.hover(await h.at(HEAD));
		await h.click("[data-kurowire-group-menu]");
		await h.choose("Side");
		await w.settled("groups", ([one]) => one?.sector !== "core");
		await undo();
		await w.settled("groups", ([one]) => one?.sector === "core");
		await isLinked(id);
		await h.menuOn(head("Log"));
		await h.choose("Side");
		await w.settled("pins", (pins) => named(pins, "Log").sector !== "core");
		await undo();
		await w.settled("pins", (pins) => named(pins, "Log").sector === "core");
	});
	it("takes a group apart and off by its menu, and has it back with its uplinks", async () => {
		const id = await grouped();
		await h.menuOn(HEAD);
		await h.choose("Ungroup, keep the notes");
		await w.settled("groups", ({ length }) => length === 0);
		await undo();
		await w.settled("groups", ({ length }) => length === 1);
		await isLinked(id);
		await h.calm();
		await h.menuOn(HEAD);
		await h.choose("Take all of it off the grid");
		await h.agree("remove");
		await w.settled("pins", ({ length }) => length === 1);
		await undo();
		await w.settled("groups", ([one]) => one?.notes.length === 2);
		await isLinked(id);
	});
	it("tints, and an undo of that by its message is there until it was tinted anew", async () => {
		for (const tint of ["red", "blue"]) {
			await h.menuOn(head("Log"));
			await h.click(`[data-kurowire-tint="${tint}"]`);
			await w.settled("pins", (pins) => named(pins, "Log").tint === tint);
		}
		// Moved in between: that is another step, on where it stands.
		await h.select("Log");
		await h.gridKey("ArrowDown");
		await undo();
		await undo();
		await w.settled("pins", (pins) => named(pins, "Log").tint === "red");
	});
	it("joins the note it covers most of, where it lies over two", async () => {
		await w.as(async ({ edit, read }, ctx) => {
			const at = (name: string) => named(read.pins.value, name).id;
			await edit.place(
				{
					boxes: [
						{ id: at("Plan"), x: 0, y: 200, w: 260, h: 160, grows: false },
						{ id: at("Draft"), x: 280, y: 200, w: 260, h: 160, grows: false },
						{ id: at("Log"), x: 900, y: 0, w: 480, h: 420, grows: false },
					],
				},
				ctx,
			);
		});
		await nap(200);
		await h.fit();
		const zoom = (await h.box(card("Log"))).width / 480;
		const [from, plan] = [await h.at(head("Log")), await h.box(card("Plan"))];
		const log = await h.box(card("Log"));
		// Its head above both, all of Plan under it and a half of Draft.
		const to = { x: plan.left - 60 * zoom + (from.x - log.left), y: plan.top - 120 * zoom + (from.y - log.top) };
		await h.hover(from);
		await h.grab(from);
		await h.carry(from, to);
		await h.says("[data-kurowire-joins]", "Group with Plan");
		await h.drop(to);
		const [plan2, log2] = await ids("Plan", "Log");
		await w.settled("groups", ([one]) => one?.notes.join() === [plan2, log2].join());
	});
	it("exports one from its menu, and says of a board that it can't be", async () => {
		await h.menuOn(head("Log"));
		await h.choose("Export");
		await h.says(dialog("export"), "Log.md");
		await h.key("Escape");
		await h.gone(dialog("export"));
		const thing = await w.asServer(async (ctx) => {
			const by = { kind: "person", person: w.owner.person } as const;
			const things = await ctx.get(Things, {});
			return (await makeThing(things, BoardKind, { workspace: w.home, name: "Sketch", input: {}, by }, ctx)).thing;
		});
		const at = { sector: "core", x: 960, y: 700, w: 380, h: 300 };
		await w.as(({ edit }, ctx) => edit.pin({ ...at, thing, kind: BoardKind.name, name: "Sketch" }, ctx));
		await h.there(card("Sketch"));
		await h.calm();
		await h.menuOn(head("Sketch"));
		await h.choose("Export");
		await h.says(dialog("export"), "Left out: Sketch. Only documents can be exported");
		assert.equal(await h.has(submit("export")), false);
		await h.key("Escape");
		await h.gone(dialog("export"));
	});
	it("presses nothing with the hand, on a card either", async () => {
		await h.gridKey("h");
		const was = await h.view();
		const at = await h.at(head("Log"));
		await h.point(at);
		await nap(150);
		assert.deepEqual([await h.count(SELECTED), await h.view()], [0, was]);
		await h.gridKey("v");
		await h.point(at);
		await h.there(`${SELECTED}${card("Log")}`);
	});
});

describe("what is in sight, on a page that is busy", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	const LONG = Array.from({ length: 40 }, (_, n) => `Line ${n}.`).join("\n\n");
	before(async () => {
		d = await desk();
		({ h } = d);
		const question = { question: "Is it good?", choices: ["Yes", "No"], suggested: [] };
		const asks = call("ask_person", { about: "Plan", questions: [question] } as never);
		const cy = await d.w.add("Cy", [LONG, asks, "I asked."], { x: 0, y: 0 });
		await d.w.tell(cy, "Tell");
		await d.w.heard(cy, /Line 39/u);
		await d.w.tell(cy, "Ask");
		await d.w.heard(cy, /I asked/u);
		// As a browser does that had no time to tell of the first before the second: both come in one call, the older first.
		await h.page.browser.call("Page.addScriptToEvaluateOnNewDocument", {
			source: `window.IntersectionObserver = class extends IntersectionObserver {
				constructor(tell, how) {
					let all = [], wait;
					super((some, by) => {
						all.push(...some);
						wait ??= setTimeout(() => { const told = all; all = []; wait = undefined; tell(told, by); }, 500);
					}, how);
				}
			};`,
		});
		await h.page.browser.reload();
		await h.there(card("Cy"));
		await h.fit();
	});
	after(() => d?.close());

	it("keeps a card's conversation where it went out of sight and came back at once", async () => {
		const shows = `document.querySelector('${card("Cy")} [data-shows]')?.dataset.shows`;
		await h.see(`${shows} === "shown"`);
		const bare = await h.bare();
		await h.wheel(bare, { down: 4000 });
		await nap(120);
		await h.wheel(bare, { down: -4000 });
		await nap(1500);
		assert.equal(await h.js(shows), "shown", "it stands there empty");
	});
	it("doesn't say that a question is further down where one is back at it", async () => {
		const away = `${card("Cy")} [data-kurowire-to-question]`;
		// It stands on its end: that is 0, and what was said before is further up.
		const scrolls = (to: string) =>
			h.js(
				`(() => { const one = document.querySelector('${card("Cy")} [data-kurowire-still]'); one.scrollTo({ top: ${to}, behavior: "instant" }); })()`,
			);
		await h.there(`${card("Cy")} [data-kurowire-dock]`);
		await scrolls("-one.scrollHeight");
		await h.there(away);
		await scrolls("0");
		await h.gone(away);
		await nap(700);
		await scrolls("-one.scrollHeight");
		await nap(120);
		await scrolls("0");
		await nap(1200);
		assert.equal(await h.has(away), false, "it is in sight");
	});
	it("wrote no error to the page", () => noErrors(h));
});
