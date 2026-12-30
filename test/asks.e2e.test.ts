// What asks before it is done: whatever leaves the grid, ends work under way or can't be undone in full. Each says what it
// does by name, and changes nothing on the way out.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, withTicks } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { GridKind } from "../contract.ts";
import type { Agent, Cell, Link, Pin, Sector } from "../shapes.ts";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import {
	CELL,
	card,
	countOf,
	dialog,
	found,
	head,
	item,
	member,
	onMessage,
	panel,
	sectorRow,
	submit,
	text,
} from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { assign, call, run, type World } from "./kit.ts";
import { named, sorted } from "./lists.ts";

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
		// Back in its sector first, and then where it was.
		await w.settled("agents", (all) => {
			const { sector: at, x, y } = named(all, "Ann");
			return at === "core" && x === 520 && y === 0;
		});
		await h.gridKey("z", { meta: true, shift: true });
		await h.says(dialog("move"), "Move Ann to Side?");
		await h.key("Escape");
		await h.gone(dialog("move"));
		assert.equal(await sector(), "core");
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
		await h.says(dialog("dissolve"), "stay on the grid, in the new cell");
		assert.deepEqual(await w.settled("cells"), [was]);
		await h.agree("dissolve");
		await w.settled("cells", (all) => all.length === 1 && sure(all[0]).id !== sure(was).id);
		await h.gridKey("z", { meta: true });
		await h.says(dialog("dissolve"), "Redo puts Cell 2 back");
		await h.agree("dissolve");
		const [now] = await w.settled("cells", (all) => all.length === 1 && sure(all[0]).id === sure(was).id);
		assert.deepEqual(now, was);
		const inIt = (await w.agents()).filter(({ cell }) => cell === sure(was).id).map(({ name }) => name);
		assert.deepEqual(inIt.toSorted(), ["Bob", "Cy"]);
	});
	it("says what ends with who is at work, by the menu and by the key", async () => {
		const says = ["Ann is at work. Its run ends", "“Long job” ends without an answer, and Boss is told", "“Report”"];
		await asks(
			"remove",
			() => menu("Ann", "Remove Ann…"),
			...says,
			"Undo puts Ann back on the grid as before",
			"but not the work under way, the tasks and the daemon",
		);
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
	it("says which tasks and daemons end with one that is taken off and kept", async () => {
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
	it("says where one works that is taken off and kept, and asks as it is put back in the middle of that", async () => {
		const fay = await w.add("Fay", [LONG, "ok"], { sector: side.id, x: 520, y: 0 });
		await w.tell(fay, "Work");
		await h.click(sectorRow("Side"));
		await works("Fay");
		// From its first drawing on: whether it can be pressed, and where the dialog ends.
		await h.js(`(() => {
			window.drawn = [];
			new MutationObserver(() => {
				const all = document.querySelector('${dialog("remove")}');
				const button = document.querySelector('${submit("remove")}');
				if (button) window.drawn.push([button.disabled, all.offsetTop + all.offsetHeight]);
			}).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
		})()`);
		await asks(
			"remove",
			() => menu("Fay", "Take off the grid, keep the session…"),
			"Fay is at work and goes on, in its own session",
			"From the next step on Fay works in the project's folder",
			"What it changed so far stays where it is",
			"Undo puts Fay back on the grid as before, with its role and its uplinks.",
		);
		await h.shot("take-off");
		// Where it works then is the server's to say: nothing can be pressed before, nor moves as it is said.
		const drawn = await h.js<[isOff: boolean, end: number][]>("window.drawn");
		assert.deepEqual([drawn[0]?.[0], drawn.at(-1)?.[0]], [true, false]);
		const [open, known] = [drawn.findLast(([isOff]) => isOff), drawn.at(-1)];
		assert.ok(Math.abs(sure(open)[1] - sure(known)[1]) <= 1, JSON.stringify(drawn));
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
	it("says that who gave a task hears of its end only later while the grid is frozen", async () => {
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: true }, ctx));
		await h.there("[data-kurowire-unfreeze]");
		await menu("Ann", "Stop Ann…");
		await h.says(dialog("stop"), "Boss is told once you unfreeze the grid");
		await h.says(dialog("stop"), "Yours go back to where you wrote them");
		await h.key("Escape");
		await h.gone(dialog("stop"));
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: false }, ctx));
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
	it("says of a cut uplink, which goes at once, and a dissolved cell that they are undone by a press", async () => {
		const [ann, bob] = [await w.agent("Ann"), await w.agent("Bob")];
		await w.as(({ edit }, ctx) => edit.link({ a: ann.id, b: bob.id }, ctx));
		const had = await w.settled("links", (all) => all.some(({ b }) => b === bob.id));
		await h.menuOn(`${CELL} header button`);
		await h.choose("Dissolve it");
		await h.agree("dissolve");
		await h.there(text("[data-kurowire-toast]", "Pair dissolved"));
		await h.click(onMessage("Pair dissolved"));
		await h.there(`${CELL} ${member("Bob")}`);
		await h.see(`${countOf("[data-kurowire-link]")} > 0`);
		await h.point(await h.onUplink());
		await h.click("[data-kurowire-cut]");
		await w.settled("links", (all) => all.length < had.length);
		await h.click(onMessage("Uplink cut"));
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
		await h.says(BAR, "Nothing to merge yet");
		assert.equal(await h.count("[data-kurowire-merge]"), 0);
		await writeFile(join(side.workdir, "b.txt"), "b\n");
		// Git is read again as the merge is looked at, not only now and then.
		await merging();
		await h.there(`${BAR} [aria-label^="1 changed file"]`);
		await h.there(text(`${BAR} button`, "Merge…"));
		await run(side.workdir, "git", "add", "-A");
		await run(side.workdir, "git", "commit", "-qm", "Add b");
		await merging();
		await h.there(`${BAR} [aria-label^="1 commit to merge"]`);
		await w.add("Eve", [LONG, "ok"], { sector: side.id, x: 0, y: 0 });
		await w.tell((await w.agent("Eve")).id, "Work");
		await works("Eve");
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", sector: side.id }, ctx));
		await h.click("[data-kurowire-merge]");
		await h.says(dialog("merge"), "Eve is at work. Its run ends");
		await h.says(dialog("merge"), "Its folder and its branch are deleted");
		await h.says(dialog("merge"), "Its notes go off the grid, and stay in the project");
		await h.see(`document.querySelector('${submit("merge")}').textContent === "Merge into main and close"`);
		await h.click('[data-kurowire-toggle="close"]');
		await h.says(dialog("merge"), "The sector stays as it is");
		assert.equal(await h.words(submit("merge")), "Merge into main");
		await h.key("Escape");
		await h.gone(dialog("merge"));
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

describe("what changes while it asks, and what is undone", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const toast = (words: string) => text("[data-kurowire-toast]", words);
	const names = async () => (await w.agents()).map(({ name }) => name).toSorted();
	const remove = async (name: string) => {
		await h.click(head(name));
		await h.key("Backspace");
		await h.agree("remove");
		await h.there(toast(`${name} removed`));
	};
	before(async () => {
		d = await desk();
		({ h, w } = d);
	});
	after(() => d?.close());

	it("puts a protocol on from the start page, and Undo takes all of it off again", async () => {
		const start = '[data-kurowire-start="Research desk"]';
		await h.click(start);
		await h.there(toast("Research desk is on the grid"));
		const crew = await names();
		assert.ok(crew.length > 1);
		await h.click(onMessage("Research desk is on the grid"));
		await h.says(dialog("remove"), "This leaves no agent in Core. These go");
		await h.says(dialog("remove"), "Redo puts");
		assert.deepEqual(await names(), crew);
		await h.agree("remove");
		await w.settled("agents", (all) => all.length === 0);
		await w.settled("cells", (all) => all.length === 0);
		await w.settled("pins", (all) => all.length === 0);
		await h.there(start);
		await h.gridKey("z", { meta: true, shift: true });
		await w.settled("agents", (all) => all.length === crew.length);
		assert.deepEqual(await names(), crew);
		await h.gridKey("z", { meta: true });
		await h.agree("remove");
		await w.settled("agents", (all) => all.length === 0);
	});
	it("opens the protocols with the keys on none of them, and undoes one put on beside others", async () => {
		await w.add("Ann", ["ok"], { x: 0, y: 0 });
		await h.there(card("Ann"));
		await h.gridKey("b");
		await h.there(panel("protocols"));
		await h.key("Enter");
		await h.key("Enter");
		await h.key(" ");
		assert.deepEqual(await names(), ["Ann"]);
		await h.click('[data-kurowire-protocol="Build and review"]');
		await h.gone(panel("protocols"));
		await w.settled("agents", (all) => all.length > 1);
		await h.click(onMessage("Build and review is on the grid"));
		await h.agree("remove");
		await w.settled("agents", (all) => all.length === 1);
	});
	it("takes back what a message says by its own Undo, which goes once it can't by itself", async () => {
		for (const [index, name] of ["Bob", "Cy", "Dee"].entries()) {
			await w.add(name, ["ok"], { x: 520 * (index + 1), y: 0 });
		}
		await h.there(card("Dee"));
		await h.calm();
		await remove("Ann");
		await remove("Bob");
		await h.click(onMessage("Ann removed"));
		await h.there(card("Ann"));
		assert.deepEqual(await names(), ["Ann", "Cy", "Dee"]);
		await h.see(`${countOf("[data-kurowire-toast]")} === 0`);
		// What it was joined to is gone by then: it would come back without.
		const [cy, dee] = [await w.agent("Cy"), await w.agent("Dee")];
		await w.as(({ edit }, ctx) => edit.link({ a: cy.id, b: dee.id }, ctx));
		await h.see(`${countOf("[data-kurowire-link]")} === 1`);
		await remove("Cy");
		await h.see(`${found(onMessage("Cy removed"))}.disabled === false`);
		await remove("Dee");
		await h.see(`${found(onMessage("Cy removed"))}.disabled`);
		await h.click(onMessage("Dee removed"));
		await h.there(card("Dee"));
		await h.click(onMessage("Cy removed"));
		await h.there(card("Cy"));
		await w.settled("links", (all) => all.length === 1);
	});
	it("keeps each message where it is while others go, and nothing under a press that was one", async () => {
		await h.see(`${countOf("[data-kurowire-toast]")} === 0`);
		await h.gridKey(".");
		await h.there(toast("No agent needs you now"));
		await remove("Dee");
		// Once it is there: it comes from a little above.
		await h.at(onMessage("Dee removed"));
		const { top } = await h.box(toast("Dee removed"));
		await h.gone(toast("No agent needs you now"));
		assert.ok(Math.abs((await h.box(toast("Dee removed"))).top - top) < 1, "it moved");
		const at = await h.at(onMessage("Dee removed"));
		await h.point(at, 2);
		await h.there(card("Dee"));
		await h.there(toast("Undone: Remove Dee"));
		assert.equal(await h.count("[data-kurowire-dialog]"), 0, "the second press went through it");
		assert.equal(await h.js(`document.elementFromPoint(${at.x}, ${at.y}).closest("[data-kurowire-toast]")`), null);
	});
	it("says so when nothing is left of what it asks, and has only the way out", async () => {
		const over = async (name: string, words: string) => {
			await h.says(`${dialog(name)} [data-kurowire-over]`, words);
			assert.equal(await h.count(submit(name)), 0);
			await h.click(text(`${dialog(name)} button`, "Close"));
			await h.gone(dialog(name));
			await h.calm();
		};
		// Few enough that all of them are seen from near.
		const others = (await w.agents()).map(({ id }) => id);
		await w.as(({ edit }, ctx) => edit.remove({ ids: others, archive: true }, ctx));
		const side = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
		const atWork = async (name: string) => {
			const id = await w.add(name, [LONG, LONG, LONG], { x: 0, y: 700 });
			await w.tell(id, "Work");
			await h.see(`document.querySelector('${card(name)}')?.dataset.tone === "working"`);
			await h.calm();
			return id;
		};
		const eve = await atWork("Eve");
		const menu = async (words: string) => {
			await h.menuOn(head("Eve"));
			await h.choose(words);
		};
		await menu("Side…");
		await h.there(dialog("move"));
		await w.as(({ edit }, ctx) => edit.moveAgents({ ids: [eve], sector: side.id }, ctx));
		await over("move", "Somebody moved Eve there meanwhile");
		await w.as(({ edit }, ctx) => edit.moveAgents({ ids: [eve], sector: "core" }, ctx));
		await h.there(card("Eve"));
		await h.calm();
		await menu("Stop Eve…");
		await h.there(dialog("stop"));
		await w.as(({ edit }, ctx) => edit.remove({ ids: [eve], archive: true }, ctx));
		await over("stop", "Eve is no longer on the grid");
		const fay = await atWork("Fay");
		await h.click(head("Fay"));
		await h.key("Backspace");
		await h.there(dialog("remove"));
		await w.as(({ edit }, ctx) => edit.remove({ ids: [fay], archive: true }, ctx));
		await over("remove", "Somebody took Fay off the grid meanwhile");
		await h.hover(await h.at(sectorRow("Side")));
		await h.click('[data-kurowire-sector-menu="Side"]');
		await h.choose("Close sector…");
		await h.there(dialog("close"));
		await w.as(({ edit }, ctx) => edit.closeSector({ id: side.id }, ctx));
		await over("close", "Somebody closed it meanwhile");
	});
	it("says who goes on for a task that is to be taken back, and what became of it meanwhile", async () => {
		await w.add("Lou", [LONG], { x: 0, y: 0 });
		await w.add("Mo", [LONG], { x: 520, y: 0 });
		const kim = [assign([{ to: "Lou", title: "Sub", details: "x" }]), "Waiting for Lou.", "Done without Lou."];
		await w.add("Kim", kim, { operator: true, x: 1040, y: 0 });
		const tasks = [
			{ to: "Kim", title: "Look", details: "x" },
			{ to: "Mo", title: "Listen", details: "x" },
		];
		await w.tell(await w.add("Lead", [assign(tasks), "Asked.", "ok", "ok"], { operator: true, x: 1560, y: 0 }), "Go");
		await w.settled("tasks", (all) => all.filter(({ state }) => state === "open").length === 3);
		// One who hasn't begun can't be stopped, and would begin after that.
		await h.says(card("Lou"), "sleep 90");
		await h.calm();
		await h.gridKey("i");
		const takeBack = async (title: string) => {
			await h.click(`[data-kurowire-task="${title}"] [aria-label^="Take back"]`);
			await h.there(dialog("takeBack"));
		};
		await takeBack("Look");
		await h.says(dialog("takeBack"), "What Kim gave to others goes on: “Sub” by Lou");
		await w.as(async ({ edit }, ctx) => edit.stop({ ids: [(await w.agent("Lou")).id] }, ctx));
		await h.says(dialog("takeBack"), "Kim answered it meanwhile");
		await h.key("Escape");
		await h.gone(dialog("takeBack"));
		await takeBack("Listen");
		await w.as(async ({ edit }, ctx) => edit.remove({ ids: [(await w.agent("Mo")).id], archive: true }, ctx));
		await h.says(dialog("takeBack"), "It ended without an answer meanwhile");
		assert.equal(await h.count(submit("takeBack")), 0);
		await h.key("Escape");
		await h.gone(dialog("takeBack"));
		await h.gridKey("i");
		const left = (await w.agents()).map(({ id }) => id);
		await w.as(({ edit }, ctx) => edit.remove({ ids: left, archive: true }, ctx));
	});
	it("keeps an Undo over what is done to others, moved and grouped", async () => {
		for (const [index, name] of ["Ned", "Pat", "Sue"].entries()) {
			await w.add(name, ["ok"], { x: 520 * index, y: 0 });
		}
		await h.there(card("Sue"));
		await h.calm();
		await w.as(({ edit }, ctx) => edit.openSector({ name: "Beside", kind: "shared" }, ctx));
		await h.see(`${countOf("[data-kurowire-toast]")} === 0`);
		await remove("Ned");
		await h.menuOn(head("Pat"));
		await h.choose("Beside");
		await h.gone(card("Pat"));
		const sue = (await w.agent("Sue")).id;
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Old", members: [sue] }, ctx));
		await h.click(`${member("Sue")} button`);
		await h.gridKey("g", { meta: true });
		await h.agree("dissolve");
		await w.settled("cells", (cells) => cells.length === 1 && sure(cells[0]).name !== "Old");
		await h.click(onMessage("Ned removed"));
		await h.there(card("Ned"));
		const all = await w.agents();
		assert.equal(
			named(all, "Pat").sector === "core" || named(all, "Sue").cell === null,
			false,
			"another step was undone",
		);
		await w.as(({ edit }, ctx) => edit.remove({ ids: all.map(({ id }) => id), archive: true }, ctx));
		const [cell] = await w.settled("cells", (cells) => cells.length === 1);
		await w.as(({ edit }, ctx) => edit.dissolveCell({ id: sure(cell).id }, ctx));
	});
	it("removes a cell with who joined it while it asked, as it says", async () => {
		const [gus, hal] = [await w.add("Gus", [LONG]), await w.add("Hal", [LONG])];
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Team", members: [gus] }, ctx));
		await w.tell(gus, "Work");
		await w.tell(hal, "Work");
		await h.see(`document.querySelector('${card("Hal")}')?.dataset.tone === "working"`);
		await h.calm();
		await h.menuOn(`${CELL} header button`);
		await h.choose("Remove it and its agents…");
		await h.says(dialog("remove"), "Gus is at work. Its run ends");
		const [cell] = await w.settled("cells", (all) => all.length === 1);
		await w.as(({ edit }, ctx) => edit.updateAgent({ id: hal, cell: sure(cell).id }, ctx));
		await h.says(dialog("remove"), "Gus and Hal are at work. Their runs end");
		await h.click(submit("remove"));
		await w.settled("cells", (all) => all.length === 0);
		assert.ok((await names()).every((name) => name !== "Gus" && name !== "Hal"));
	});
	it("has every control in reach where the grid is narrow", async () => {
		const narrow = await w.as(({ edit }, ctx) => edit.openSector({ name: "A sector of some length" }, ctx));
		await w.add("Ida", ["ok"], { sector: narrow.id, x: 0, y: 0 });
		await w.add("Jo", ["ok"], { sector: narrow.id, x: 520, y: 0 });
		await writeFile(join(narrow.workdir, "b.txt"), "b\n");
		await h.click(sectorRow("A sector of some length"));
		await h.there("[data-kurowire-merge]");
		// As a page opens that is so narrow.
		await h.click('[aria-label="Fold the sectors"]');
		const size = (width: number, height: number) =>
			h.page.browser.call("Emulation.setDeviceMetricsOverride", {
				width,
				height,
				deviceScaleFactor: 1,
				mobile: false,
			});
		const wide = [
			"[data-kurowire-merge]",
			"[data-kurowire-find]",
			'[data-kurowire-tool="select"]',
			"[data-kurowire-add-agent]",
			"[data-kurowire-more]",
			"[data-kurowire-fit]",
		];
		/** Narrower than Pi's own pages go, a window has a phone's form, with a mouse too. */
		const slim = [
			"[data-kurowire-sector-name]",
			'[data-kurowire-thumb] [aria-label="Everything else"]',
			"[data-kurowire-thumb] [data-new]",
		];
		for (const [width, controls] of [
			[390, slim],
			[760, slim],
			[768, wide],
			[1024, wide],
		] as const) {
			await size(width, 844);
			for (const control of controls) {
				// Under something else it can't be pressed, and fails.
				const { x } = await h.at(control);
				assert.ok(x > 0 && x < width, `${control} is off the page at ${width}`);
			}
			await h.shot(`narrow-${width}`);
		}
		await h.page.browser.call("Emulation.clearDeviceMetricsOverride");
	});
	it("wrote no error to the page", () => noErrors(h));
});

describe("what leaves the grid", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	/** All there is on the grid. */
	const all = async () =>
		JSON.stringify([await w.agents(), await w.settled("cells"), await w.settled("pins"), await w.settled("links")]);
	const undo = () => h.gridKey("z", { meta: true });
	const redo = () => h.gridKey("z", { meta: true, shift: true });
	/** Does `open`, twice: dialog `name` says all of `words`, and nothing goes by it, nor by Enter or Escape there. */
	const asks = async (name: string, open: () => Promise<unknown>, ...words: string[]) => {
		const was = await all();
		for (const key of ["Enter", "Escape"]) {
			await open();
			for (const each of words) {
				await h.says(dialog(name), each);
			}
			await h.see('document.activeElement.textContent === "Cancel"');
			assert.equal(await all(), was);
			await h.key(key);
			await h.gone(dialog(name));
		}
		await nap(200);
		assert.equal(await all(), was);
	};
	const inMenu = (what: string, words: string) => async () => {
		await h.menuOn(what);
		await h.choose(words);
	};
	const byKey =
		(what: string, key: string, keys = {}) =>
		async () => {
			await h.click(what);
			await h.gridKey(key, keys);
		};

	before(async () => {
		d = await desk({ dark: process.env.KUROWIRE_DARK === "1" });
		({ h, w } = d);
		const boss = await w.add("Boss", ["ok"], { role: "Lead", operator: true, x: 0, y: 0 });
		const [ann, bob, cy] = [
			await w.add("Ann", ["ok"], { role: "Critic", x: 520, y: 0 }),
			await w.add("Bob", ["ok"], { x: 1040, y: 0 }),
			await w.add("Cy", ["ok"], { x: 1560, y: 0 }),
		];
		await w.as(async ({ edit }, ctx) => {
			await edit.makeCell({ name: "Team", members: [bob, cy], spawner: boss, goal: "Ship it" }, ctx);
			const { id: note } = await edit.addNote({ name: "Spec", x: 0, y: 700 }, ctx);
			await edit.link({ a: ann, b: boss }, ctx);
			await edit.link({ a: note, b: ann }, ctx);
			await edit.putDaemon({ name: "Report", prompt: "Say", to: boss, rule: { kind: "every", minutes: 60 } }, ctx);
		});
		await h.there(card("Spec"));
		await h.fit();
		if (process.env.KUROWIRE_NEON === "1") {
			await h.gridKey("N", { shift: true });
		}
	});
	beforeEach(() => h.calm());
	after(() => d?.close());

	it("asks of an agent at rest, by its menu, by the keys and as it is done again", async () => {
		const says = [
			"Its session goes to Archive",
			"Undo puts Ann back on the grid as before, with its role and its uplinks.",
		];
		await asks("remove", inMenu(head("Ann"), "Remove Ann…"), "Remove Ann?", ...says);
		await asks("remove", byKey(head("Ann"), "Backspace"), ...says);
		await asks("remove", byKey(head("Ann"), "Delete"), ...says);
		await asks(
			"remove",
			inMenu(head("Ann"), "Take off the grid, keep the session…"),
			"Take Ann off the grid?",
			"Its session stays in Pi",
		);
		const uplinks = async () => sorted((await w.settled("links")).map(linkOf));
		const had = await uplinks();
		await byKey(head("Ann"), "Backspace")();
		assert.equal(await h.words(submit("remove")), "Remove Ann");
		await h.shot("leaves-agent");
		await h.agree("remove");
		await h.gone(card("Ann"));
		await undo();
		await h.there(card("Ann"));
		await w.settled("links", (links) => links.length === 3);
		assert.deepEqual(await uplinks(), had);
		assert.equal((await w.agent("Ann")).role, "Critic");
		await asks("remove", redo, "Remove Ann?");
	});
	it("asks of a note, in few words, by its menu, by the key and as it is done again", async () => {
		const says = ["Take Spec off the grid?", "Its document stays in the project", "Undo puts Spec back on the grid"];
		await asks("remove", inMenu(head("Spec"), "Take off the grid…"), ...says);
		await asks("remove", byKey(head("Spec"), "Backspace"), ...says);
		await byKey(head("Spec"), "Backspace")();
		await h.shot("leaves-note");
		await h.agree("remove");
		await h.gone(card("Spec"));
		await undo();
		await h.there(card("Spec"));
		await w.settled("links", (links) => links.length === 3);
		await asks("remove", redo, ...says);
	});
	it("asks of a cell, whether its agents go or stay, by its menu, by the keys, and as it is made and unmade", async () => {
		const bar = `${CELL} header button`;
		await asks(
			"remove",
			inMenu(bar, "Remove it and its agents…"),
			"Remove Team and its 2 agents?",
			"Team, Bob and Cy",
		);
		await asks("remove", byKey(`${CELL} header`, "Backspace"), "Remove Team and its 2 agents?");
		const says = ["Dissolve Team?", "Bob and Cy stay on the grid, each on a card of its own", "its goal, its lead"];
		await asks("dissolve", inMenu(bar, "Dissolve it, keep the agents…"), ...says);
		await asks("dissolve", byKey(`${CELL} header`, "g", { meta: true, shift: true }), ...says);
		const [was] = await w.settled("cells");
		await byKey(`${CELL} header`, "g", { meta: true, shift: true })();
		await h.shot("leaves-dissolved");
		await h.agree("dissolve");
		await w.settled("cells", (cells) => cells.length === 0);
		await undo();
		assert.deepEqual(await w.settled("cells", (cells) => cells.length === 1), [was]);
		await asks("dissolve", redo, "Dissolve Team?");
		// Grouping makes one, and an undo takes that off again.
		await h.click(head("Ann"));
		await h.gridKey("g", { meta: true });
		await w.settled("cells", (cells) => cells.length === 2);
		await asks("dissolve", undo, "Ann stays on the grid, where they were before", "Redo puts");
		await undo();
		await h.agree("dissolve");
		await w.settled("cells", (cells) => cells.length === 1);
	});
	it("lets nothing through that is held or pressed twice, nor Enter after it", async () => {
		const was = await all();
		const held = async (key: string, code: number) => {
			for (let time = 0; time < 12; time++) {
				await h.page.browser.call("Input.dispatchKeyEvent", {
					type: "rawKeyDown",
					key,
					code: key,
					windowsVirtualKeyCode: code,
					autoRepeat: time > 0,
				});
				await nap(30);
			}
			await h.page.browser.call("Input.dispatchKeyEvent", { type: "keyUp", key, code: key });
		};
		await h.click(head("Ann"));
		await held("Delete", 46);
		await h.there(dialog("remove"));
		await held("Enter", 13);
		await h.calm();
		assert.equal(await all(), was);
		await h.click(head("Ann"));
		await h.gridKey("a", { meta: true });
		for (const key of ["Backspace", "Backspace", "Enter", "Enter", "Enter"]) {
			await h.key(key);
		}
		await h.calm();
		await nap(300);
		assert.equal(await all(), was);
		// A press on the button itself that is the second of a double click was meant for what lay there before.
		await byKey(head("Ann"), "Backspace")();
		const at = await h.at(submit("remove"));
		await h.page.browser.call("Input.dispatchMouseEvent", { ...LEFT, ...at, type: "mousePressed", clickCount: 2 });
		await h.page.browser.call("Input.dispatchMouseEvent", { ...LEFT, ...at, type: "mouseReleased", clickCount: 2 });
		await nap(300);
		await h.there(dialog("remove"));
		assert.equal(await all(), was);
	});
	it("says first that many go at once, or all of a sector, and Undo brings back who led whom", async () => {
		const was = await all();
		await h.click(head("Boss"));
		await h.gridKey("a", { meta: true });
		await h.gridKey("Backspace");
		await h.says(`${dialog("remove")} [data-kurowire-many]`, "This leaves no agent in Core. These go: Team, Boss");
		assert.equal(await h.words(submit("remove")), "Remove 4 agents, 1 note and 1 cell");
		await h.says(
			dialog("remove"),
			"as before, with their roles, their uplinks, who is an operator and the lead of Team, but not the daemon.",
		);
		await h.shot("leaves-all");
		await h.agree("remove");
		await w.settled("agents", (them) => them.length === 0);
		await undo();
		await w.settled("agents", (them) => them.length === 4);
		const parse = (json: string) => JSON.parse(json) as [Agent[], Cell[], Pin[], Link[]];
		const [[agents, cells, pins, links], [now, nowCells, nowPins, nowLinks]] = [parse(was), parse(await all())];
		const who = (them: Agent[]) =>
			them.map(({ name, role, operator, cell, x, y, spawner }) => ({ name, role, operator, cell, x, y, spawner }));
		assert.deepEqual(byName(who(now)), byName(who(agents)));
		assert.deepEqual([nowCells, nowPins], [cells, pins]);
		assert.deepEqual(sorted(nowLinks.map(linkOf)), sorted(links.map(linkOf)));
		assert.deepEqual(await w.settled("daemons"), []);
		await h.see(`${countOf("[data-kurowire-toast]")} === 0`);
		await h.select("Boss", "Ann");
		await h.gridKey("Backspace");
		await h.says(dialog("remove"), "Remove 2 agents?");
		assert.equal(await h.count("[data-kurowire-many]"), 0);
	});
	it("asks before a note is deleted with its document, says where else it is, and offers no undo", async () => {
		const add = (name: string, x: number) =>
			w.as(({ edit }, ctx) => edit.addNote({ name, text: "x", x, y: 900 }, ctx));
		const [{ id, thing }] = [await add("Roadmap", 0), await add("Ideas", 500), await add("Drafts", 1000)];
		const second = await w.makeGrid("Second");
		await w.link.root(async (ctx) => {
			const grid = await ctx.get(GridKind.contract, { workspace: w.home, thing: second });
			const pin = { thing, kind: DocumentKind.name, name: "Roadmap", sector: "core", x: 0, y: 0, w: 300, h: 300 };
			await sure(withTicks(grid, "edit")).pin(pin, ctx);
		}, context);
		const [ASK, ITEM] = [dialog("delete-notes"), "[data-kurowire-delete-note]"];
		await h.there(card("Drafts"));
		await h.calm();
		await h.fit();
		await h.menuOn(head("Roadmap"));
		await h.click(ITEM);
		await h.says(ASK, "Delete the note “Roadmap”?");
		await h.says(ASK, "It is on Second in Shop too, and goes from there.");
		await h.says(ASK, "Pi can't bring it back, and there is no undo.");
		await h.shot("delete-note");
		await h.key("Escape");
		await h.gone(ASK);
		assert.ok((await w.settled("pins")).some((pin) => pin.id === id));
		await h.menuOn(head("Roadmap"));
		await h.click(ITEM);
		await h.click(submit("delete-notes"));
		await h.gone(card("Roadmap"));
		await h.there(text("[data-kurowire-toast]", "Roadmap deleted"));
		assert.doesNotMatch(await h.words(text("[data-kurowire-toast]", "Roadmap deleted")), /Undo/u);
		// Of several that are selected, all are meant.
		await h.select("Ideas", "Drafts");
		await h.menuOn(head("Ideas"));
		await h.click(ITEM);
		await h.says(ASK, "Delete 2 notes?");
		await h.click(submit("delete-notes"));
		await h.gone(card("Ideas"));
		await h.gone(card("Drafts"));
		await h.click("[data-kurowire-activity]");
		await h.click(text("[data-kurowire-activity-panel] button", "Everything"));
		await h.says('[data-kurowire-deleted-note="Roadmap"]', "deleted");
		await h.shot("deleted-in-activity");
		await h.click("[data-kurowire-activity]");
	});
	it("wrote no error to the page", () => noErrors(h));
});

const LEFT = { button: "left", buttons: 1 };
const linkOf = ({ a, b }: Link) => sorted([a, b]).join(" ");
const byName = <T extends { readonly name: string }>(them: readonly T[]) =>
	them.toSorted((one, other) => (one.name < other.name ? -1 : 1));

describe("what is said to end", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const ends = (title: string, giver: string) => `“${title}” ends without an answer, and ${giver} is told`;
	const gives = async (name: string, title: string, y: number) => {
		const id = await w.add(name, [assign([{ to: "Bob", title, details: "x" }]), "Asked.", "Noted."], {
			operator: true,
			x: 0,
			y,
		});
		await w.tell(id, "Go");
		await w.heard(id, /Asked\./u);
	};
	before(async () => {
		d = await desk();
		({ h, w } = d);
		const part = assign([{ to: "Cy", title: "Part", details: "x" }]);
		const bob = await w.add("Bob", [part, "Waiting for Cy.", LONG, "ok"], { operator: true, x: 900, y: 0 });
		await w.add("Cy", [LONG, "ok"], { x: 1500, y: 0 });
		await gives("Lead", "First", 0);
		await w.heard(bob, /Waiting for Cy/u);
		await gives("Ann", "Second", 640);
		await w.heard(bob, /\] Second/u);
		await gives("Dee", "Third", 1280);
		await h.there(card("Dee"));
		await h.fit();
	});
	after(() => d?.close());

	it("names the tasks that end where one waits for a helper too, and not the one that goes on", async () => {
		await h.menuOn(card("Bob"));
		await h.choose("Stop Bob…");
		const stops = dialog("stop");
		for (const words of [ends("Second", "Ann"), ends("Third", "Dee"), "Bob waits for Cy too"]) {
			await h.says(stops, words);
		}
		assert.doesNotMatch(await h.words(stops), /First/u);
		await h.shot("stop-ends");
		await h.key("Escape");
		await h.gone(stops);
	});
	it("says the same by the kill switch, of all who work", async () => {
		await h.click("[data-kurowire-working]");
		for (const words of [ends("Second", "Ann"), ends("Third", "Dee"), ends("Part", "Bob"), "Bob waits for Cy too"]) {
			await h.there(text("li", words));
		}
		assert.equal(await h.has(text("li", "“First”")), false);
		await h.shot("kill-ends");
		await h.click(text("button", "Cancel"));
		await h.gone(text("button", "Kill switch"));
	});
	it("says of a grid that is deleted that runs go on, and that nobody is told", async () => {
		await h.click("[data-kurowire-more]");
		await h.choose("Settings");
		await h.reach("[data-kurowire-delete-grid]");
		await h.click("[data-kurowire-delete-grid]");
		await h.says(dialog("delete"), "Bob and Cy are at work and go on, in their own sessions");
		await h.says(dialog("delete"), "4 open tasks on it end with it. Whoever waits for an answer isn't told");
		await h.shot("delete-ends");
		await h.key("Escape");
		await h.gone(dialog("delete"));
		await h.key("Escape");
		await h.gone(dialog("settings"));
	});
	it("keeps the message with where a closed sector's work is until it is closed", async () => {
		const { workdir } = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
		await writeFile(join(workdir, "a.txt"), "a\n");
		await h.hover(await h.at(sectorRow("Side")));
		await h.click('[data-kurowire-sector-menu="Side"]');
		await h.choose("Close sector…");
		await h.says(submit("close"), "Close without merging");
		await h.click(submit("close"));
		const kept = text("[data-kurowire-toast]", "Side closed. Its work is kept at refs/kurowire/closed/");
		await h.there(kept);
		await h.calm();
		await nap(9000);
		await h.shot("closed-kept");
		await h.click(`js:${found(kept)}.querySelector('[aria-label="Dismiss"]')`);
		await h.gone(kept);
	});
	it("wrote no error to the page", () => noErrors(h));
});

