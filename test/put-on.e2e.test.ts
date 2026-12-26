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
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { card, dialog, field, found, item, submit, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, machineCopy, type World } from "./kit.ts";
import { OtherMachine } from "./machine/contract.ts";

const PUT_ON = dialog("put-on");
const CHANGES = "[data-kurowire-changes]";
const role = (name: string) => `${PUT_ON} [data-kurowire-role="${name}"]`;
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
	const press = async () => {
		await h.reach(submit("put-on"));
		await h.see(`!${found(submit("put-on"))}.disabled`);
		await h.click(submit("put-on"));
		await h.gone(PUT_ON);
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
			// It is in the project's folder already: nothing changes for it.
			assert.equal(await h.has(CHANGES), false);
			await h.click(role("Reviewer"));
			await h.fill(field("name"), "Rex");
			await h.click(`${PUT_ON} [data-kurowire-toggle="operator"]`);
			await press();
			await h.see(inView("Rex"));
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
			const far = await w.makeSession("Far", blog.workspace);
			await w.scripted(far, ["ok"], undefined, blog.workspace);
			await h.click(row("Blog"));
			await ask("Far");
			// Left to itself it goes nowhere: another project's grid is for the person to pick.
			assert.match(await h.words(`${PUT_ON} [aria-pressed="true"]`), /^New grid in Blog$/u);
			await pickIn("Shop");
			await h.says(CHANGES, "It moves from Blog to Shop");
			await h.says(CHANGES, "Everyone who has access to Shop gets access to it");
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
			await h.says(CHANGES, "It is at work");
			await h.shot("put-on-working");
			await press();
			await h.see(inView("Busy"));
			assert.equal((await w.agent("Busy")).sector, sector.id);
			assert.equal(sure(await w.worksIn(busy)).folder, sector.workdir);
			await w.as(({ edit }, ctx) => edit.stop({ ids: [busy] }, ctx));
		});
		it("makes a grid where the project has none, and leads to it", async () => {
			const { workspace } = await makeProject("Notes");
			await w.makeSession("Lone", workspace);
			await h.click(row("Notes"));
			await ask("Lone");
			assert.match(await h.words(`${PUT_ON} [aria-pressed="true"]`), /^New grid in Notes$/u);
			assert.equal(await h.has(CHANGES), false);
			await h.click(role("Operator"));
			await press();
			await h.see(inView("Lone"));
			await w.asServer(async (ctx) => {
				const { list } = await ctx.get(ThingsList, { workspace, kind: GridKind.name, from: "here" });
				await until(list, ({ rows }) => rows.length === 1, ctx);
			});
		});
		it("says what machine it leaves, and what was refused, once it moved and yet isn't on", async () => {
			const at = { machine: await w.machine(OtherMachine.name), folder: blog.folder };
			const away = await w.makeSession("Away", blog.workspace, at);
			await ask("Away");
			await pickIn("Shop");
			await h.says(CHANGES, `${blog.folder} on Other machine`);
			await h.says(CHANGES, `${w.folder} on This device`);
			await h.shot("put-on-machine");
			await rename(w.folder, `${w.folder}-away`);
			await h.reach(submit("put-on"));
			await h.click(submit("put-on"));
			await h.says(PUT_ON, "It is in Shop now, but not on the grid.");
			await rename(`${w.folder}-away`, w.folder);
			assert.equal(await parentOf(away), w.home);
			// Once more, and it needs no move any longer.
			await h.says(submit("put-on"), "Put on grid");
			await press();
			await h.see(inView("Away"));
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
			await h.fill(field("role"), "Critic");
			await h.key("Enter");
			await h.gone(PUT_ON);
			await h.see(inView("Solo"));
			assert.equal((await w.agent("Solo")).role, "Critic");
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
			await h.says(CHANGES, "It moves from Blog to this project");
			// The grid's keys are the dialog's while it is there.
			await h.focus(`${PUT_ON} [role="switch"]`);
			await h.key("n");
			assert.equal(await h.count("[data-kurowire-dialog]"), 1);
			await press();
			await h.see(inView("Far"));
			assert.equal(await parentOf((await w.agent("Far")).id), w.home);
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
			// In the session, Pi's own + offers no other.
			await h.click(row("Solo"));
			await h.click("[data-coding-add]");
			await h.click(item("New"));
			await h.there('[role="dialog"]');
			await nap(300);
			await h.shot("new-in-session");
			assert.doesNotMatch(await h.words('[role="dialog"]'), /Kurowire grid/u);
			await h.key("Escape");
		});
		it("wrote no error to the page", () => noErrors(h));
	});
});
