// Whose work an operator may end, by a stop, a dismissal, a close or by taking a task back, and how that is told. No page.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, type SessionId, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { callsAnswer } from "@earendil-works/pi-roam/v1/testing";
import { type Named, PERSON, type Talk, Tracing, UNKNOWN, type Word } from "../board/matters.ts";
import { Queue } from "../contract.ts";
import { requestsOf } from "../deliver.ts";
import { workOf } from "../ops/whose.ts";
import { sure } from "../sure.ts";
import { runNow } from "../transcript.ts";
import { assign, call, kurowireServer, script, type World, world } from "./kit.ts";
import { sorted } from "./lists.ts";
import "./proof.ts";
import { BUSY, STEPS, stepsIn } from "./steps.ts";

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

const { runs, asAgent, boss, spawned, gives, isAtWork, atWork } = stepsIn(() => w);
const stops = (by: SessionId, ...ids: readonly string[]) => asAgent(by, (use, ctx) => use.stop({ ids: [...ids] }, ctx));
/** Waits until agent `id` has ended its run, and its session says so. */
const isThrough = async (id: SessionId) => {
	for (let tries = 0; tries < 200; tries++) {
		if ((await w.asServer((root) => runNow(id, root))).state !== "working") {
			return;
		}
		await nap(50);
	}
	throw new Error("it never came to an end");
};
/** Waits until `is` says so. */
const comesTrue = async (is: () => Promise<boolean>) => {
	for (let tries = 0; tries < 300; tries++) {
		if (await is()) {
			return;
		}
		await nap(100);
	}
	throw new Error("it never came true");
};
const putsAway = (by: SessionId, id: SessionId) =>
	asAgent(by, (use, ctx) => use.remove({ ids: [id], archive: true }, ctx));

