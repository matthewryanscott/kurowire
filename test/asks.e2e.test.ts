// What asks before it is done: whatever ends work under way or can't be undone in full. Each says what it does by name,
// and changes nothing on the way out. What an undo brings back is done at once.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import type { Sector } from "../shapes.ts";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { CELL, card, countOf, dialog, head, item, member, sectorRow, submit, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { assign, call, run, type World } from "./kit.ts";
import { named } from "./lists.ts";

const LONG = call("bash", { command: "sleep 90" });
const BAR = "[data-kurowire-sector-bar]";

describe("what asks first", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	let side: Sector;
	const menu = async (name: string, words: string) => {
		await h.menuOn(head(name));
		await h.choose(words);
	};
	const works = async (...names: string[]) => {
		for (const name of names) {
			await h.see(`document.querySelector('${card(name)}')?.dataset.tone === "working"`);
		}
	};
	/** What `open` does asks in dialog `name`, which says all of `words`; Escape and Enter leave it at that. */
	const asks = async (name: string, open: () => Promise<unknown>, ...words: string[]) => {
		const agents = await w.agents();
		for (const key of ["Escape", "Enter"]) {
			await open();
			for (const each of words) {
				await h.says(dialog(name), each);
			}
			await h.key(key);
			await h.gone(dialog(name));
		}
		assert.deepEqual(await w.agents(), agents);
		await open();
		await h.there(dialog(name));
	};

	before(async () => {
		d = await desk();
		({ h, w } = d);
		side = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
		const boss = await w.add("Boss", [assign([{ to: "Ann", title: "Long job", details: "x" }]), LONG, "ok", "ok"], {
			operator: true,
			x: 0,
			y: 0,
		});
		const ann = await w.add("Ann", [LONG, LONG, LONG, LONG], { x: 520, y: 0 });
		await w.add("Bob", ["ok"], { x: 1040, y: 0 });
		await w.as(({ edit }, ctx) =>
			edit.putDaemon({ name: "Report", prompt: "Say", to: ann, rule: { kind: "every", minutes: 60 } }, ctx),
		);
		await w.tell(boss, "Go");
		await w.settled("tasks", (tasks) => tasks.length === 1);
		await works("Boss", "Ann");
	});
	beforeEach(() => h.calm());
	after(() => d?.close());

	it("moves an agent at work only once one says so, by its menu, by a drag and by an undo", async () => {
		const sector = async () => (await w.agent("Ann")).sector;
		await asks("move", () => menu("Ann", "Side…"), "Ann is at work", "the branch side", "the project's folder");
		await h.key("Escape");
		await h.calm();
		await h.drag(await h.at(head("Ann")), [await h.at(sectorRow("Side"))], { hold: 200 });
		await h.there(dialog("move"));
		assert.equal(await sector(), "core");
		await h.click(submit("move"));
		await w.settled("agents", (all) => named(all, "Ann").sector === side.id);
		await h.gridKey("z", { meta: true });
		await h.says(dialog("move"), "Move Ann to Core?");
		await h.key("Escape");
		await h.gone(dialog("move"));
		assert.equal(await sector(), side.id);
		// It is still the step an undo takes back.
		await h.gridKey("z", { meta: true });
		await h.click(submit("move"));
		await w.settled("agents", (all) => named(all, "Ann").sector === "core");
		const { x, y } = await w.agent("Ann");
		assert.deepEqual([x, y], [520, 0], "it isn't where it was");
	});
	it("moves one that rests at once, and an undo puts it back in its cell", async () => {
		const bob = await w.agent("Bob");
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Pair", members: [bob.id] }, ctx));
		const [cell] = await w.settled("cells", (all) => all.length === 1);
		await w.add("Cy", ["ok"], { cell: sure(cell).id });
		await h.there(member("Bob"));
		await h.calm();
		await h.click(`${member("Bob")} [data-kurowire-menu]`);
		await h.there(item("Side"));
		assert.equal(await h.words(item("Side")), "Side");
		await h.choose("Side");
		await w.settled("agents", (all) => named(all, "Bob").sector === side.id);
		await h.gridKey("z", { meta: true });
		await w.settled("agents", (all) => named(all, "Bob").cell === sure(cell).id);
	});
	it("puts agents grouped anew back in the cell they were in", async () => {
		const [was] = await w.settled("cells", (all) => all.length === 1);
		await h.click(`${CELL} header`);
		await h.click(`${member("Bob")} button`);
		await h.click(`${member("Cy")} button`, { shift: true });
		await h.gridKey("g", { meta: true });
		await w.settled("cells", (all) => all.length === 1 && sure(all[0]).id !== sure(was).id);
		await h.gridKey("z", { meta: true });
		const [now] = await w.settled("cells", (all) => all.length === 1 && sure(all[0]).id === sure(was).id);
		assert.deepEqual(now, was);
		const inIt = (await w.agents()).filter(({ cell }) => cell === sure(was).id).map(({ name }) => name);
		assert.deepEqual(inIt.toSorted(), ["Bob", "Cy"]);
	});
	it("removes who is at work only once one says so, by the menu and by the key", async () => {
		const says = ["Ann is at work. Its run ends", "“Long job” ends without an answer, and Boss is told", "“Report”"];
		await asks("remove", () => menu("Ann", "Remove Ann…"), ...says, "Undo puts Ann back on the grid, but not");
		await h.key("Escape");
		await h.gone(dialog("remove"));
		const byKey = async () => {
			await h.click(head("Ann"));
			await h.key("Backspace");
		};
		await asks("remove", byKey, ...says);
		await h.key("Escape");
		await h.gone(dialog("remove"));
		await asks(
			"remove",
			() => menu("Boss", "Remove Boss…"),
			"Ann goes on with “Long job”, but the answer reaches nobody",
		);
		await h.key("Escape");
	});
	it("takes one off the grid only once one says so where a task or a daemon ends with that", async () => {
		await asks(
			"remove",
			() => menu("Ann", "Take off the grid, keep the session…"),
			"Take Ann off the grid?",
			"Ann is at work and goes on, in its own session",
			"“Long job” ends without an answer",
			"but not the tasks and the daemon",
		);
		await h.key("Escape");
	});
	it("takes one at work off, and puts it back, only once one says so where its folder changes with that", async () => {
		const fay = await w.add("Fay", [LONG, "ok"], { sector: side.id, x: 520, y: 0 });
		await w.tell(fay, "Work");
		await h.click(sectorRow("Side"));
		await works("Fay");
		await asks(
			"remove",
			() => menu("Fay", "Take off the grid, keep the session…"),
			"Fay is at work and goes on, in its own session",
			"From the next step on Fay works in the project's folder",
			"What it changed so far stays where it is",
			"Undo puts Fay back on the grid.",
		);
		await h.shot("take-off");
		await h.click(submit("remove"));
		await h.there(text("[data-kurowire-toast]", `Fay taken off the grid. Now working in ${w.folder}`));
		await h.gone(card("Fay"));
		const back = () => h.gridKey("z", { meta: true });
		await back();
		await h.says(
			dialog("back"),
			"Fay is at work, and goes on in the folder of the branch side from the next step on",
		);
		await h.shot("put-back");
		await h.key("Escape");
		await h.gone(dialog("back"));
		assert.equal(
			(await w.agents()).some(({ id }) => id === fay),
			false,
		);
		await back();
		await h.click(submit("back"));
		await h.there(card("Fay"));
		assert.equal(sure(await w.worksIn(fay)).folder, side.workdir);
		await w.as(({ edit }, ctx) => edit.remove({ ids: [fay], archive: true }, ctx));
		await h.click(sectorRow("Core"));
	});
	it("removes who rests at once, and asks when that is done again and it works by then", async () => {
		await w.as(({ edit }, ctx) => edit.addAgent({ name: "Dee", x: 0, y: 640 }, ctx));
		const dee = await w.agent("Dee");
		await w.scripted(dee.id, [LONG, "ok"]);
		await h.calm();
		await menu("Dee", "Remove Dee");
		await h.gone(card("Dee"));
		assert.equal(await h.count("[data-kurowire-dialog]"), 0);
		await h.gridKey("z", { meta: true });
		await h.there(card("Dee"));
		await w.tell(dee.id, "Work");
		await works("Dee");
		await h.gridKey("z", { meta: true, shift: true });
		await h.says(dialog("remove"), "Dee is at work. Its run ends");
		await h.click(submit("remove"));
		await h.gone(card("Dee"));
	});
	it("stops only once one says so, and says who goes on by what it still waits for", async () => {
		await asks("stop", () => menu("Boss", "Stop Boss…"), "Boss is at work", "Boss waits for Ann too");
		await h.key("Escape");
		await h.gone(dialog("stop"));
		await works("Boss", "Ann");
		await h.select("Boss", "Ann");
		await asks("stop", () => menu("Ann", "Stop 2 agents…"), "Boss and Ann are at work. Their runs end");
		await h.key("Escape");
		await h.gone(dialog("stop"));
		await h.calm();
		await asks("stop", () => menu("Ann", "Stop Ann…"), "“Long job” ends without an answer, and Boss is told");
		await h.click(submit("stop"));
		await w.settled("tasks", ([task]) => task?.state === "cancelled");
	});
	it("says so when who was to be stopped is through meanwhile", async () => {
		await works("Boss");
		await menu("Boss", "Stop Boss…");
		await h.there(dialog("stop"));
		await w.as(async ({ edit }, ctx) => edit.stop({ ids: [(await w.agent("Boss")).id] }, ctx));
		await h.says(dialog("stop"), "Boss finished meanwhile. There is nothing to stop");
		await h.key("Escape");
	});
	it("says of a cut uplink and a dissolved cell that they are undone by a press", async () => {
		const [ann, bob] = [await w.agent("Ann"), await w.agent("Bob")];
		await w.as(({ edit }, ctx) => edit.link({ a: ann.id, b: bob.id }, ctx));
		const had = await w.settled("links", (all) => all.some(({ b }) => b === bob.id));
		await h.menuOn(`${CELL} header button`);
		await h.choose("Dissolve it");
		await h.there(text("[data-kurowire-toast]", "Pair dissolved"));
		await h.click(text("[data-kurowire-toast] button", "Undo"));
		await h.there(`${CELL} ${member("Bob")}`);
		await h.see(`${countOf("[data-kurowire-link]")} > 0`);
		await h.point(await h.onUplink());
		await h.click("[data-kurowire-cut]");
		await w.settled("links", (all) => all.length < had.length);
		await h.click(text("[data-kurowire-toast]", "Uplink cut").replace(/$/u, "?.querySelector('button')"));
		await w.settled("links", (all) => all.length === had.length);
	});
	it("offers a merge in a sector's bar once there is something to, and says what closes with it", async () => {
		const inMenu = async (words: string) => {
			await h.hover(await h.at(sectorRow("Side")));
			await h.click('[data-kurowire-sector-menu="Side"]');
			await h.choose(words);
		};
		const merging = async () => {
			await inMenu("Merge…");
			await h.there(dialog("merge"));
			await h.key("Escape");
			await h.gone(dialog("merge"));
		};
		await h.click(sectorRow("Side"));
		await h.says(BAR, "nothing to merge yet");
		assert.equal(await h.count("[data-kurowire-merge]"), 0);
		await writeFile(join(side.workdir, "b.txt"), "b\n");
		// Git is read again as the merge is looked at, not only now and then.
		await merging();
		await h.says(BAR, "1 file to commit first");
		await h.there(text(`${BAR} button`, "Merge…"));
		await run(side.workdir, "git", "add", "-A");
		await run(side.workdir, "git", "commit", "-qm", "Add b");
		await merging();
		await h.says(BAR, "1 commit to merge");
		await w.add("Eve", [LONG, "ok"], { sector: side.id, x: 0, y: 0 });
		await w.tell((await w.agent("Eve")).id, "Work");
		await works("Eve");
		await h.click("[data-kurowire-merge]");
		await h.says(dialog("merge"), "Eve is at work. Its run ends");
		await h.says(dialog("merge"), "Its folder and its branch are deleted");
		await h.see(`document.querySelector('${submit("merge")}').textContent === "Merge into main and close"`);
		await h.click('[data-kurowire-toggle="close"]');
		await h.says(dialog("merge"), "The sector stays as it is");
		assert.equal(await h.words(submit("merge")), "Merge into main");
		await h.key("Escape");
		await h.gone(dialog("merge"));
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", sector: side.id }, ctx));
		await inMenu("Close sector…");
		await h.says(dialog("close"), "Its notes go off the grid, and stay in the project");
		await h.says(dialog("close"), "Eve is at work. Its run ends");
		await h.says(dialog("close"), "1 commit");
		await h.key("Escape");
		await h.gone(dialog("close"));
		assert.equal((await w.settled("sectors")).length, 2);
	});
	it("wrote no error to the page", () => noErrors(h));
});
