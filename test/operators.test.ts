// What an operator may do with the grid as a whole, and what it may not: as its model would, and past its tools, as the
// server has it. No page.
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	type SessionId,
	type Static,
	type ThingId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { person } from "@earendil-works/pi-roam/v1/testing";
import type { Root } from "../root.ts";
import type { Overview, SeenTask } from "../seen.ts";
import { edit as editBoard } from "../store.ts";
import { sure } from "../sure.ts";
import { kurowireServer, type World, world } from "./kit.ts";
import "./proof.ts";
import { BUSY, STEPS, stepsIn, type Use, worksFor } from "./steps.ts";

let server: Awaited<ReturnType<typeof kurowireServer>>;
let w: World;
before(async () => {
	server = await kurowireServer();
});
beforeEach(async () => {
	w = await world(server.t);
});
afterEach(() => w?.close());
after(() => server?.close());

const { runs, asAgent, boss, gives, atWork } = stepsIn(() => w);
const SPOT = { sector: "core", x: 0, y: 2000, w: 340, h: 300 };

describe("what an operator sees of its whole grid", () => {
	it("sees the tasks of others: open, waiting and ended, one of them whole, while it is frozen too", async () => {
		const id = await boss(STEPS);
		const lead = await boss(["Noted."], "Lead");
		const long = `Found it. ${"More of it. ".repeat(200)}`;
		const [ann, bob] = [await w.add("Ann", [long]), await boss(["Waiting.", "Noted."], "Bob")];
		const cy = await w.add("Cy", BUSY);
		const first = await gives(lead, ann, "Find");
		await w.tasks((tasks) => tasks.every(({ state }) => state === "done"));
		await gives(lead, bob, "Whole");
		await gives(bob, cy, "Part");
		await atWork(cy);
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: true }, ctx));
		type Seen = Static<typeof SeenTask>[];
		const all = await runs<Seen>(id, "return grid.tasks();");
		assert.deepEqual(
			all.map(({ title, from, to, state }) => [title, from, to, state]),
			[
				["Part", "Bob", "Cy", "open"],
				["Whole", "Lead", "Bob", "waiting"],
				["Find", "Lead", "Ann", "done"],
			],
		);
		assert.ok(all.every(({ since, ended, state }) => since !== "" && (ended !== "") === (state === "done")));
		assert.ok(sure(all[2]).answer.length < long.length);
		const [one] = await runs<Seen>(id, `return grid.tasks({ task: "${first}" });`);
		assert.equal(sure(one).answer.trim(), long.trim());
		await assert.rejects(
			asAgent(id, (use, ctx) => use.seeTasks({ id: "no-such" }, ctx)),
			/no task no-such/u,
		);
		await w.as(({ edit }, ctx) => edit.stop({ ids: [cy] }, ctx));
	});

	it("sees every uplink, cell, note and daemon, and names no note it may not open", async () => {
		const id = await boss(STEPS);
		const [ann, bob] = [await w.add("Ann", ["ok"]), await w.add("Bob", ["ok"])];
		await w.as(async ({ edit }, ctx) => {
			const { id: cell } = await edit.makeCell({ name: "Pair", members: [bob], hue: "red", goal: "One" }, ctx);
			const { id: note } = await edit.addNote({ name: "Spec", scope: "linked" }, ctx);
			await edit.link({ a: ann, b: cell }, ctx);
			await edit.link({ a: note, b: cell }, ctx);
			await edit.putDaemon({ name: "Look", prompt: "Look.", to: ann, rule: { kind: "every", minutes: 5 } }, ctx);
		});
		// A thing nobody may open in this project, on a card all the same.
		const [spec] = await w.settled("pins");
		const hidden = { thing: "01a2a8db-44e2-71e9-8ac6-64d6eb815ebb", kind: "pi.markdown-documents.document" };
		await w.as(({ edit }, ctx) =>
			edit.pin({ ...(hidden as never as { thing: ThingId; kind: KindName }), name: "Secret", ...SPOT }, ctx),
		);
		const secret = sure((await w.settled("pins")).find((pin) => pin.id !== sure(spec).id));
		await w.as(({ edit }, ctx) => edit.link({ a: secret.id, b: ann }, ctx));
		const { uplinks, cells, notes, daemons } = await runs<Static<typeof Overview>>(id, "return grid.overview();");
		assert.deepEqual(uplinks, [
			{ a: { name: "Ann", kind: "agent" }, b: { name: "Pair", kind: "cell" } },
			{ a: { name: "Spec", kind: "note" }, b: { name: "Pair", kind: "cell" } },
		]);
		assert.deepEqual(cells, [{ name: "Pair", hue: "red", goal: "One", lead: "", sector: "Core", agents: ["Bob"] }]);
		assert.deepEqual(
			notes.map(({ name, document, scope, sector }) => [name, document, scope, sector]),
			[["Spec", sure(spec).thing, "linked", "Core"]],
		);
		assert.deepEqual(
			daemons.map(({ name, agent, on, last }) => [name, agent, on, last]),
			[["Look", "Ann", true, ""]],
		);
	});
});