describe("whose run an operator ends", () => {
	it("stops one it spawned and one on its own task, by name or as a cell, and whoever gave the task is told", async () => {
		const id = await boss(STEPS);
		const lead = await w.add("Lead", [assign([{ to: "Ann", title: "Build", details: "x" }]), "Asked.", "Noted."], {
			operator: true,
		});
		const ann = await spawned(id, "Ann");
		await w.tell(lead, "Go");
		await atWork(ann);
		assert.deepEqual(await runs(id, `return grid.stop({ agents: ["ann"] });`), {
			stopped: ["Ann"],
			left: [],
			next: [],
		});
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
			next: [],
		});
	});

	it("leaves what a person asked for, one on another's task, and itself, and says why", async () => {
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
			assert.match(
				sure(why[name]),
				/A person waits for what it is on, or wrote to it since.*message it, or tell the person/u,
				name,
			);
		}
		assert.match(sure(why.Theirs), /didn't spawn it, and what it is on isn't for you alone.*message it/u);
		assert.match(sure(why.Boss), /That is you/u);
		for (const each of [asked, queued, steered, theirs]) {
			assert.ok(await isAtWork(each));
		}
		// A person stops any of them.
		const all = await w.as(({ edit }, ctx) => edit.stop({ ids: [asked, queued, steered, theirs] }, ctx));
		assert.equal(all.stopped.length, 4);
	});

	// Meant so: whoever spawned an agent answers for it. Only a person's words come before that.
	it("stops one it spawned at another's task too, but not one a person has a word with", async () => {
		const [id, lead] = [await boss(), await boss(["ok"], "Lead")];
		const [mine, asked] = [await spawned(id, "Mine"), await spawned(id, "Asked")];
		const theirs = await w.add("Theirs", BUSY);
		for (const each of [mine, asked, theirs]) {
			await gives(lead, each);
			await atWork(each);
		}
		await w.tell(asked, "How is it going?");
		const { stopped, left } = await stops(id, mine, asked, theirs);
		assert.deepEqual(stopped, ["Mine"]);
		assert.deepEqual(
			left.map(({ name, why }) => [name, why.split(".")[0]]),
			[
				["Asked", "A person waits for what it is on, or wrote to it since"],
				["Theirs", "You didn't spawn it, and what it is on isn't for you alone"],
			],
		);
		assert.deepEqual([await isAtWork(mine), await isAtWork(asked), await isAtWork(theirs)], [false, true, true]);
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
		const refused = /nothing was done.*Ann: A person waits for what it is on/u;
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

	it("leaves a person's work that was passed on, while it is away and once its answer is back", async () => {
		const id = await boss();
		const bob = await w.add("Bob", [call("bash", { command: "sleep 4" }), "Here is my part."]);
		const ann = await spawned(id, "Ann", [
			assign([{ to: "Bob", title: "Part", details: "x" }]),
			"Asked Bob.",
			...BUSY,
		]);
		await w.as(({ edit }, ctx) => edit.link({ a: ann, b: bob }, ctx));
		await w.tell(ann, "Do this for me");
		await w.heard(ann, /Asked Bob/u);
		await isThrough(ann);
		await assert.rejects(putsAway(id, ann), /Ann: A person waits for what it is on/u);
		await w.heard(ann, /Here is my part/u);
		await atWork(ann);
		assert.match(sure((await stops(id, ann)).left[0]).why, /A person waits for/u);
		await assert.rejects(putsAway(id, ann), /Ann: A person waits for what it is on/u);
		// Its own work, passed on just so, is its own to end.
		const cy = await spawned(id, "Cy", [assign([{ to: "Bob", title: "Other", details: "x" }]), "Asked.", ...BUSY]);
		await w.as(({ edit }, ctx) => edit.link({ a: cy, b: bob }, ctx));
		await gives(id, cy);
		await w.heard(cy, /Answer to task \w+: Other/u);
		await atWork(cy);
		assert.deepEqual((await stops(id, cy)).stopped, ["Cy"]);
	});

	it("leaves a subagent at what a person asked for, though its agent is through, and what it brings back", async () => {
		const id = await boss();
		// The subagent has the same script: it can't spawn one, and does the work.
		const helped = (seconds: number) => [
			script(
				`try { return await tools.pi__subagents__tools__spawn({ name: "side", task: "Go" }); } catch { return await tools.bash({ command: "echo in > side.txt; sleep ${seconds}" }); }`,
			),
			"That is it.",
			...BUSY,
		];
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Fix", kind: "shared" }, ctx));
		const { id: ann } = await asAgent(id, (use, ctx) => use.addAgent({ name: "Ann", sector: sector.id }, ctx));
		await w.scripted(ann, helped(6));
		await w.tell(ann, "Do it with a subagent");
		const sideAtWork = async (of: SessionId) => {
			for (let tries = 0; tries < 200; tries++) {
				const { main, helpers } = sure(await w.asServer((root) => workOf(of, root)));
				if (main === undefined && helpers.length > 0) {
					return;
				}
				await nap(50);
			}
			throw new Error("its subagent never worked alone");
		};
		await sideAtWork(ann);
		assert.match(sure((await stops(id, ann)).left[0]).why, /Only a subagent of it is at work/u);
		await assert.rejects(putsAway(id, ann), /Ann: A person waits for what it is on/u);
		await assert.rejects(
			asAgent(id, (use, ctx) => use.closeSector({ id: sector.id }, ctx)),
			/Ann: A person waits for what it is on/u,
		);
		// What the subagent brings back goes on with the same.
		await atWork(ann);
		assert.match(sure((await stops(id, ann)).left[0]).why, /A person waits for/u);

		const own = await spawned(id, "Own", helped(50));
		await gives(id, own);
		await sideAtWork(own);
		await putsAway(id, own);
		assert.deepEqual((await w.agents()).map(({ name }) => name).toSorted(), ["Ann", "Boss"]);
	});

	it("counts the task an agent is on now, not one it has passed on and waits for", async () => {
		const [id, lead] = [await boss(), await boss(["ok"], "Lead")];
		await w.add("Cy", BUSY);
		const bob = await boss([assign([{ to: "Cy", title: "Part", details: "x" }]), "Waiting for Cy.", ...BUSY], "Bob");
		await gives(id, bob, "Whole");
		await w.heard(bob, /Waiting for Cy/u);
		await gives(lead, bob, "Other");
		await w.heard(bob, /\] Other/u);
		await atWork(bob);
		assert.match(sure((await stops(id, bob)).left[0]).why, /isn't for you alone/u);
		await assert.rejects(putsAway(id, bob), /Bob: You didn't spawn it/u);
		assert.ok(await isAtWork(bob));
		assert.deepEqual((await stops(lead, bob)).stopped, ["Bob"]);
	});

	it("leaves the tasks that wait for one it stops: they are taken up next, and it is told whose", async () => {
		const id = await boss(["ok", "Heard."]);
		const lead = await boss(["Thanks."], "Lead");
		const ann = await w.add("Ann", [call("bash", { command: "sleep 50" }), "This one is done."]);
		await gives(id, ann, "Mine");
		await w.heard(ann, /\] Mine/u);
		await atWork(ann);
		await gives(lead, ann, "Theirs");
		assert.deepEqual(await stops(id, ann), {
			stopped: ["Ann"],
			left: [],
			next: [{ name: "Ann", task: "Theirs", from: "Lead" }],
		});
		await w.heard(lead, /\[Answer to task \w+: Theirs\]\n\nThis one is done/u);
		const tasks = await w.tasks((all) => all.every(({ state }) => state !== "open") && all);
		assert.deepEqual(tasks.map(({ title, state }) => [title, state]).toSorted(), [
			["Mine", "cancelled"],
			["Theirs", "done"],
		]);
		assert.equal((await w.spoken(ann)).match(/\] Theirs/gu)?.length, 1);
	});
});

