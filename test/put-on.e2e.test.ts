// A session put on a grid by hand, in one step: from its menu in Pi's sidebar, and from the grid; what the dialog says
// will change, and what then did. What the server refuses is in `put-on.test.ts`.
// Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import {
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type SessionId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP, person, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { GridKind } from "../contract.ts";
import { CORE } from "../shapes.ts";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { card, dialog, field, found, item, onMessage, sectorRow, submit, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, gridAs, machineCopy, type World } from "./kit.ts";
import { OtherMachine } from "./machine/contract.ts";

const PUT_ON = dialog("put-on");
const CHANGES = "[data-kurowire-changes]";
/** Waits until `is` holds. */
async function eventually(is: () => Promise<boolean>): Promise<void> {
	while (!(await is())) {
		await nap(50);
	}
}
/** A session goes by the id of its workspace. */
const placeOf = (session: SessionId) => session as string as WorkspaceId;

describe("putting a session on a grid", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const by = () => ({ kind: "person", person: w.owner.person }) as const;
	const row = (name: string) =>
		`js:[...document.querySelectorAll("[data-coding-places] [data-coding-row]")].find((each) => each.checkVisibility() && each.textContent.trim() === ${JSON.stringify(name)})`;
	/** Opens the dialog from the menu of a session's row. */
	const ask = async (name: string) => {
		await h.menuOn(row(name));
		await h.choose("Put on a grid");
		await h.there(submit("put-on"));
	};
	/** Picks the grid in another project. */
	const pickIn = (project: string) =>
		h.click(
			`js:[...document.querySelectorAll("[data-kurowire-which]")].find((each) => each.textContent.endsWith("in ${project}"))`,
		);
	const press = async (goes = true) => {
		await h.see(`!${found(submit("put-on"))}.disabled`);
		await h.click(submit("put-on"));
		if (goes) {
			await h.gone(PUT_ON);
		}
	};
	/** Makes a project with a folder of its own. */
	const makeProject = async (name: string) => {
		const folder = join(w.base, name.toLowerCase());
		await mkdir(folder);
		const { workspace } = await w.asServer(async (ctx) =>
			makeWorkspace(
				await ctx.get(Things, {}),
				Project,
				{ workspace: w.pi, name, input: { folder: folder as FolderPath }, by: by() },
				ctx,
			),
		);
		return { workspace, folder };
	};
	/** The place a session is in. */
	const parentOf = (session: SessionId) =>
		w.asServer(async (ctx) => (await ctx.get(Workspace, { workspace: placeOf(session) })).info.value.parent);
	const inView = (name: string) => `(() => {
		const card = [...document.querySelectorAll(${JSON.stringify(card(name))})].find((each) => each.checkVisibility());
		if (!card) return false;
		const box = card.getBoundingClientRect();
		return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
	})()`;

	describe("from its menu in the sidebar", () => {
		let blog: Awaited<ReturnType<typeof makeProject>>;
		let machine: string;
		before(async () => {
			machine = await machineCopy();
			d = await desk({ more: [machine] });
			({ h, w } = d);
			await w.add("Ann", ["ok"], { x: 0, y: 0 });
			await w.makeSession("Solo");
			await w.makeSession("Other");
			await h.there(row("Solo"));
		});
		after(async () => {
			await d?.close();
			await rm(machine, { recursive: true, force: true });
		});

		it("takes its name, role and whether it is an operator, and shows it there", async () => {
			await h.click(row("Solo"));
			await ask("Solo");
			await h.shot("put-on");
			assert.equal(await h.js(`${found(field("name"))}.value`), "Solo");
			// It is in the project's folder already: all that changes is whom it can write to.
			await h.says(CHANGES, "it writes to those agents there it has an uplink to, and to no other session");
			assert.equal(await h.has(`${CHANGES} ul`), false);
			await h.role("Reviewer");
			await h.fill(field("name"), "Rex");
			await h.says(PUT_ON, "Its session is renamed to “Rex” too.");
			await h.click(`${PUT_ON} [data-kurowire-toggle="operator"]`);
			await h.says(CHANGES, "it writes to the agents there, and to no other session");
			await press();
			await h.see(inView("Rex"));
			await h.there(row("Rex"));
			const rex = await w.agent("Rex");
			assert.deepEqual([rex.role, rex.operator, rex.brief !== ""], ["Reviewer", true, true]);
		});
		it("is offered on no session that is on a grid already", async () => {
			await h.menuOn(row("Rex"));
			await h.there(item("Open its session"));
			assert.equal(await h.has(item("Put on a grid")), false);
			await h.key("Escape");
			await h.gone(item("Open its session"));
		});
		it("says that a name is taken before anything is done", async () => {
			await ask("Other");
			await h.fill(field("name"), "ann");
			await h.says(PUT_ON, "There is an agent named ann on this grid already");
			assert.equal(await h.js(`${found(submit("put-on"))}.disabled`), true);
			await h.key("Escape");
			await h.gone(PUT_ON);
		});
		it("moves one of another project there, having said who has access to it then and where it works", async () => {
			blog = await makeProject("Blog");
			await w.asServer(async (ctx) =>
				makeThing(
					await ctx.get(Things, {}),
					DocumentKind,
					{ workspace: blog.workspace, name: "Style guide", input: {}, by: by() },
					ctx,
				),
			);
			const mo = await person(d.h.page.server, { name: "Mo", in: [blog.workspace] }, context);
			await person(d.h.page.server, { name: "Zoe", in: [w.home] }, context);
			const far = await w.makeSession("Far", blog.workspace);
			await w.scripted(far, ["ok"], undefined, blog.workspace);
			await h.click(row("Blog"));
			await ask("Far");
			// Left to itself it goes nowhere: another project's grid is for the person to pick.
			assert.match(await h.words(`${PUT_ON} [aria-pressed="true"]`), /^New grid in Blog$/u);
			await pickIn("Shop");
			await h.says(CHANGES, "It moves from Blog to Shop");
			await h.says(CHANGES, "Zoe gets access to it.");
			await h.says(CHANGES, `Lose access to it: ${mo.name}`);
			await h.says(CHANGES, "Stay in Blog, out of its reach: ");
			await h.says(CHANGES, "Style guide");
			await h.says(CHANGES, "To be chosen again: Model (Demo)");
			await h.says(CHANGES, blog.folder);
			await h.says(CHANGES, w.folder);
			await h.shot("put-on-move");
			assert.equal(await parentOf(far), blog.workspace);
			await press();
			await h.see(inView("Far"));
			assert.equal(await parentOf(far), w.home);
			assert.equal(sure(await w.worksIn(far)).folder, w.folder);
		});
		it("picks the sector too, and says so of one that is at work", async () => {
			const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
			const busy = await w.makeSession("Busy");
			await w.scripted(busy, [call("bash", { command: "sleep 20" }), "Done."]);
			await w.tell(busy, "Go");
			await ask("Busy");
			await h.click('[data-kurowire-into="Side"]');
			await h.says(CHANGES, sector.workdir);
			await h.says(CHANGES, "It is at work: the step it is on is finished where it is now");
			await h.shot("put-on-working");
			await press();
			await h.see(inView("Busy"));
			assert.equal((await w.agent("Busy")).sector, sector.id);
			assert.equal(sure(await w.worksIn(busy)).folder, sector.workdir);
			await w.as(({ edit }, ctx) => edit.stop({ ids: [busy] }, ctx));
		});
		it("makes a grid where the project has none, and leads to it", async () => {
			const { workspace, folder } = await makeProject("Notes");
			await w.makeSession("Lone", workspace);
			await h.click(row("Notes"));
			await ask("Lone");
			assert.match(await h.words(`${PUT_ON} [aria-pressed="true"]`), /^New grid in Notes$/u);
			assert.equal(await h.has(`${CHANGES} ul`), false);
			// Picked by hand, not only offered.
			await pickIn("Shop");
			await h.click('[data-kurowire-which="New grid"]');
			await h.role("Operator");
			// Refused after the grid was made, it is that one the next time, not another.
			await rename(folder, `${folder}-away`);
			await h.click(submit("put-on"));
			await h.there(`${PUT_ON} [role="alert"]`);
			await rename(`${folder}-away`, folder);
			await press();
			await h.see(inView("Lone"));
			await w.asServer(async (ctx) => {
				const { list } = await ctx.get(ThingsList, { workspace, kind: GridKind.name, from: "here" });
				const { rows } = await until(list, (all) => all.rows.length > 0, ctx);
				assert.equal(rows.length, 1);
			});
		});
		it("says what its card and its session are called, and cuts no title", async () => {
			const title = "Investigate why the nightly export of the orders of the northern warehouses stops half way";
			const long = await w.makeSession(title);
			await ask(title);
			await h.says("[data-kurowire-name-note]", "Its session keeps its title.");
			await h.shot("put-on-long-title");
			await press();
			await h.see(`Boolean(${found(row(title))})`);
			const { name } = sure((await w.agents()).find(({ id }) => id === long));
			assert.ok(name.length < title.length);
			// And one whose name is taken.
			const other = await w.makeSession("Rex");
			await h.menuOn(`[data-coding-places] [data-coding-row="${other}"]`);
			await h.choose("Put on a grid");
			await h.says("[data-kurowire-name-note]", "On the grid it is called “Rex 2”. Its session keeps its title.");
			await h.key("Escape");
			await h.gone(PUT_ON);
		});
		it("says what machine it leaves, and moves nothing while its new folder isn't there", async () => {
			const at = { machine: await w.machine(OtherMachine.name), folder: blog.folder };
			const away = await w.makeSession("Away", blog.workspace, at);
			await ask("Away");
			await pickIn("Shop");
			await h.says(CHANGES, `${blog.folder} on Other machine`);
			await h.says(CHANGES, `${w.folder} on This device`);
			await h.shot("put-on-machine");
			await rename(w.folder, `${w.folder}-away`);
			await h.see(`!${found(submit("put-on"))}.disabled`);
			await h.click(submit("put-on"));
			await h.there(`${PUT_ON} [role="alert"]`);
			await rename(`${w.folder}-away`, w.folder);
			assert.equal(await parentOf(away), blog.workspace);
			await press();
			await h.see(inView("Away"));
			assert.equal(await parentOf(away), w.home);
			assert.equal(sure(await w.worksIn(away)).machine, await w.machine());
		});
		it("reads the same in the dark and in neon, over the page as over the grid", async () => {
			const last = await w.makeSession("Last", blog.workspace);
			await w.link.root(async (ctx) => {
				const place = sure(withTicks(await ctx.get(Workspace, { workspace: placeOf(last) }), "share"));
				await place.setPrivate({ private: true }, ctx);
			}, context);
			await h.click(row("Last"));
			await h.page.browser.colorScheme("dark");
			await ask("Last");
			await pickIn("Shop");
			await h.says(CHANGES, "It is private, so nobody gets access to it because they have access to Shop");
			await nap(200);
			await h.shot("put-on-dark");
			await h.js(`document.documentElement.toggleAttribute("data-kurowire-neon", true)`);
			await nap(200);
			await h.shot("put-on-neon");
			await h.js(`document.documentElement.toggleAttribute("data-kurowire-neon", false)`);
			await h.page.browser.colorScheme("light");
			await h.key("Escape");
			await h.gone(PUT_ON);
			assert.equal(await parentOf(last), blog.workspace);
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("from the grid", () => {
		let blog: Awaited<ReturnType<typeof makeProject>>;
		before(async () => {
			d = await desk();
			({ h, w } = d);
			await w.add("Ann", ["ok"], { x: 0, y: 0 });
			await w.makeSession("Solo");
			blog = await makeProject("Blog");
			await w.makeSession("Far", blog.workspace);
			await h.there(card("Ann"));
		});
		after(() => d?.close());

		it("asks who it is there before it is put on, where one pressed", async () => {
			const at = await h.bare();
			await h.menuAt(at);
			await h.choose("Add something already here");
			await h.click(text(`${dialog("existing")} button`, "Solo"));
			await h.gone(dialog("existing"));
			await h.there(submit("put-on"));
			// The grid is the one it was begun on.
			assert.equal(await h.has("[data-kurowire-which]"), false);
			await h.role("Critic");
			await h.key("Enter");
			await h.gone(PUT_ON);
			await h.see(inView("Solo"));
			assert.equal((await w.agent("Solo")).role, "Critic");
		});
		it("leaves a menu open though the composer of a card that was just put on takes the keys for itself", async () => {
			const menu = item("Add something already here");
			await h.click("[data-kurowire-more]");
			await h.there(menu);
			const composer = `${card("Solo")} [data-composer-field] [contenteditable]`;
			await h.there(composer);
			// By then the press that opened the menu is over, and no composer is meant by it.
			await nap(700);
			await h.js(`document.querySelector('${composer}').focus()`);
			await nap(300);
			assert.ok(await h.has(menu));
			assert.ok(await h.js(`document.activeElement.closest('[role="menu"]') !== null`));
			await h.key("Escape");
			await h.gone(menu);
		});
		it("has the keys in its first field each time it is opened, from the grid and from the sidebar", async () => {
			await w.makeSession("Moe");
			await h.there(row("Moe"));
			const fromGrid = async () => {
				await h.click("[data-kurowire-more]");
				await h.choose("Add something already here");
				await h.there(dialog("existing"));
				await h.click(text(`${dialog("existing")} button`, "Moe"));
				await h.there(submit("put-on"));
			};
			for (const opened of [fromGrid, () => ask("Moe")]) {
				for (let time = 0; time < 3; time++) {
					await opened();
					// What it was opened from gives the focus back a moment later.
					await nap(500);
					assert.equal(await h.js("document.activeElement.dataset.kurowireField"), "role");
					await h.key("Escape");
					await h.gone(PUT_ON);
				}
			}
		});
		it("finds a session of another project by its name, and brings it", async () => {
			await h.menuAt(await h.bare());
			await h.choose("Add something already here");
			await h.there(dialog("existing"));
			assert.equal(await h.has(text(`${dialog("existing")} button`, "Far")), false);
			await h.write("fa");
			await h.there(text(`${dialog("existing")} button`, "Far"));
			await h.shot("existing-elsewhere");
			await h.click(text(`${dialog("existing")} button`, "Far"));
			await h.says(CHANGES, "It moves from Blog to Shop");
			// The grid's keys are the dialog's while it is there.
			assert.equal(await h.has("[data-kurowire-which]"), false);
			await h.focus(`${PUT_ON} [role="switch"]`);
			await h.key("n");
			assert.equal(await h.count("[data-kurowire-dialog]"), 1);
			await press();
			await h.see(inView("Far"));
			assert.equal(await parentOf((await w.agent("Far")).id), w.home);
		});
		it("lists nobody who is on another grid, though the sidebar never showed that one, and says which it is", async () => {
			const farley = await w.makeSession("Farley", blog.workspace);
			const farina = await w.makeSession("Farina", blog.workspace);
			const { thing } = await w.asServer(async (ctx) => {
				const at = { workspace: blog.workspace, name: "Posts", input: {}, by: by() };
				return makeThing(await ctx.get(Things, {}), GridKind, at, ctx);
			});
			const put = (session: SessionId, name: string) =>
				w.link.root(async (ctx) => {
					await (await gridAs(ctx, blog.workspace, thing)).edit.adopt({ session, name }, ctx);
				}, context);
			await put(farley, "Farley");
			await h.menuAt(await h.bare());
			await h.choose("Add something already here");
			await h.there(dialog("existing"));
			await h.write("far");
			await h.there(text(`${dialog("existing")} button`, "Farina"));
			assert.equal(await h.has(text(`${dialog("existing")} button`, "Farley")), false);
			await h.key("Escape");
			await h.gone(dialog("existing"));
			// Asked for from its row, which the sidebar shows loose while it shows no things.
			await h.click(row("Blog"));
			await h.there('[data-kurowire-folder="Posts"]');
			// Every thing, and then none.
			await h.click("[data-coding-things-switch]");
			await h.click("[data-coding-things-switch]");
			await h.gone('[data-kurowire-folder="Posts"]');
			await h.there(row("Farley"));
			await nap(300);
			await ask("Farley");
			await h.says(PUT_ON, "It is on this grid already");
			await pickIn("Shop");
			await h.says(PUT_ON, "It is on the grid Posts in Blog. Take it off there first");
			assert.equal(await h.js(`${found(submit("put-on"))}.disabled`), true);
			await h.shot("put-on-elsewhere");
			await h.key("Escape");
			await h.gone(PUT_ON);
			// Put on that one by somebody while one is about to press: the server knows, before anything moves.
			await ask("Farina");
			await pickIn("Shop");
			await h.says(CHANGES, "It moves from Blog to Shop");
			await put(farina, "Farina");
			await press(false);
			await h.says(PUT_ON, "Farina is on the grid Posts in Blog. Take it off there first");
			await h.key("Escape");
			await h.gone(PUT_ON);
			await h.click("[data-coding-things-switch]");
			assert.deepEqual([await parentOf(farley), await parentOf(farina)], [blog.workspace, blog.workspace]);
		});
		it("waits for a sector that is being prepared, and never goes to another one by itself", async () => {
			const { id, workdir } = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
			await w.setSector(id, "preparing");
			const slow = await w.makeSession("Slow", blog.workspace);
			await h.click(`[data-coding-places] [data-coding-thing="${w.grid}"]`);
			await h.click(sectorRow("Side"));
			await h.click("[data-kurowire-more]");
			await h.choose("Add something already here");
			await h.there(dialog("existing"));
			await h.write("slow");
			await h.click(text(`${dialog("existing")} button`, "Slow"));
			await h.says(PUT_ON, "Side isn't ready yet: its folder is still being prepared");
			assert.equal(await h.js(`${found(submit("put-on"))}.disabled`), true);
			assert.equal(await h.has("[data-kurowire-works-in]"), false);
			await h.shot("put-on-preparing");
			await w.setSector(id, "ready");
			await h.says("[data-kurowire-works-in]", workdir);
			await h.see(`!${found(submit("put-on"))}.disabled`);
			await w.as(({ edit }, ctx) => edit.closeSector({ id }, ctx));
			await h.says(PUT_ON, "That sector is closed. Pick another one");
			assert.equal(await h.js(`${found(submit("put-on"))}.disabled`), true);
			await h.click('[data-kurowire-into="Core"]');
			await h.says("[data-kurowire-works-in]", w.folder);
			assert.equal(await parentOf(slow), blog.workspace);
			await press();
			await h.there(card("Slow"));
			assert.equal((await w.agent("Slow")).sector, CORE);
		});
		it("says where one works that is taken off and kept, and has it back in its sector by undo", async () => {
			const slow = await w.agent("Slow");
			await h.fit();
			await h.menuOn(card("Slow"));
			await h.choose("Take off the grid");
			await h.agree("remove");
			await h.says("[data-kurowire-toast]", `Slow taken off the grid. Now working in ${blog.folder}`);
			assert.equal(sure(await w.worksIn(slow.id)).folder, blog.folder);
			await h.click(onMessage("Slow taken off the grid"));
			await h.there(card("Slow"));
			await eventually(async () => sure(await w.worksIn(slow.id)).folder === w.folder);
		});
		it("says why an undo is refused, never that it was done, and has it to take back still", async () => {
			const slow = await w.agent("Slow");
			await h.menuOn(card("Slow"));
			await h.choose("Take off the grid");
			await h.agree("remove");
			await h.gone(card("Slow"));
			const second = await w.makeGrid("Second");
			const onSecond = (leave: boolean) =>
				w.link.root(async (ctx) => {
					const { edit } = await gridAs(ctx, w.home, second);
					await (leave
						? edit.remove({ ids: [slow.id], archive: false }, ctx)
						: edit.adopt({ session: slow.id, name: "Slow" }, ctx));
				}, context);
			await onSecond(false);
			await h.gone(text("[data-kurowire-toast]", "Undone"));
			await h.gridKey("z", { meta: true });
			await h.there(text("[data-kurowire-toast]", "Slow is on the grid Second in Shop"));
			assert.equal(await h.has(text("[data-kurowire-toast]", "Undone")), false);
			await onSecond(true);
			await h.gridKey("z", { meta: true });
			await h.there(card("Slow"));
		});
		it("takes back who can come, though Pi has one in its archive or another grid has one, and says who can't", async () => {
			const [pat, quin] = [await w.makeSession("Pat"), await w.makeSession("Quin")];
			for (const [name, session] of [["Pat", pat] as const, ["Quin", quin] as const]) {
				await w.as(({ edit }, ctx) => edit.adopt({ session, name }, ctx));
				await h.there(card(name));
			}
			await w.link.root(async (ctx) => {
				const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
				await place.archiveWorkspace({ workspace: placeOf(pat), archived: true }, ctx);
			}, context);
			await h.gone("[data-kurowire-toast]");
			await h.fit();
			await h.click(card("Pat"));
			await h.click(card("Quin"), { shift: true });
			await h.menuOn(card("Quin"));
			await h.choose("Take off the grid, keep the sessions");
			await h.agree("remove");
			await h.there(text("[data-kurowire-toast]", "2 agents taken off the grid"));
			await h.gone(card("Pat"));
			await h.gone(card("Quin"));
			const third = await w.makeGrid("Third");
			await w.link.root(async (ctx) => {
				await (await gridAs(ctx, w.home, third)).edit.adopt({ session: quin, name: "Quin" }, ctx);
			}, context);
			await h.gridKey("z", { meta: true });
			await h.there(card("Pat"));
			await h.there(
				text(
					"[data-kurowire-toast]",
					"Undone, but not for Quin. Quin is on the grid Third in Shop. Take it off there first",
				),
			);
			await h.shot("put-on-undone-in-part");
			assert.equal(await h.has(card("Quin")), false);
		});
		it("keeps what a dialog does in view where the window is low", async () => {
			await h.page.browser.size({ width: 1680, height: 480, phone: false });
			const isInView = async (name: string) => {
				await h.there(submit(name));
				await nap(300);
				const { top, bottom } = await h.box(submit(name));
				assert.ok(top >= 0 && bottom <= 480, `${name}: ${top} to ${bottom}`);
				await h.at(submit(name));
				await h.shot(`low-${name}`);
				await h.key("Escape");
				await h.gone(dialog(name));
			};
			await h.gridKey("a");
			await isInView("agent");
			await h.gridKey("t");
			await isInView("sector");
			await w.makeSession("Low", blog.workspace);
			await h.click("[data-kurowire-more]");
			await h.choose("Add something already here");
			await h.there(dialog("existing"));
			await h.write("low");
			await h.click(text(`${dialog("existing")} button`, "Low"));
			await h.says(CHANGES, "It moves from Blog to Shop");
			await isInView("put-on");
			await h.page.browser.size({ width: 1680, height: 980, phone: false });
		});
		it("is deleted from its settings once one says so, having said what becomes of who is on it", async () => {
			const { id, workdir } = await w.as(({ edit }, ctx) => edit.openSector({ name: "Payments" }, ctx));
			const ivy = await w.makeSession("Ivy");
			await w.as(({ edit }, ctx) => edit.adopt({ session: ivy, name: "Ivy", sector: id }, ctx));
			assert.equal(sure(await w.worksIn(ivy)).folder, workdir);
			// A person had this one work somewhere else since: it stays there.
			const jo = await w.makeSession("Jo");
			await w.as(({ edit }, ctx) => edit.adopt({ session: jo, name: "Jo", sector: id }, ctx));
			await w.workIn(jo, { machine: await w.machine(), folder: blog.folder });
			await w.as(({ edit }, ctx) =>
				edit.putDaemon({ name: "Digest", prompt: "Sum up.", to: ivy, rule: { kind: "every", minutes: 60 } }, ctx),
			);
			const asked = async () => {
				await h.click("[data-kurowire-more]");
				await h.choose("Settings");
				await h.reach("[data-kurowire-delete-grid]");
				await h.click("[data-kurowire-delete-grid]");
				await h.there(submit("delete"));
			};
			await asked();
			for (const words of [
				"with all that was said, and can write to other sessions again",
				"From the next step on Ivy works in the project's folder",
				"The folder and branch of Payments stay on disk",
				"1 daemon on it ends with it",
				"There is no undo",
			]) {
				await h.says(dialog("delete"), words);
			}
			await h.shot("delete-grid");
			await h.click(text(`${dialog("delete")} button`, "Cancel"));
			await h.gone(dialog("delete"));
			await h.key("Escape");
			await h.gone(dialog("settings"));
			assert.ok((await w.agents()).some(({ name }) => name === "Ivy"));
			await asked();
			await h.click(submit("delete"));
			await h.gone(`[data-coding-places] [data-coding-thing="${w.grid}"]`);
			await eventually(async () => sure(await w.worksIn(ivy)).folder === w.folder);
			assert.equal(sure(await w.worksIn(jo)).folder, blog.folder);
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("on a phone", () => {
		before(async () => {
			d = await desk({ phone: true });
			({ h, w } = d);
			await w.makeSession("Solo");
			await h.click("[data-coding-rail-open]");
			await h.there(row("Solo"));
			await nap(400);
		});
		after(() => d?.close());

		it("is in the session's sheet, and leads to its card", async () => {
			await h.click(`js:${found(row("Solo"))}?.closest("[data-coding-item]").querySelector("[data-coding-more]")`);
			await h.click('[data-coding-action="pasevin.kurowire.put-on-grid"]');
			await h.there(submit("put-on"));
			await nap(400);
			await h.shot("put-on-phone");
			await press();
			await h.there(card("Solo"));
			await h.see(`document.querySelector("[data-coding-drawer]") === null`);
			await h.shot("put-on-phone-after");
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("for who may only look", () => {
		before(async () => {
			d = await desk({ looksOnly: true });
			({ h, w } = d);
			await w.makeSession("Solo");
			await h.there(row("Solo"));
		});
		after(() => d?.close());

		it("says that one can't change the session, and does nothing", async () => {
			await h.menuOn(row("Solo"));
			await h.choose("Put on a grid");
			await h.says(PUT_ON, "You can look at this session, not change it");
			assert.equal(await h.has(submit("put-on")), false);
			await h.key("Escape");
			await h.gone(PUT_ON);
			assert.deepEqual(await w.agents(), []);
		});
		it("says why one can't move a session that one may change, and moves nothing", async () => {
			const mo = { kind: "person", person: d.h.page.as.person } as const;
			await w.share(mo, "editor");
			const { workspace } = await makeProject("Blog");
			const far = await w.makeSession("Far", workspace);
			await w.link.root(async (ctx) => {
				const place = sure(withTicks(await ctx.get(Workspace, { workspace }), "share"));
				await place.setRole({ party: mo, role: "editor" }, ctx);
			}, context);
			await h.click(row("Blog"));
			await ask("Far");
			await pickIn("Shop");
			await h.says(CHANGES, "You can't move this session: that takes Admin in it, and Editor in both places");
			await h.shot("put-on-may-not-move");
			assert.equal(await h.js(`${found(submit("put-on"))}.disabled`), true);
			await h.key("Escape");
			await h.gone(PUT_ON);
			assert.equal(await parentOf(far), workspace);
			// One may move it, and yet not change that grid.
			await w.link.root(async (ctx) => {
				const own = sure(withTicks(await ctx.get(Workspace, { workspace: placeOf(far) }), "share"));
				await own.setRole({ party: mo, role: "admin" }, ctx);
				const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "share"));
				await place.setRole({ party: mo, role: "viewer", thing: w.grid }, ctx);
			}, context);
			await ask("Far");
			await pickIn("Shop");
			await h.says(CHANGES, "It moves from Blog to Shop");
			await h.says(PUT_ON, "You can look at this grid, not change it");
			assert.equal(await h.js(`${found(submit("put-on"))}.disabled`), true);
			await h.key("Escape");
			await h.gone(PUT_ON);
			assert.equal(await parentOf(far), workspace);
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("while its grid is in a session", () => {
		before(async () => {
			d = await desk();
			({ h, w } = d);
		});
		after(() => d?.close());

		it("isn't offered a grid of its own there, and an old one says why nobody can be on it", async () => {
			const solo = placeOf(await w.makeSession("Solo"));
			const contract = join(d.plugin, "contract.ts");
			const now = await readFile(contract, "utf8");
			await writeFile(contract, now.replace("\tappliesOnlyBelow: true,\n", ""));
			await w.t.apply(context);
			const { thing } = await w.asServer(async (ctx) =>
				makeThing(await ctx.get(Things, {}), GridKind, { workspace: solo, name: "Old", input: {}, by: by() }, ctx),
			);
			await writeFile(contract, now);
			await w.t.apply(context);
			await h.page.open(targetPath([w.pi, w.home, solo], { kind: "thing", workspace: solo, thing }));
			await h.says("[data-kurowire-in-session]", "Nobody can be on this grid");
			await h.shot("in-session");
			await h.click("[data-kurowire-more]");
			await h.choose("Add something already here");
			await h.says(dialog("existing"), "No session can be on this grid");
			await h.write("Solo");
			await nap(300);
			assert.equal(await h.count(`${dialog("existing")} [class*="pickRow"]`), 0);
			await h.key("Escape");
			await h.gone(dialog("existing"));
			// In the session, Pi's own + offers no other.
			await h.click(row("Solo"));
			await h.click("[data-coding-add]");
			await h.click(item("New"));
			await h.there('[role="dialog"]');
			await nap(300);
			await h.shot("new-in-session");
			assert.doesNotMatch(await h.words('[role="dialog"]'), /Kurowire grid/u);
			await h.key("Escape");
			await h.gone('[role="dialog"]');
			// The old one goes from its own page.
			await h.page.open(targetPath([w.pi, w.home, solo], { kind: "thing", workspace: solo, thing }));
			await h.reach("[data-kurowire-delete-grid]");
			await h.click("[data-kurowire-delete-grid]");
			await h.there("[data-kurowire-confirm]");
			await h.shot("in-session-delete");
			await h.click(text("[data-kurowire-confirm] button", "Delete grid"));
			await h.gone("[data-kurowire-in-session]");
			await w.asServer(async (ctx) => {
				const { list } = await ctx.get(ThingsList, { workspace: solo, kind: GridKind.name, from: "here" });
				await until(list, ({ rows }) => rows.length === 0, ctx);
			});
		});
		it("wrote no error to the page", () => noErrors(h));
	});
});
