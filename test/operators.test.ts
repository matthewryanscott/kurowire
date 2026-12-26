// What an operator may do with the grid as a whole, and what it may not: as its model would, and past its tools, as the
// server has it. No page.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	type PersonId,
	type SessionId,
	type Static,
	type ThingId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { person } from "@earendil-works/pi-roam/v1/testing";
import type { Board } from "../board.ts";
import type { Root } from "../root.ts";
import type { Overview, SeenTask } from "../seen.ts";
import type { Agent, Link } from "../shapes.ts";
import { edit as editBoard } from "../store.ts";
import { sure } from "../sure.ts";
import { workOf } from "../transcript.ts";
import { assign, call, kurowireServer, type World, world } from "./kit.ts";
import { sorted } from "./lists.ts";
import "./proof.ts";
import { STEPS, stepsIn, type Use } from "./steps.ts";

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

const { runs, asAgent } = stepsIn(() => w);
const boss = (words: readonly string[] = ["ok"], name = "Boss") => w.add(name, words, { operator: true });

/** What keeps an agent at work for as long as a test takes. */
const BUSY = [call("bash", { command: "sleep 50" }), "Never."];
/** Spawns agent `name` for operator `by`. */
const spawned = async (by: SessionId, name: string, words: readonly string[] = BUSY) => {
	const { id } = await asAgent(by, (use, ctx) => use.addAgent({ name }, ctx));
	await w.scripted(id, words);
	return id;
};
/** A grid whose agents all act for `who`. */
const worksFor =
	(who: PersonId) =>
	(board: Board): Board => ({
		...board,
		agents: board.agents.map((agent) => ({ ...agent, sponsor: { kind: "person", person: who } })),
	});
const SPOT = { sector: "core", x: 0, y: 2000, w: 340, h: 300 };
let calls = 0;
/** Gives agent `to` a task from agent `by`; its id. */
const gives = async (by: SessionId, to: SessionId, title = "Job") => {
	calls += 1;
	const task = { to, title, details: "x" };
	const { tasks } = await asAgent(by, (use, ctx) =>
		use.assign({ tasks: [task], gather: false, call: `call-${calls}` }, ctx),
	);
	return sure(tasks[0]);
};
const isAtWork = async (id: SessionId) => (await w.asServer((root) => workOf(id, root))) !== undefined;
/** Waits until agent `id` is at work. */
const atWork = async (id: SessionId) => {
	for (let tries = 0; tries < 200; tries++) {
		if (await isAtWork(id)) {
			return;
		}
		await nap(100);
	}
	throw new Error("it never got to work");
};
const stops = (by: SessionId, ...ids: readonly string[]) => asAgent(by, (use, ctx) => use.stop({ ids: [...ids] }, ctx));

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

