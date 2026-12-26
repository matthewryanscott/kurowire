// What an operator may do with the grid as a whole, and what it may not: as its model would, and past its tools, as the
// server has it. No page.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { sure } from "../sure.ts";
import { workOf } from "../transcript.ts";
import { assign, call, kurowireServer, type World, world } from "./kit.ts";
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