describe("a note one may not delete", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	before(async () => {
		d = await desk({ inProject: true });
	});
	after(() => d?.close());

	it("says why, and is named as the one that stays where another goes", async () => {
		const { h, w } = d;
		// So long that a press on its name isn't one on the tag behind it.
		const STYLE = "House style of every project";
		await w.as(({ edit }, ctx) => edit.addNote({ name: STYLE, text: "x", scope: "global", x: 0, y: 0 }, ctx));
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", text: "x", x: 500, y: 0 }, ctx));
		const [ASK, ITEM] = [dialog("delete-notes"), "[data-kurowire-delete-note]"];
		await h.there(card(STYLE));
		await h.there(card("Plan"));
		await h.menuOn(head(STYLE));
		await h.click(ITEM);
		await h.says(ASK, "You may not delete anything in");
		assert.equal(await h.count(submit("delete-notes")), 0);
		await h.click(text(`${ASK} button`, "Close"));
		await h.gone(ASK);
		await h.select(STYLE, "Plan");
		await h.menuOn(head("Plan"));
		await h.click(ITEM);
		await h.says(ASK, `${STYLE} stays. You may not delete anything in`);
		await h.says(ASK, "Delete the note “Plan”?");
		await h.click(submit("delete-notes"));
		await h.gone(card("Plan"));
		await h.there(card(STYLE));
	});
	it("wrote no error to the page", () => noErrors(d.h));
});
