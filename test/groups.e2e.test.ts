// Notes put on one card and out of it by hand: dragged, by menus and by keys alone, each taken back in one step; tinted;
// and written out as files.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { card, dialog, EDITOR, head, item, NOTE, onMessage, submit, text } from "./elements.ts";
import { type Hands, noErrors, type Point } from "./hands.ts";
import type { World } from "./kit.ts";

const GROUP = "[data-kurowire-group]";
const OPEN = "[data-kurowire-open-note]";
const JOINS = "[data-kurowire-joins]";
const row = (name: string) => `[data-kurowire-note-row="${name}"]`;
const press = (name: string) => `${row(name)} button`;
/** For how long a hand rests on a note that means it. */
const REST = 700;

describe("notes on one card, by hand", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	before(async () => {
		d = await desk();
		({ h, w } = d);
	});
	after(async () => {
		noErrors(h);
		await d.close();
	});
	/** The notes afresh, each on a card of its own, side by side. */
	beforeEach(async () => {
		await h.key("Escape");
		await w.as(async ({ edit, read }, ctx) => {
			const ids = read.pins.value.map(({ id }) => id);
			if (ids.length > 0) {
				await edit.remove({ ids, archive: true }, ctx);
			}
			for (const [at, name] of ["Plan", "Draft", "Log"].entries()) {
				const scope = name === "Draft" ? "linked" : "grid";
				await edit.addNote(
					{ name, text: `# ${name}\n\nWords of ${name}.`, scope, x: at * 480, y: 0, w: 380, h: 420 },
					ctx,
				);
			}
		});
		await h.thereAre(3, NOTE);
		await h.fit();
	});
	const groups = (count: number) => w.settled("groups", ({ length }) => length === count);
	/** The names in the only group, in their order. */
	const names = async (...wanted: string[]) => {
		const pins = await w.settled("pins");
		const nameOf = (id: string) => pins.find((pin) => pin.id === id)?.name ?? "";
		const [group] = await w.settled("groups", ([one]) => one?.notes.map(nameOf).join() === wanted.join());
		return sure(group);
	};
	/** A spot in the middle of card `name`. */
	const on = async (name: string): Promise<Point> => {
		const { left, top, width, height } = await h.box(card(name));
		return { x: left + width / 2, y: top + height * 0.6 };
	};
	const grouped = async (...of: string[]) => {
		const pins = await w.settled("pins");
		const notes = of.map((name) => sure(pins.find((pin) => pin.name === name)).id);
		await w.as(({ edit }, ctx) => edit.groupNotes({ notes, name: "Work" }, ctx));
		await h.there(GROUP);
		await h.fit();
	};

	it("groups a note with the one it rests on, which it says before one lets go, and one undo brings all back", async () => {
		const at = (await w.settled("pins")).map(({ name: of, x, y }) => [of, x, y]);
		const [from, to] = [await h.at(head("Draft")), await on("Plan")];
		await h.hover(from);
		await h.grab(from);
		await h.carry(from, to);
		await h.there(JOINS);
		assert.equal(await h.words(JOINS), "Group with Plan");
		await h.drop(to);
		const { scope, name } = await names("Plan", "Draft");
		assert.deepEqual([scope, name], ["grid", "Plan and more"]);
		await h.there(onMessage("Draft grouped with Plan. Every agent on this grid now sees Draft"));
		await h.there(row("Draft"));
		await h.gone(JOINS);
		await h.gone(`${card("Draft")} header [data-kurowire-scope]`);
		await h.gridKey("z", { meta: true });
		await groups(0);
		assert.deepEqual(
			(await w.settled("pins")).map(({ name: of, x, y }) => [of, x, y]),
			at,
		);
		await h.gridKey("z", { meta: true, shift: true });
		await names("Plan", "Draft");
	});
	it("groups nothing that is only moved past a note, laid partly over it, or let go after Escape", async () => {
		const [from, over] = [await h.at(head("Draft")), await on("Plan")];
		const { left, bottom } = await h.box(card("Plan"));
		// Over its middle and on, without a rest; then its corner over the note, the pointer beside it.
		await h.drag(from, [over, { x: left + 40, y: bottom + 60 }]);
		await w.settled("pins", (all) => all.some(({ name, x }) => name === "Draft" && x < 400));
		await nap(REST);
		assert.equal((await w.settled("groups")).length, 0);
		await h.gridKey("z", { meta: true });
		await w.settled("pins", (all) => all.some(({ name, x }) => name === "Draft" && x === 480));
		await h.fit();
		// Laid over it and let go at once, it lies there: only a rest means the note under it.
		await h.drag(await h.at(head("Draft")), [await on("Plan")]);
		await w.settled("pins", (all) => all.some(({ name, x }) => name === "Draft" && x < 400));
		assert.equal((await w.settled("groups")).length, 0);
		await h.gridKey("z", { meta: true });
		await w.settled("pins", (all) => all.some(({ name, x }) => name === "Draft" && x === 480));
		await h.fit();
		const again = await h.at(head("Draft"));
		const plan = await on("Plan");
		await h.hover(again);
		await h.grab(again);
		await h.carry(again, plan);
		await h.there(JOINS);
		await h.key("Escape");
		await h.gone(JOINS);
		await h.drop(plan);
		await nap(200);
		assert.equal((await w.settled("groups")).length, 0);
		assert.ok(
			(await w.settled("pins")).some(({ name, x }) => name === "Draft" && x === 480),
			"it is where it was",
		);
	});
	it("takes a note into a group at once, orders it there, and lets it out where it is dropped", async () => {
		await grouped("Plan", "Draft");
		const list = await h.at(press("Draft"));
		await h.drag(await h.at(head("Log")), [{ x: list.x, y: list.y - 6 }]);
		await names("Plan", "Log", "Draft");
		await h.there(onMessage("Log put into Work"));
		await h.there(`[data-kurowire-open-note="Log"]`);
		await h.gone(JOINS);
		// Up in the list.
		const first = await h.at(press("Plan"));
		await h.drag(await h.at(press("Draft")), [{ x: first.x, y: first.y - 8 }]);
		await names("Draft", "Plan", "Log");
		// A press after a drag is still one.
		await h.click(press("Plan"));
		await h.says(OPEN, "Words of Plan");
		const { left, bottom } = await h.box(GROUP);
		const out = { x: left + 160, y: bottom + 60 };
		const log = await h.at(press("Log"));
		await h.hover(log);
		await h.grab(log);
		await h.carry(log, out);
		await h.there("[data-kurowire-landing]");
		await h.drop(out);
		await names("Draft", "Plan");
		await h.there(`${card("Log")} header`);
		const dropped = await h.box(`${card("Log")} header`);
		assert.ok(
			Math.abs(dropped.left + 40 - out.x) < 60 && Math.abs(dropped.top + 12 - out.y) < 40,
			"where it was let go",
		);
		// The last but one out: there is no group any more.
		await h.drag(await h.at(press("Draft")), [{ x: out.x + 420, y: out.y }]);
		await groups(0);
		assert.equal((await w.settled("pins")).find(({ name }) => name === "Draft")?.scope, "linked");
		await h.gridKey("z", { meta: true });
		await names("Draft", "Plan");
	});
	it("does all of it by the keys alone: with a note, up and down, open, out and apart", async () => {
		// The menu of Draft, from its button.
		await h.focus(`${card("Draft")} [data-kurowire-menu]`);
		await h.key("Enter");
		await h.there(item("Add to a group"));
		await h.key("a");
		await h.key("Enter");
		await h.there(dialog("group-with"));
		await nap(150);
		await h.write("nobody");
		await h.says(dialog("group-with"), "None by that name in this sector");
		await h.over("pla");
		await h.key("Enter");
		await names("Plan", "Draft");
		await h.focus(press("Draft"));
		await h.key("ArrowUp");
		assert.equal(await h.js("document.activeElement.textContent"), "Plan");
		await h.key("Enter");
		await h.says(OPEN, "Words of Plan");
		await h.key("ArrowDown", { alt: true });
		await names("Draft", "Plan");
		await h.gridKey("G", { meta: true, shift: true });
		await groups(0);
		// Several that are selected, by the key cells have.
		await h.select("Plan", "Log");
		await h.gridKey("g", { meta: true });
		await names("Plan", "Log");
		await h.gridKey("z", { meta: true });
		await groups(0);
	});
	it("is renamed and seen as one, by its menu, and goes off the grid only once one says so, and back whole", async () => {
		await grouped("Plan", "Draft");
		await h.menuOn("[data-kurowire-group-head]");
		await h.choose("Rename");
		await h.there(dialog("rename-group"));
		await h.over("Week 1");
		await h.click(submit("rename-group"));
		await w.settled("groups", ([one]) => one?.name === "Week 1");
		await h.click(`${GROUP} [data-kurowire-scope]`);
		await h.gone(item("Global"));
		await h.choose("Linked");
		await w.settled("groups", ([one]) => one?.scope === "linked");
		await h.click(`${GROUP} [data-kurowire-group-head] strong, ${GROUP} [data-kurowire-group-head]`);
		await h.gridKey("Backspace");
		await h.there(dialog("remove"));
		await h.says(dialog("remove"), "Week 1 and its 2 notes");
		await h.agree("remove");
		await groups(0);
		assert.equal((await w.settled("pins", ({ length }) => length === 1)).length, 1);
		await h.gridKey("z", { meta: true });
		const group = await names("Plan", "Draft");
		assert.deepEqual([group.name, group.scope], ["Week 1", "linked"]);
		// A note's own menu, on its row.
		await h.menuOn(press("Draft"));
		await h.choose("Take out of the group");
		await groups(0);
		await h.gridKey("z", { meta: true });
		await names("Plan", "Draft");
		await h.menuOn("[data-kurowire-group-head]");
		await h.choose("Delete 2 notes");
		await h.says(dialog("delete-notes"), "Plan and Draft");
		await h.key("Escape");
	});
	it("shows its list alone where it is narrow, a note over it with a way back, and from afar its name and how many", async () => {
		await grouped("Plan", "Draft");
		const corner = await h.at("[data-kurowire-group-corner]");
		await h.there(OPEN);
		await h.drag(corner, [{ x: corner.x - 260, y: corner.y }]);
		await w.settled("groups", ([one]) => (one?.w ?? 0) < 520);
		await h.gone(OPEN);
		await h.click(press("Draft"));
		await h.says(OPEN, "Words of Draft");
		await h.gone(row("Plan"));
		await h.click("[data-kurowire-group-back]");
		await h.there(row("Plan"));
		for (let steps = 0; steps < 7; steps++) {
			await h.gridKey("-");
		}
		await h.there(`${GROUP}[data-far]`);
		assert.ok((await h.words(GROUP)).includes("Work2 notes"));
		await h.fit();
	});
	it("keeps what one writes in it while a note is put beside it", async () => {
		await grouped("Plan", "Draft");
		await h.click(press("Plan"));
		await h.click(text(`${OPEN} button`, "Edit"));
		const words = EDITOR.replace(NOTE, OPEN).replace(`'${NOTE} *'`, `'${OPEN} *'`);
		await h.there(`${words}?.querySelector("[contenteditable]")`);
		const { left, top } = await h.box(`${words}?.querySelector("[contenteditable]")`);
		await h.point({ x: left + 60, y: top + 12 });
		await h.write("First ");
		const pins = await w.settled("pins");
		await w.as(({ edit, read }, ctx) =>
			edit.groupNotes(
				{ notes: [sure(pins.find(({ name }) => name === "Log")).id], into: sure(read.groups.value[0]).id },
				ctx,
			),
		);
		await h.there(row("Log"));
		await h.write("second");
		await h.see(`${words.slice(3)}?.textContent.includes("First second")`);
		await h.key("Escape");
	});
	it("tints one, several and a group by a row of dots, with a name for each, and takes it back", async () => {
		await h.select("Plan", "Log");
		await h.menuOn(head("Log"));
		const dot = '[data-kurowire-tint="teal"]';
		await h.hover(await h.at(dot));
		await h.see(
			`getComputedStyle(document.querySelector('${dot}').querySelector("span span:last-child")).visibility === "visible"`,
		);
		await h.click(dot);
		const tints = async (...wanted: (string | undefined)[]) =>
			w.settled(
				"pins",
				(all) => all.map(({ tint }) => tint ?? "").join() === wanted.map((each) => each ?? "").join(),
			);
		await tints("teal", undefined, "teal");
		const paper = (name: string) =>
			h.js<string>(`getComputedStyle(document.querySelector('${card(name)}')).backgroundColor`);
		assert.notEqual(await paper("Plan"), await paper("Draft"));
		assert.equal(await paper("Plan"), await paper("Log"));
		await h.gridKey("z", { meta: true });
		await tints(undefined, undefined, undefined);
		// All that is selected is meant by the rest of that menu, too, and it says how many.
		await h.menuOn(head("Log"));
		await h.choose("Take 2 notes off the grid");
		await h.says(dialog("remove"), "2 notes");
		await h.key("Escape");
		await h.gone(dialog("remove"));
		await grouped("Plan", "Draft");
		await h.menuOn("[data-kurowire-group-head]");
		await h.click('[data-kurowire-tint="red"]');
		await w.settled("groups", ([one]) => one?.tint === "red");
		await h.there(`${GROUP}[data-tint="red"]`);
	});
	it("goes to another sector by a drag on its row, with all in it, and an undo brings it back where it stood", async () => {
		const { id } = await w.as(({ edit }, ctx) =>
			edit.openSector({ name: `Side ${Date.now()}`, kind: "shared" }, ctx),
		);
		await grouped("Plan", "Draft");
		const [was] = await groups(1);
		await h.drag(await h.at("[data-kurowire-group-head]"), [await h.at(`[data-kurowire-to-sector="${id}"]`)], {
			hold: 200,
		});
		await w.settled("groups", ([one]) => one?.sector === id);
		assert.equal((await w.settled("pins")).filter(({ sector }) => sector === id).length, 2);
		await h.gridKey("z", { meta: true });
		const [now] = await w.settled("groups", ([one]) => one?.sector === "core" && one.x === sure(was).x);
		assert.deepEqual(now, was);
		// Once it is gone with that sector, there is nothing of it to take back, and nobody says there was.
		await h.gridKey("Z", { meta: true, shift: true });
		await w.settled("groups", ([one]) => one?.sector === id);
		await w.as(({ edit }, ctx) => edit.closeSector({ id }, ctx));
		await h.gone(GROUP);
		await h.gridKey("z", { meta: true });
		await h.there(text("[data-kurowire-toast]", "Nothing to undo"));
	});
	it("writes a group out as a folder of files, and names what is there before that is replaced", async () => {
		await grouped("Plan", "Draft");
		const out = async () => {
			await h.menuOn("[data-kurowire-group-head]");
			await h.choose("Export");
			await h.there(dialog("export"));
			await h.says(dialog("export"), "Work/Plan.md and Work/Draft.md");
		};
		await out();
		await h.click(submit("export"));
		await h.gone(dialog("export"));
		await h.there(onMessage("2 notes exported to").replace('?.querySelector("button:not([aria-label])")', ""));
		const file = join(w.folder, "Work", "Plan.md");
		assert.equal(await readFile(file, "utf8"), "# Plan\n\nWords of Plan.");
		await writeFile(file, "Mine");
		await out();
		await h.there("[data-kurowire-replaces]");
		await h.says(dialog("export"), "Replace 2 files");
		await h.key("Escape");
		await h.gone(dialog("export"));
		assert.equal(await readFile(file, "utf8"), "Mine");
		await out();
		await h.click(submit("export"));
		await h.gone(dialog("export"));
		assert.match(await readFile(file, "utf8"), /Words of Plan/u);
	});
});

describe("notes on one card, for who only looks", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	before(async () => {
		d = await desk({ looksOnly: true });
	});
	after(() => d.close());
	it("are opened one by one, and neither moved nor changed", async () => {
		const { h, w } = d;
		await w.as(async ({ edit }, ctx) => {
			const ids: string[] = [];
			for (const name of ["Plan", "Draft"]) {
				ids.push((await edit.addNote({ name, text: `Words of ${name}.` }, ctx)).id);
			}
			await edit.groupNotes({ notes: ids }, ctx);
		});
		await h.there(GROUP);
		await h.fit();
		await h.click(press("Draft"));
		await h.says(OPEN, "Words of Draft");
		await h.gone("[data-kurowire-group-menu]");
		const from = await h.at(press("Draft"));
		await h.drag(from, [{ x: from.x, y: from.y + 400 }]);
		await nap(300);
		assert.equal((await w.settled("groups"))[0]?.notes.length, 2);
		noErrors(h);
	});
});