describe("what else an operator changes on the grid", () => {
	it("changes a daemon, pauses it, has it go on and sends it now, its clock left alone by another name", async () => {
		const id = await boss(STEPS);
		const ann = await w.add("Ann", ["Looked.", "Looked again."]);
		const rule = { kind: "every", minutes: 60 } as const;
		const { id: daemon } = await w.as(({ edit }, ctx) =>
			edit.putDaemon({ name: "Look", prompt: "Look.", to: ann, rule }, ctx),
		);
		const now = async () => sure((await w.settled("daemons"))[0]);
		const { next } = await now();
		await runs(id, `return grid.change_daemon({ id: "${daemon}", name: "Watch", prompt: "Watch it." });`);
		assert.deepEqual(
			[(await now()).name, (await now()).prompt, (await now()).next, (await now()).rule],
			["Watch", "Watch it.", next, rule],
		);
		await runs(id, `return grid.change_daemon({ id: "${daemon}", on: false });`);
		assert.deepEqual([(await now()).on, (await now()).next], [false, null]);
		// Sent once all the same, and still paused.
		await runs(id, `return grid.change_daemon({ id: "${daemon}", sendNow: true });`);
		await w.heard(ann, /Watch it\..*Looked\./su);
		assert.equal((await now()).on, false);
		await runs(id, `return grid.change_daemon({ id: "${daemon}", on: true, agent: "Boss" });`);
		assert.deepEqual([(await now()).on, (await now()).to], [true, id]);
		assert.ok(sure((await now()).next) > Date.now());
		await assert.rejects(
			asAgent(id, (use, ctx) => use.changeDaemon({ id: "no-such", name: "New" }, ctx)),
			/that daemon is gone/u,
		);
		assert.equal((await w.settled("daemons")).length, 1);
	});

	it("gives a cell another colour and lead, and dissolves it, its agents still there", async () => {
		const id = await boss(STEPS);
		const [other, ann] = [await boss(["ok"], "Other"), await w.add("Ann", ["ok"])];
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Pair", members: [ann], spawner: id }, ctx));
		const cell = async () => sure((await w.settled("cells"))[0]);
		await runs(id, `return grid.change_cell({ cell: "Pair", hue: "amber", lead: "Other" });`);
		assert.deepEqual([(await cell()).hue, (await cell()).spawner, (await cell()).name], ["amber", other, "Pair"]);
		await runs(id, `return grid.change_cell({ cell: "Pair", lead: "" });`);
		assert.equal((await cell()).spawner, null);
		await runs(id, `return grid.change_cell({ cell: "Pair", lead: "Boss" });`);
		assert.equal((await cell()).spawner, id);
		const why = await runs<{ refused: string }>(id, `return grid.change_cell({ cell: "Pair", lead: "Ann" });`);
		assert.match(why.refused, /only an operator leads a cell/u);
		await runs(id, `return grid.dissolve_cell({ cell: "pair" });`);
		assert.deepEqual(await w.settled("cells"), []);
		assert.equal((await w.agent("Ann")).cell, null);
		for (const does of [
			(use: Use, ctx: Root) => use.updateCell({ id: "no-such", hue: "red" }, ctx),
			(use: Use, ctx: Root) => use.dissolveCell({ id: "no-such" }, ctx),
		]) {
			await assert.rejects(asAgent(id, does), /that cell is not on the grid/u);
		}
	});

	it("gives a note another name, takes it off, and shows it again", async () => {
		const id = await boss(STEPS);
		const { thing } = await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", text: "One" }, ctx));
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Aside" }, ctx));
		const names = async () => (await w.settled("pins")).map(({ name }) => name);
		await runs(id, `return grid.change_note({ note: "Plan", name: "Roadmap", scope: "linked" });`);
		assert.deepEqual(await names(), ["Roadmap", "Aside"]);
		assert.equal(sure((await w.settled("pins"))[0]).scope, "linked");
		// The document itself has it.
		assert.equal(await w.asServer(async (root) => (await root.get(Things, {})).nameOf({ thing }, root)), "Roadmap");
		const taken = await runs<{ refused: string }>(id, `return grid.change_note({ note: "Roadmap", name: "aside" });`);
		assert.match(taken.refused, /there is a note named aside/u);
		await runs(id, `return grid.take_off_note({ note: "Roadmap" });`);
		assert.deepEqual(await names(), ["Aside"]);
		await runs(id, `return grid.show_note({ thing: "${thing}" }); `);
		await runs(id, `return grid.show_note({ thing: "${thing}" }); `);
		assert.deepEqual(await names(), ["Aside", "Roadmap"]);
		// Where and how large it is said to be, as with a new one.
		await runs(
			id,
			`await grid.take_off_note({ note: "Roadmap" }); await grid.show_note({ thing: "${thing}", at: { beside: "Aside", side: "below", gap: 40 }, width: 500, height: 300 });`,
		);
		const [aside, again] = (await w.settled("pins")).map(({ x, y, w: wide, h }) => ({ x, y, wide, h }));
		assert.deepEqual(again, { x: sure(aside).x, y: sure(aside).y + sure(aside).h + 40, wide: 500, h: 300 });
		const back = sure((await w.settled("pins"))[1]);
		assert.deepEqual([back.thing, back.kind, back.scope], [thing, "pi.markdown-documents.document", "grid"]);
		assert.ok((await w.settled("links")).some(({ a, b }) => [a, b].includes(back.id) && [a, b].includes(id)));
		// Both or neither: where the name is refused, who sees it stays, too.
		await assert.rejects(
			asAgent(id, (use, ctx) => use.changeNote({ id: back.id, name: "Aside", scope: "linked" }, ctx)),
			/there is a note named Aside/u,
		);
		assert.equal(sure((await w.settled("pins"))[1]).scope, "grid");
		// What every project reads is the person's to name.
		await w.as(({ edit }, ctx) => edit.setScope({ id: back.id, scope: "global" }, ctx));
		await assert.rejects(
			asAgent(id, (use, ctx) => use.changeNote({ id: back.id, name: "Mine" }, ctx)),
			/a global note.*the person's/u,
		);
	});

	it("shows nothing that isn't in the project, is no note, or that it or its person can't open, and names none anew", async () => {
		const id = await boss();
		const shows = (thing: string) =>
			asAgent(id, (use, ctx) => use.showThing({ thing: thing as ThingId, sector: "core" }, ctx));
		await assert.rejects(shows("01a2a8db-44e2-71e9-8ac6-64d6eb815ebb"), /nothing by that id/u);
		await assert.rejects(shows(w.grid), /only documents, boards and widgets/u);
		const makeIn = (workspace: WorkspaceId, name: string) =>
			w.asServer(async (root) => {
				const by = { kind: "person", person: w.owner.person } as const;
				const input = { markdown: "x" };
				const things = await root.get(Things, {});
				return (await makeThing(things, DocumentKind, { workspace, name, input, by }, root)).thing;
			});
		// In a session of its own, where only that one's agents are.
		const alone = (await w.makeSession("Alone")) as string as WorkspaceId;
		await assert.rejects(shows(await makeIn(alone, "Hidden")), /nothing by that id.*moved to the project first/u);
		// One a person hid from the operator's own session.
		const kept = await makeIn(w.home, "Kept from it");
		await w.link.root(async (ctx) => {
			const session = withTicks(await ctx.get(Workspace, { workspace: id }), "hide");
			await sure(session?.hideThing)({ thing: kept, shown: false }, ctx);
		}, context);
		await assert.rejects(shows(kept), /nothing by that id/u);
		// Nor can it change it, where a person put it on the grid.
		const [{ id: hidden }, { id: seen, thing: style }] = await w.as(async ({ edit }, ctx) => {
			const kind = DocumentKind.name;
			const pin = await edit.pin({ thing: kept, kind, name: "Kept from it", ...SPOT }, ctx);
			return [pin, await edit.addNote({ name: "Style", scope: "global" }, ctx)];
		});
		const names = (note: string) => asAgent(id, (use, ctx) => use.changeNote({ id: note, name: "Mine" }, ctx));
		await assert.rejects(names(hidden), /not on the grid any more/u);
		await w.as(({ edit }, ctx) => edit.remove({ ids: [hidden, seen], archive: false }, ctx));
		const { id: plan } = await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan" }, ctx));
		// An operator made by one who may see less than its own session does.
		const mo = await person(w.t, { name: "Mo" }, context);
		await w.asServer((root) => editBoard(w.grid, worksFor(mo.person), root));
		await assert.rejects(shows(await makeIn(w.home, "Theirs")), /nothing by that id that you and the person/u);
		// A global note its session may open, and its person not; and one that person may not name anew.
		await assert.rejects(shows(style), /nothing by that id that you and the person/u);
		await assert.rejects(names(plan), /may not rename that note/u);
		assert.deepEqual(
			(await w.settled("pins")).map(({ name }) => name),
			["Plan"],
		);
	});
});

