// Notes deleted with what they show: by a person, by an operator, and where nobody may. No page.
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type ThingId, withTicks } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { GridKind } from "../contract.ts";
import { sure } from "../sure.ts";
import { kurowireServer, type World, world } from "./kit.ts";
import { joins } from "./role-kit.ts";
import "./proof.ts";
import { STEPS, stepsIn } from "./steps.ts";

let server: Awaited<ReturnType<typeof kurowireServer>>;
let w: World;
before(async () => {
	server = await kurowireServer();
});
beforeEach(async () => {
	w = await world(server.t);
});
afterEach(() => w.close());
after(() => server?.close());
const { runs, refusal, boss } = stepsIn(() => w);

const SPOT = { sector: "core", x: 0, y: 900, w: 300, h: 300 };
const add = (name: string, scope: "grid" | "global" = "grid", on = w) =>
	on.as(({ edit }, ctx) => edit.addNote({ name, text: "x", scope }, ctx));
/** Shows on grid `on` what is there already. */
const shows = (on: World, thing: ThingId, name: string) =>
	on.as(({ edit }, ctx) => edit.pin({ thing, kind: DocumentKind.name, name, ...SPOT }, ctx));
const isThere = (thing: ThingId) =>
	w.asServer(async (root) => (await (await root.get(Things, {})).kindOf({ thing }, root)) !== null);
const names = async (on: World, count: number) =>
	(await on.settled("pins", ({ length }) => length === count)).map(({ name }) => name);

describe("a note deleted with its document", () => {
	it("is gone for good from every grid that showed it, which each says in its activity, and no undo puts it back", async () => {
		const other = await world(server.t);
		try {
			const { id, thing } = await add("Style", "global");
			await add("Plan");
			await shows(other, thing, "Style");
			const [end] = await w.as(({ edit }, ctx) => edit.noteEnds({ ids: [id] }, ctx));
			const { why, isGlobal, others } = sure(end);
			assert.deepEqual([why, isGlobal, others + sure(end).alsoOn.length], ["", true, 1]);
			// Without a word on the others, nothing is done.
			const does = (everywhere: boolean) =>
				w.as(({ edit }, ctx) => edit.deleteNotes({ ids: [id], everywhere }, ctx));
			assert.equal((await does(false)).deleted, false);
			assert.equal(await isThere(thing), true);
			const [pin] = await w.settled("pins", (all) => all.some((each) => each.id === id));
			assert.equal((await does(true)).deleted, true);
			assert.deepEqual([await isThere(thing), await names(w, 1), await names(other, 0)], [false, ["Plan"], []]);
			assert.deepEqual(await w.settled("globals"), []);
			for (const each of [w, other]) {
				const [said] = await each.settled("deletedNotes", ({ length }) => length === 1);
				assert.deepEqual([sure(said).name, sure(said).by.kind], ["Style", "person"]);
			}
			await assert.rejects(
				w.as(({ edit }, ctx) => edit.putBack({ agents: [], links: [], pins: [sure(pin)] }, ctx)),
				/It was deleted/u,
			);
		} finally {
			await other.close();
		}
	});
	it("isn't for who may not delete it where it lives, who is told why", async () => {
		const { id, thing } = await add("Style", "global");
		const mo = await joins(w, await person(server.t, { name: "Mo" }, context), "editor");
		const asMo = (everywhere?: true) =>
			mo.root(async (ctx) => {
				const grid = await ctx.get(GridKind.contract, { workspace: w.home, thing: w.grid });
				const edit = sure(withTicks(grid, "edit"));
				return everywhere === undefined
					? edit.noteEnds({ ids: [id] }, ctx)
					: (await edit.deleteNotes({ ids: [id], everywhere }, ctx)).ends;
			}, context);
		assert.match(sure((await asMo())[0]).why, /^You may not delete anything in/u);
		await assert.rejects(asMo(true), /You may not delete anything/u);
		assert.equal(await isThere(thing), true);
		await w.as(({ edit }, ctx) => edit.deleteNotes({ ids: [id], everywhere: true }, ctx));
	});
	it("is an operator's on its own grid, once it was told where else it is, a global one only where a person lets it", async () => {
		const [plan, style, shared] = [await add("Plan"), await add("Style", "global"), await add("Shared")];
		const second = await w.makeGrid("Second");
		await w.link.root(async (ctx) => {
			const grid = await ctx.get(GridKind.contract, { workspace: w.home, thing: second });
			const pin = { thing: shared.thing, kind: DocumentKind.name, name: "Shared", ...SPOT };
			await sure(withTicks(grid, "edit")).pin(pin, ctx);
		}, context);
		const id = await boss(STEPS);
		const deletes = (args: object) =>
			runs<{ deleted: boolean; alsoOn: string[] }>(id, `return grid.delete_note(${JSON.stringify(args)});`);
		assert.equal((await deletes({ note: "Plan" })).deleted, true);
		assert.equal(await isThere(plan.thing), false);
		const first = await deletes({ note: "Shared" });
		assert.deepEqual([first.deleted, first.alsoOn.length], [false, 1]);
		assert.match(sure(first.alsoOn[0]), /^Second in /u);
		assert.equal(await isThere(shared.thing), true);
		assert.equal((await deletes({ note: "Shared", everywhere: true })).deleted, true);
		assert.match(
			await refusal(id, `return grid.delete_note({ note: "Style", everywhere: true });`),
			/Deleting it is the person's/u,
		);
		await w.as(({ edit }, ctx) => edit.setSettings({ agentsEditGlobals: true }, ctx));
		assert.equal((await deletes({ note: "Style" })).deleted, false);
		assert.equal((await deletes({ note: "Style", everywhere: true })).deleted, true);
		assert.equal(await isThere(style.thing), false);
		const said = await w.settled("deletedNotes", ({ length }) => length === 3);
		assert.ok(said.every(({ by }) => by.kind === "operator" && by.name === "Boss"));
	});
});