describe("whose run an operator ends", () => {
	it("stops one it spawned and one on its own task, by name or as a cell, and whoever gave the task is told", async () => {
		const id = await boss(STEPS);
		const lead = await w.add("Lead", [assign([{ to: "Ann", title: "Build", details: "x" }]), "Asked.", "Noted."], {
			operator: true,
		});
		const ann = await spawned(id, "Ann");
		await w.tell(lead, "Go");
		await atWork(ann);
		assert.deepEqual(await runs(id, `return grid.stop({ agents: ["ann"] });`), { stopped: ["Ann"], left: [] });
		assert.equal(await isAtWork(ann), false);
		await w.heard(lead, /\[Cancelled: task \w+: Build\]\n\nThe agent was stopped while it worked on it/u);

		const [bob, cy] = [await w.add("Bob", BUSY), await w.add("Cy", BUSY)];
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Pair", members: [bob, cy] }, ctx));
		const other = await boss(["ok"], "Other");
		await gives(other, bob);
		await atWork(bob);
		const [pair] = await w.settled("cells");
		assert.deepEqual(await stops(other, sure(pair).id), {
			stopped: ["Bob"],
			left: [{ name: "Cy", why: "It isn't at work" }],
		});
	});

	it("leaves one a person talks with, one on another's task, and itself, and says why", async () => {
		const [id, lead] = [await boss(), await boss(["ok"], "Lead")];
		// Whoever a person set to work, wrote to while it works, or whose run read what they wrote.
		const [asked, queued] = [await spawned(id, "Asked"), await spawned(id, "Queued")];
		const steered = await spawned(id, "Steered", [call("bash", { command: "sleep 3" }), ...BUSY]);
		await w.tell(asked, "How is it?");
		await gives(id, queued);
		await gives(id, steered);
		await Promise.all([asked, queued, steered].map(atWork));
		await w.tell(queued, "And this, once you are done");
		await w.asServer(async (root) =>
			(await root.get(SessionControl, { session: steered })).send(
				{
					text: "Mind the edges",
					author: { kind: "person", person: w.owner.person, name: "Ghost" },
					requestId: "steer",
					whenBusy: "steer",
				},
				root,
			),
		);
		await w.heard(steered, /Mind the edges/u);
		// One on another's task, with one of the operator's own still waiting to be read.
		const theirs = await w.add("Theirs", BUSY);
		await gives(lead, theirs);
		await atWork(theirs);
		await gives(id, theirs, "Later");
		const { stopped, left } = await stops(id, asked, queued, steered, theirs, id);
		assert.deepEqual(stopped, []);
		const why = Object.fromEntries(left.map((each) => [each.name, each.why]));
		for (const name of ["Asked", "Queued", "Steered"]) {
			assert.match(sure(why[name]), /A person is talking with it.*message it, or tell the person/u, name);
		}
		assert.match(sure(why.Theirs), /didn't spawn it, and it isn't on a task you gave.*message it/u);
		assert.match(sure(why.Boss), /That is you/u);
		for (const each of [asked, queued, steered, theirs]) {
			assert.ok(await isAtWork(each));
		}
		// A person stops any of them.
		const all = await w.as(({ edit }, ctx) => edit.stop({ ids: [asked, queued, steered, theirs] }, ctx));
		assert.equal(all.stopped.length, 4);
	});

	it("stops one a person talked with before, once it is on something else", async () => {
		const id = await boss();
		const ann = await w.add("Ann", ["Hello.", ...BUSY]);
		await w.tell(ann, "Hi");
		await w.heard(ann, /Hello\./u);
		await gives(id, ann);
		await w.heard(ann, /\] Job/u);
		await atWork(ann);
		assert.deepEqual((await stops(id, ann)).stopped, ["Ann"]);
	});

	it("puts nobody away whose work isn't its own to end: not by a dismissal, a close or a merge that closes", async () => {
		const id = await boss();
		await w.as(({ edit }, ctx) => edit.setSettings({ operatorsMerge: true }, ctx));
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Fix" }, ctx));
		const ann = await w.add("Ann", BUSY, { sector: sector.id });
		const idle = await w.add("Idle", ["ok"], { sector: sector.id });
		await w.tell(ann, "Do it");
		await atWork(ann);
		await w.settled("agents", (all) => all.length === 3);
		const refused = /nothing was done.*Ann: A person is talking with it/u;
		await assert.rejects(
			asAgent(id, (use, ctx) => use.remove({ ids: [ann, idle], archive: true }, ctx)),
			refused,
		);
		await assert.rejects(
			asAgent(id, (use, ctx) => use.closeSector({ id: sector.id, discard: true }, ctx)),
			refused,
		);
		await assert.rejects(
			asAgent(id, (use, ctx) => use.mergeSector({ id: sector.id, close: true }, ctx)),
			refused,
		);
		assert.ok(await isAtWork(ann));
		assert.equal((await w.agents()).length, 3);
		assert.ok(existsSync(sector.folder));
		// Who does nothing may go, whoever talked with them last; and whom it may stop, at work or not.
		await asAgent(id, (use, ctx) => use.remove({ ids: [idle], archive: true }, ctx));
		const own = await spawned(id, "Own");
		await gives(id, own);
		await atWork(own);
		await asAgent(id, (use, ctx) => use.remove({ ids: [own], archive: true }, ctx));
		assert.deepEqual((await w.agents()).map(({ name }) => name).toSorted(), ["Ann", "Boss"]);
	});

	it("takes back what it gave itself, and nobody else's: that is the person's", async () => {
		const [id, lead] = [await boss(), await boss(["ok"], "Lead")];
		const ann = await w.add("Ann", BUSY);
		const [own, theirs] = [await gives(id, ann, "Own"), await gives(lead, ann, "Theirs")];
		const takes = (task: string) => asAgent(id, (use, ctx) => use.takeBack({ id: task }, ctx));
		await assert.rejects(takes(theirs), /Lead gave that task.*message Lead, or tell the person/u);
		await takes(own);
		await w.as(({ edit }, ctx) => edit.takeBack({ id: theirs }, ctx));
		await w.tasks((all) => all.every(({ state }) => state === "cancelled"));
		await w.as(({ edit }, ctx) => edit.stop({ ids: [ann] }, ctx));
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
		const back = sure((await w.settled("pins"))[1]);
		assert.deepEqual([back.thing, back.kind, back.scope], [thing, "pi.markdown-documents.document", "grid"]);
		assert.ok((await w.settled("links")).some(({ a, b }) => [a, b].includes(back.id) && [a, b].includes(id)));
		// What every project reads is the person's to name.
		await w.as(({ edit }, ctx) => edit.setScope({ id: back.id, scope: "global" }, ctx));
		await assert.rejects(
			asAgent(id, (use, ctx) => use.renameNote({ id: back.id, name: "Mine" }, ctx)),
			/a global note.*the person's/u,
		);
	});

	it("shows nothing that isn't in the project, is no note, or that its person can't open", async () => {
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
		// An operator made by one who may see less than its own session does.
		const mo = await person(w.t, { name: "Mo" }, context);
		await w.asServer((root) => editBoard(w.grid, worksFor(mo.person), root));
		await assert.rejects(shows(await makeIn(w.home, "Theirs")), /nothing by that id that you and the person/u);
		assert.deepEqual(await w.settled("pins"), []);
	});
});