describe("what an operator's stop leaves as it is", () => {
	it("stops the others where one named with them is in Pi's archive, dismisses that one, and closes its sector", async () => {
		const id = await boss();
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Fix", kind: "shared" }, ctx));
		const [old, other] = [await w.add("Old", ["ok"]), await w.add("Other", ["ok"], { sector: sector.id })];
		const ann = await spawned(id, "Ann");
		await gives(id, ann);
		await atWork(ann);
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
			for (const workspace of [old, other]) {
				await place.archiveWorkspace({ workspace, archived: true }, ctx);
			}
		}, context);
		assert.deepEqual(await stops(id, ann, old), {
			stopped: ["Ann"],
			left: [{ name: "Old", why: "It isn't at work" }],
			next: [],
		});
		await putsAway(id, old);
		await asAgent(id, (use, ctx) => use.closeSector({ id: sector.id }, ctx));
		assert.deepEqual((await w.agents()).map(({ name }) => name).toSorted(), ["Ann", "Boss"]);
	});

	it("ends what it started however far that was passed on, and leaves nobody at work for one it dismissed", async () => {
		const id = await boss();
		const { id: lead } = await asAgent(id, (use, ctx) => use.addAgent({ name: "Lead", operator: true }, ctx));
		const [cy, dee] = [await spawned(lead, "Cy"), await spawned(lead, "Dee")];
		const parts = [
			{ to: "Cy", title: "Part", details: "x" },
			{ to: "Dee", title: "Other part", details: "x" },
		];
		await w.scripted(lead, [assign(parts), "Asked both.", "ok"]);
		await gives(id, lead, "Whole");
		await w.heard(lead, /Asked both/u);
		await Promise.all([cy, dee].map(atWork));
		// One that isn't of its crew, nor on work of its own.
		const stranger = await boss(["ok"], "Stranger");
		assert.match(sure((await stops(stranger, cy)).left[0]).why, /isn't for you alone/u);
		assert.deepEqual((await stops(id, cy)).stopped, ["Cy"]);
		await putsAway(id, lead);
		const all = await w.tasks((tasks) => tasks.every(({ state }) => state !== "open") && tasks);
		assert.equal(all.find(({ title }) => title === "Other part")?.result, "Who gave it was dismissed.");
		assert.deepEqual((await stops(id, dee)).stopped, ["Dee"]);
		// It is told, too, as soon as it reads on.
		await w.tell(dee, "Go on");
		await w.heard(dee, /Cancelled: task \w+: Other part\]\n\nThis task was taken back/u);
	});

	it("leaves what waits to be read: another's answer, a message, and the older task that waited for them", async () => {
		const [id, lead] = [await boss(), await boss(["Heard."], "Lead")];
		const bob = await w.add("Bob", [call("bash", { command: "sleep 2" }), "Bob's part."]);
		const ann = await w.add("Ann", [
			assign([{ to: "Bob", title: "Part", details: "x" }]),
			"Waiting for Bob.",
			call("bash", { command: "sleep 50" }),
			"The whole of it.",
		]);
		await w.as(({ edit }, ctx) => edit.link({ a: ann, b: bob }, ctx));
		await gives(lead, ann, "Whole");
		await w.heard(ann, /Waiting for Bob/u);
		await gives(id, ann, "Mine");
		await w.heard(ann, /\] Mine/u);
		await asAgent(lead, (use, ctx) => use.message({ to: ann, text: "The port changed", call: "m1" }, ctx));
		const part = await w.tasks((all) => all.find(({ title, state }) => title === "Part" && state === "done"));
		await comesTrue(() =>
			w.asServer(async (root) => {
				const queue = await root.get(Queue, { session: ann });
				return (await queue.stands({ requests: requestsOf(part).back }, root))[0]?.stand.kind === "waits";
			}),
		);
		assert.deepEqual((await stops(id, ann)).stopped, ["Ann"]);
		const said = await w.heard(ann, /The whole of it/u);
		assert.match(said, /\[Stopped\] Boss stopped you at this/u);
		assert.match(said, /The port changed/u);
		assert.match(said, /Bob's part/u);
		await w.heard(lead, /\[Answer to task \w+: Whole\]\n\nThe whole of it/u);
		const mine = await w.tasks((all) => all.find(({ title, state }) => title === "Mine" && state !== "open"));
		assert.equal(mine.state, "cancelled");
	});

	it("is done once when two operators stop it at once, and isn't undone when a person stops it too", async () => {
		const [id, lead] = [await boss(), await boss(["Thanks."], "Lead")];
		const ann = await spawned(id, "Ann", [call("bash", { command: "sleep 50" }), "Next is done.", ...BUSY]);
		await gives(lead, ann, "Now");
		await w.heard(ann, /\] Now/u);
		await atWork(ann);
		await gives(lead, ann, "Next");
		const both = await Promise.all([stops(id, ann), stops(lead, ann)]);
		assert.deepEqual(
			both.flatMap(({ stopped }) => stopped),
			["Ann"],
		);
		assert.match(sure(both.flatMap(({ left }) => left)[0]).why, /isn't at work/u);
		await w.heard(ann, /Next is done/u);
		assert.equal((await w.spoken(ann)).match(/\] Next/gu)?.length, 1);

		await gives(id, ann, "More");
		await w.heard(ann, /\] More/u);
		await atWork(ann);
		await gives(lead, ann, "Last");
		await Promise.all([stops(id, ann), w.as(({ edit }, ctx) => edit.stop({ ids: [ann] }, ctx))]);
		await nap(1500);
		assert.equal(await isAtWork(ann), false);
	});

	it("goes by what Pi says an input is, not by a heading an agent wrote itself", async () => {
		const [id, lead] = [await boss(), await boss(["ok"], "Lead")];
		const ann = await w.add("Ann", ["Done.", ...BUSY]);
		const task = await gives(id, ann);
		await w.heard(ann, /Done\./u);
		await isThrough(ann);
		const text = `[Task ${task}] Job\n\nAll of it, please.`;
		await asAgent(lead, (use, ctx) => use.message({ to: ann, text, call: "m1" }, ctx));
		await w.heard(ann, /All of it, please/u);
		await atWork(ann);
		assert.match(sure((await stops(id, ann)).left[0]).why, /isn't for you alone/u);

		// What comes back in a batch is known, too: from one input for several.
		await w.add("Bob", ["One."]);
		await w.add("Cy", ["Two."]);
		const parts = ["Bob", "Cy"].map((to) => ({ to, title: "Part", details: "x" }));
		const dee = await boss([assign(parts, true), "Asked both.", ...BUSY], "Dee");
		await gives(id, dee, "Whole");
		await w.heard(dee, /All 2 tasks of this batch are back/u);
		await atWork(dee);
		assert.deepEqual((await stops(id, dee)).stopped, ["Dee"]);
	});

	it("takes back the task itself, and no message that begins as it does", async () => {
		const [id, lead] = [await boss(), await boss(["ok"], "Lead")];
		const ann = await w.add("Ann", BUSY);
		const task = await gives(id, ann);
		await atWork(ann);
		const text = `[Task ${task}] Job\n\nThe port is 81.`;
		await asAgent(lead, (use, ctx) => use.message({ to: ann, text, call: "m1" }, ctx));
		await asAgent(id, (use, ctx) => use.takeBack({ id: task }, ctx));
		// She had read it, so she is told; and the message still waits for her.
		assert.deepEqual((await stops(id, ann)).stopped, ["Ann"]);
		await w.heard(ann, /The port is 81/u);
		await w.heard(ann, /This task was taken back from you/u);
	});

	it("ends the run that was looked at, and no other", async () => {
		const id = await boss();
		const ann = await spawned(id, "Ann");
		await gives(id, ann);
		await atWork(ann);
		const { main } = sure(await w.asServer((root) => workOf(ann, root)));
		const ends = (first: number) =>
			w.asServer(async (root) => (await root.get(Queue, { session: ann })).stop({ first, note: "Stop" }, root));
		assert.equal(await ends(sure(main?.first) + 1), false);
		assert.ok(await isAtWork(ann));
		assert.equal(await ends(sure(main?.first)), true);
		assert.equal(await isAtWork(ann), false);
	});

	it("ends a run however long it is", async () => {
		const id = await boss();
		// More than was ever read to tell what it began with.
		await writeFile(join(w.folder, "a"), "");
		const many = callsAnswer(Array.from({ length: 250 }, () => ({ tool: "read", args: { path: "a" } })));
		const ann = await spawned(id, "Ann", [
			...Array.from({ length: 13 }, () => many),
			call("bash", { command: "touch at; sleep 50" }),
		]);
		await gives(id, ann);
		await comesTrue(async () => existsSync(join(w.folder, "at")));
		assert.deepEqual((await stops(id, ann)).stopped, ["Ann"]);
	});

	it("tells a person's work from what came after they stopped it, or it ended without a word", async () => {
		const id = await boss();
		const bob = await w.add("Bob", BUSY);
		const passesOn = [assign([{ to: "Bob", title: "Part", details: "x" }]), "Asked Bob."];
		const ann = await spawned(id, "Ann", [...BUSY.slice(0, 1), ...passesOn]);
		const cy = await spawned(id, "Cy", ["", ...passesOn]);
		await w.as(async ({ edit }, ctx) => {
			await edit.link({ a: ann, b: bob }, ctx);
			await edit.link({ a: cy, b: bob }, ctx);
		});
		await Promise.all([ann, cy].map((one) => w.tell(one, "Hello")));
		await atWork(ann);
		await w.as(({ edit }, ctx) => edit.stop({ ids: [ann] }, ctx));
		await Promise.all([ann, cy].map(isThrough));
		for (const one of [ann, cy]) {
			await gives(id, one);
			await w.heard(one, /Asked Bob/u);
			await isThrough(one);
			await putsAway(id, one);
		}
		assert.deepEqual((await w.agents()).map(({ name }) => name).toSorted(), ["Bob", "Boss"]);
	});
});