describe("each of these calls", () => {
	type Does = (use: Use, ctx: Root) => Promise<unknown>;
	const looks: readonly Does[] = [(use, ctx) => use.overview({}, ctx), (use, ctx) => use.seeTasks({}, ctx)];
	/** What changes something, each done to what `on` names. */
	const changesTo = (
		on: Readonly<Record<"cell" | "note" | "daemon" | "task", string>> & {
			readonly ann: SessionId;
			readonly thing: ThingId;
		},
	): readonly Does[] => [
		(use, ctx) => use.stop({ ids: [on.ann] }, ctx),
		(use, ctx) => use.takeBack({ id: on.task }, ctx),
		(use, ctx) => use.changeDaemon({ id: on.daemon, name: "x" }, ctx),
		(use, ctx) => use.runDaemon({ id: on.daemon }, ctx),
		(use, ctx) => use.updateCell({ id: on.cell, hue: "red" }, ctx),
		(use, ctx) => use.dissolveCell({ id: on.cell }, ctx),
		(use, ctx) => use.changeNote({ id: on.note, name: "x" }, ctx),
		(use, ctx) => use.showThing({ thing: on.thing }, ctx),
		(use, ctx) => use.remove({ ids: [on.note], archive: false }, ctx),
		(use, ctx) => use.bringBack({ names: ["Gone"] }, ctx),
		(use, ctx) => use.updateSector({ id: "core", hue: "red" }, ctx),
	];
	const parts = () =>
		Promise.all((["cells", "pins", "daemons", "agents", "sectors"] as const).map((part) => w.settled(part)));

	it("is refused by the server to an agent that is no operator, and changes nothing while the grid is frozen", async () => {
		const id = await boss();
		const [ann, gone] = [await w.add("Ann", ["ok"]), await w.add("Gone", ["ok"])];
		const [cell, note, daemon] = await w.as(async ({ edit }, ctx) => [
			await edit.makeCell({ name: "Pair", members: [ann] }, ctx),
			await edit.addNote({ name: "Plan" }, ctx),
			await edit.putDaemon({ name: "Look", prompt: "Look.", to: ann, rule: { kind: "every", minutes: 60 } }, ctx),
		]);
		await asAgent(id, (use, ctx) => use.remove({ ids: [gone], archive: true }, ctx));
		const plain = await w.add("Plain", BUSY);
		const task = await gives(id, plain);
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: true }, ctx));
		const changes = changesTo({
			ann,
			cell: cell.id,
			note: note.id,
			thing: note.thing,
			daemon: daemon.id,
			task,
		});
		const was = await parts();
		for (const does of changes) {
			await assert.rejects(asAgent(id, does), /froze this grid/u, String(does));
		}
		for (const does of looks) {
			await asAgent(id, does);
		}
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: false }, ctx));
		for (const does of [...looks, ...changes]) {
			await assert.rejects(asAgent(plain, does), /only an operator does this/u, String(does));
		}
		assert.deepEqual(await parts(), was);
		await w.as(({ edit }, ctx) => edit.stop({ ids: [plain] }, ctx));
	});
});