describe("an agent that was dismissed", () => {
	const isAway = (id: SessionId) =>
		w.link
			.root((ctx) => ctx.get(Workspace, { workspace: id }), context)
			.then(
				() => false,
				() => true,
			);

	it("comes back by its name as it was: its card, its cell, its uplinks but one a person cut, and what was said", async () => {
		const id = await boss(STEPS);
		const more = { role: "Builder", brief: "Build it.", x: 40, y: 900 };
		const ann = await w.add("Ann", ["Hello.", "Here again."], more);
		const [bob, cy] = [await w.add("Bob", ["ok"]), await w.add("Cy", ["ok"])];
		const lead = await boss(["ok"], "Lead");
		await w.as(async ({ edit }, ctx) => {
			await edit.makeCell({ name: "Pair", members: [ann, bob] }, ctx);
			const { id: note } = await edit.addNote({ name: "Spec", scope: "linked" }, ctx);
			for (const end of [note, cy, lead]) {
				await edit.link({ a: ann, b: end }, ctx);
			}
			await edit.unlink({ a: ann, b: cy }, ctx);
		});
		await w.tell(ann, "Hi");
		await w.heard(ann, /Hello\./u);
		const [agents, links] = [await w.agents(), await w.settled("links")];
		await runs(id, `return grid.dismiss({ agents: ["Ann", "Lead"] });`);
		assert.ok(await isAway(ann));
		const { dismissed } = await runs<Static<typeof Overview>>(id, "return grid.overview();");
		assert.deepEqual(dismissed.map(({ name, role, sector }) => [name, role, sector]).toSorted(), [
			["Ann", "Builder", "Core"],
			["Lead", "", "Core"],
		]);
		const none = await runs<{ refused: string }>(id, `return grid.bring_back({ agents: ["Ann", "Zoe"] });`);
		assert.match(none.refused, /nobody named Zoe was dismissed here.*Ann/u);
		assert.ok(await isAway(ann));

		assert.deepEqual(await runs(id, `return grid.bring_back({ agents: ["ann", "Lead"] });`), {
			agents: [
				{ name: "Ann", sector: "Core" },
				{ name: "Lead", sector: "Core" },
			],
		});
		const byId = <T extends { readonly id: string }>(all: readonly T[]) => sorted(all, (one) => one.id);
		// All of it: whom Lead works for, too.
		assert.deepEqual(byId(await w.agents()), byId(agents));
		const pairs = (all: readonly Link[]) => sorted(all.map(({ a, b }) => sorted([a, b]).join(" ")));
		assert.deepEqual(pairs(await w.settled("links")), pairs(links));
		const cut = await runs<{ refused: string }>(id, `return grid.add_uplink({ a: "Ann", b: "Cy" });`);
		assert.match(cut.refused, /only a person/u);
		await w.tell(ann, "Still there?");
		assert.match(await w.heard(ann, /Here again/u), /Hi.*Hello\..*Still there/su);
		const twice = await runs<{ refused: string }>(id, `return grid.bring_back({ agents: ["Ann"] });`);
		assert.match(twice.refused, /nobody named Ann was dismissed here. There are: nobody/u);
	});

	it("comes to Core and works in its folder when its sector is closed", async () => {
		const id = await boss();
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Fix" }, ctx));
		const ann = await w.add("Ann", [call("bash", { command: "touch here.txt" }), "Done."], { sector: sector.id });
		await asAgent(id, (use, ctx) => use.closeSector({ id: sector.id, discard: true }, ctx));
		const back = await asAgent(id, (use, ctx) => use.bringBack({ names: ["Ann"] }, ctx));
		assert.deepEqual(back.agents, [{ name: "Ann", sector: "Core" }]);
		await w.tell(ann, "Go");
		await w.heard(ann, /Done\./u);
		assert.ok(existsSync(join(w.folder, "here.txt")));
	});

	it("stays away where operators add nobody, where it is on another grid, for a person who may not change it, or deleted", async () => {
		const id = await boss();
		const ann = await w.add("Ann", ["ok"]);
		await asAgent(id, (use, ctx) => use.remove({ ids: [ann], archive: true }, ctx));
		const back = () => asAgent(id, (use, ctx) => use.bringBack({ names: ["Ann"] }, ctx));
		await w.as(({ edit }, ctx) => edit.setSettings({ operatorsSpawn: false }, ctx));
		await assert.rejects(back(), /adding agents is the person's here/u);
		await w.as(({ edit }, ctx) => edit.setSettings({ operatorsSpawn: true, maxAgents: 1 }, ctx));
		await assert.rejects(back(), /may have 1 agents and has 1/u);
		await w.as(({ edit }, ctx) => edit.setSettings({ maxAgents: 0 }, ctx));

		const second = await w.makeGrid("Second");
		const put = (agents: Agent[]) => w.asServer((root) => editBoard(second, (now) => ({ ...now, agents }), root));
		await put([{ ...(await w.agent("Boss")), id: ann, name: "Ann" }]);
		await assert.rejects(back(), /Ann is on a grid already/u);
		await put([]);

		const mo = await person(w.t, { name: "Mo" }, context);
		await w.asServer((root) => editBoard(w.grid, worksFor(mo.person), root));
		await assert.rejects(back(), /isn't yours to change/u);
		assert.ok(await isAway(ann));
		assert.equal((await w.agents()).length, 1);

		await w.asServer((root) => editBoard(w.grid, worksFor(w.owner.person), root));
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
			await place.removeWorkspace({ workspace: ann }, ctx);
		}, context);
		await assert.rejects(back(), /the session of Ann can't be brought back/u);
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
		(use, ctx) => use.renameNote({ id: on.note, name: "x" }, ctx),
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