describe("what an agent's work began with", () => {
	const MAIN = "1";
	const word = (id: number, from: Word["from"]): Word => ({ id, at: id * 10, from });
	const end = (id: number) => word(id, null);
	const said = (...words: Word[]): Talk => ({ words, whole: true });
	/** What a run of `key` from word `first` on began with, and which conversations are needed further back. */
	const began = (talks: Readonly<Record<string, Talk>>, key: string, first: number, named: Named = new Map()) => {
		const tracing = new Tracing(MAIN, new Map(Object.entries(talks)), named);
		tracing.run(key, first);
		return [sorted([...tracing.found]), [...tracing.short]];
	};
	const given = { id: "a1", at: 0, mine: false };
	const passedOn = (id: string, at: number) => ({ id, at, mine: true });

	it("is what it was given in this run, and nothing before it", () => {
		const talk = said(word(1, "person"), end(2), word(3, "agent"));
		const named: Named = new Map([[3, [given]]]);
		assert.deepEqual(began({ [MAIN]: talk }, MAIN, 3, named), [["a1"], []]);
		assert.deepEqual(began({ [MAIN]: talk }, MAIN, 1, named), [[PERSON, "a1"], []]);
		// An agent's plain words are nobody's task.
		assert.deepEqual(began({ [MAIN]: talk }, MAIN, 3), [[], []]);
	});
	it("is, for an answer, what it was on as it passed that work on", () => {
		const talk = said(word(1, "person"), end(3), word(4, "agent"), end(6), word(7, "agent"));
		const named = (...at: number[]): Named =>
			new Map([
				[4, [given]],
				[7, at.map((one) => passedOn(`p${one}`, one))],
			]);
		assert.deepEqual(began({ [MAIN]: talk }, MAIN, 7, named(20)), [[PERSON], []]);
		assert.deepEqual(began({ [MAIN]: talk }, MAIN, 7, named(50)), [["a1"], []]);
		// Two that come back together.
		assert.deepEqual(began({ [MAIN]: talk }, MAIN, 7, named(20, 50)), [[PERSON, "a1"], []]);
	});
	it("is, for a subagent and what it brings back, what its agent was on as it was given that", () => {
		const main = said(word(1, "person"), end(4), word(5, "agent"), end(8), word(9, { answers: "2" }));
		const named: Named = new Map([[5, [given]]]);
		const side = (...more: Word[]) => said(word(2, { by: MAIN }), end(3), ...more);
		assert.deepEqual(began({ [MAIN]: main, 2: side() }, MAIN, 9, named), [[PERSON], []]);
		assert.deepEqual(began({ [MAIN]: main, 2: side(word(6, { by: MAIN }), end(7)) }, MAIN, 9, named), [
			[PERSON, "a1"],
			[],
		]);
		// A person may write to a subagent, too.
		assert.deepEqual(began({ [MAIN]: main, 2: said(word(6, "person")) }, "2", 6, named), [[PERSON], []]);
	});
	it("asks for what was said further back, and can't be told where nothing says it", () => {
		const late = { words: [word(7, { answers: "2" })], whole: false };
		assert.deepEqual(began({ [MAIN]: late }, MAIN, 7), [[], ["2"]]);
		assert.deepEqual(began({ [MAIN]: late, 2: said(word(2, { by: MAIN }), end(3)) }, MAIN, 7), [[], [MAIN]]);
		assert.deepEqual(began({ [MAIN]: said(end(1)) }, MAIN, 1), [[UNKNOWN], []]);
	});
});
