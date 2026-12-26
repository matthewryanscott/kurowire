// When a task's answer goes back, and which words are it: for real, on sessions that go from one task into the next.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { Task } from "../shapes.ts";
import { KurowireStore } from "../store.ts";
import { sure } from "../sure.ts";
import { assign, call, kurowireServer, modelsNamed, type World, world } from "./kit.ts";
import { sorted } from "./lists.ts";
import "./proof.ts";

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

const sleeps = (seconds: number) => call("bash", { command: `sleep ${seconds}` });
const task = (to: string, title: string) => ({ to, title, details: "x" });
/** An operator called `name` who gives `tasks` once it is told to, and notes what comes back. */
const leads = async (name: string, tasks: Parameters<typeof assign>[0], gather = false) => {
	const id = await w.add(name, [assign(tasks, gather), "Asked.", "Noted."], { operator: true });
	return { id, go: () => w.tell(id, "Go") };
};
/** Waits until the task called `title` is over; how all of them stand then. */
const over = (title: string) =>
	w.tasks((all) => {
		const found = all.find((each) => each.title === title && each.state !== "open");
		return found === undefined ? undefined : { found, stateOf: (of: string) => stateOf(all, of) };
	});
const stateOf = (all: readonly Task[], title: string) => all.find((each) => each.title === title)?.state;
const stop = (...ids: SessionId[]) => w.as(({ edit }, ctx) => edit.stop({ ids }, ctx));

describe("an answer", () => {
	it("goes back at once while its taker works on the next task", async () => {
		const lead = await leads("Lead", [task("Bob", "First"), task("Bob", "Second")]);
		const bob = await w.add("Bob", [sleeps(1), "First done.", sleeps(60), "Second done."]);
		await lead.go();
		const { found, stateOf: state } = await over("First");
		assert.deepEqual([found.state, found.result, state("Second")], ["done", "First done.", "open"]);
		await w.heard(lead.id, /Answer to task \w+: First\]\n\nFirst done\./u);
		await stop(bob);
		assert.equal((await over("Second")).found.state, "cancelled");
	});

	it("is its own for each of three who ask one after the other", async () => {
		const [ann, cy, dee] = await Promise.all(
			["Ann", "Cy", "Dee"].map((name) => leads(name, [task("Bob", `For ${name}`)])),
		);
		const bob = await w.add("Bob", [sleeps(3), "Ann's.", sleeps(3), "Cy's.", sleeps(60), "Dee's."]);
		await sure(ann).go();
		await w.heard(bob, /For Ann/u);
		await sure(cy).go();
		await w.heard(bob, /For Cy/u);
		await sure(dee).go();
		await w.heard(bob, /For Dee/u);
		const { found, stateOf: state } = await over("For Cy");
		assert.deepEqual([found.result, state("For Dee")], ["Cy's.", "open"]);
		assert.equal((await over("For Ann")).found.result, "Ann's.");
		await stop(bob);
	});

	it("is what its taker says once its helper is back, though another task was done meanwhile", async () => {
		const lead = await leads("Lead", [task("Bob", "First")]);
		const ann = await leads("Ann", [task("Bob", "Second")]);
		const bob = await w.add(
			"Bob",
			[assign([task("Cy", "Part")]), "Waiting for Cy.", "Second done.", "First done, with Cy's part."],
			{ operator: true },
		);
		await w.add("Cy", [sleeps(8), "My part."]);
		await lead.go();
		await w.heard(bob, /Waiting for Cy/u);
		await ann.go();
		const second = await over("Second");
		assert.deepEqual([second.found.result, second.stateOf("First")], ["Second done.", "open"]);
		assert.equal((await over("First")).found.result, "First done, with Cy's part.");
	});

	/** Bob has First, which waits for Dee, who takes `dee` seconds, and Second, which waits for Cy; then he says `said`. */
	const twoWaiting = async (dee: number, ...said: readonly string[]) => {
		const lead = await leads("Lead", [task("Bob", "First")]);
		const ann = await leads("Ann", [task("Bob", "Second")]);
		const asksDee = assign([task("Dee", "For first")]);
		const asksCy = assign([task("Cy", "For second")]);
		const bob = await w.add("Bob", [asksDee, "Waiting for Dee.", asksCy, "Waiting for Cy.", ...said], {
			operator: true,
		});
		const helper = await w.add("Dee", [sleeps(dee), "Dee's part."]);
		await w.add("Cy", [sleeps(8), "Cy's part."]);
		await lead.go();
		await w.heard(bob, /Waiting for Dee/u);
		await ann.go();
		await w.heard(bob, /Waiting for Cy/u);
		return { ann: ann.id, bob, dee: helper };
	};

	it("is there once its own helper is back, while another task waits for another helper", async () => {
		const { ann } = await twoWaiting(16, "Second done.", "Thanks, Dee.");
		const { found, stateOf: state } = await over("Second");
		assert.deepEqual([found.result, state("First")], ["Second done.", "open"]);
		await w.heard(ann, /Answer to task \w+: Second\]\n\nSecond done\./u);
		assert.equal((await over("First")).found.result, "Thanks, Dee.");
	});

	it("is there once its own helper is back, though another task was taken back that waited", async () => {
		const { dee } = await twoWaiting(60, "I leave First.", "Second done.");
		const first = sure((await w.settled("tasks")).find(({ title }) => title === "First"));
		await w.as(({ edit }, ctx) => edit.takeBack({ id: first.id }, ctx));
		const { found, stateOf: state } = await over("Second");
		assert.deepEqual([found.result, state("For first")], ["Second done.", "open"]);
		await stop(dee);
	});

	it("is its own though both helpers' answers came while their agent did something else", async () => {
		const parts = ["First, with Dee's part.", "Second, with Cy's part."];
		const { bob } = await twoWaiting(8, sleeps(10), "That is how it looks.", ...parts);
		await w.tell(bob, "Look at this");
		assert.equal((await over("First")).found.result, parts[0]);
		assert.equal((await over("Second")).found.result, parts[1]);
	});

	it("is its own though its helper answered while its agent was on another task, which it gave on too", async () => {
		const lead = await leads("Lead", [task("Bob", "First")]);
		const ann = await leads("Ann", [task("Bob", "Second")]);
		const said = ["Waiting for Dee.", "Second waits for Cy.", "First is 7.", "Second is 42."];
		const bob = await w.add(
			"Bob",
			[
				assign([task("Dee", "For first")]),
				sure(said[0]),
				sleeps(8),
				assign([task("Cy", "For second")]),
				...said.slice(1),
			],
			{ operator: true },
		);
		await w.add("Dee", [sleeps(4), "Dee's part."]);
		await w.add("Cy", [sleeps(5), "Cy's part."]);
		await lead.go();
		await w.heard(bob, /Waiting for Dee/u);
		await ann.go();
		assert.equal((await over("First")).found.result, "First is 7.");
		assert.equal((await over("Second")).found.result, "Second is 42.");
	});

	it("stays what it was when a daemon, another agent or a person has a word with its taker right after", async () => {
		const daemon = async (to: SessionId) => {
			const rule = { kind: "every", minutes: 60 } as const;
			const made = await w.as(({ edit }, ctx) =>
				edit.putDaemon({ name: "Digest", prompt: "A word.", to, rule }, ctx),
			);
			await w.as(({ edit }, ctx) => edit.runDaemon({ id: made.id }, ctx));
		};
		const agent = async () => {
			const cy = await w.add("Cy", [call("message_agent", { to: "Bob 1", message: "A word." }), "Told."], {
				operator: true,
			});
			await w.tell(cy, "Go");
			await w.heard(cy, /Told\./u);
		};
		const words = [daemon, agent, (to: SessionId) => w.tell(to, "A word.")];
		await Promise.all(
			words.map(async (say, n) => {
				const lead = await leads(`Lead ${n}`, [task(`Bob ${n}`, `Job ${n}`)]);
				const bob = await w.add(`Bob ${n}`, [sleeps(4), `Done ${n}.`, sleeps(60), "About the word."]);
				await lead.go();
				await w.heard(bob, /Job/u);
				await say(bob);
				assert.equal((await over(`Job ${n}`)).found.result, `Done ${n}.`);
				await stop(bob);
			}),
		);
	});

	it("is its own for each of three tasks given at once", async () => {
		const lead = await leads("Lead", [task("Bob", "One"), task("Bob", "Two"), task("Bob", "Three")]);
		await w.add("Bob", [sleeps(1), "One is done.", "Two is done.", "Three is done."]);
		await lead.go();
		assert.equal((await over("One")).found.result, "One is done.");
		assert.equal((await over("Two")).found.result, "Two is done.");
		assert.equal((await over("Three")).found.result, "Three is done.");
	});

	it("comes to both of two agents that ask each other", async () => {
		const ann = await w.add("Ann", [assign([task("Bob", "Paint it")]), "Asked Bob.", "Blue.", "It is painted."], {
			operator: true,
		});
		await w.add("Bob", [assign([task("Ann", "Which colour")]), "Asked Ann.", "Painted it blue."], { operator: true });
		await w.tell(ann, "Have it painted");
		assert.equal((await over("Which colour")).found.result, "Blue.");
		assert.equal((await over("Paint it")).found.result, "Painted it blue.");
		await w.heard(ann, /It is painted/u);
	});

	it("of a batch waits for the others, not for what its taker does next", async () => {
		const lead = await leads("Lead", [task("Bob", "Half"), task("Cy", "Other half")], true);
		const bob = await w.add("Bob", [sleeps(3), "Half done.", sleeps(60), "Never."]);
		await w.add("Cy", [sleeps(7), "Other half done."]);
		await lead.go();
		await w.heard(bob, /Half/u);
		await w.tell(bob, "And then this");
		const { stateOf: state } = await over("Half");
		assert.equal(state("Other half"), "open");
		assert.doesNotMatch(await w.spoken(lead.id), /Half done/u);
		assert.match(await w.heard(lead.id, /Other half done/u), /All 2 tasks of this batch are back.*Half done\./su);
		await stop(bob);
	});

	it("is found though its taker went on in a fresh context", async () => {
		const lead = await leads("Lead", [task("Bob", "First")]);
		const bob = await w.add("Bob", [call("handoff", { text: "Go on with it." })]);
		await lead.go();
		await w.heard(bob, /Go on with it/u);
		// A script starts over in a fresh context: from here on it is another.
		await w.scripted(bob, ["Done after all."]);
		assert.equal((await over("First")).found.result, "Done after all.");
	});

	it("goes back though its agent was removed, or its sector closed, before anyone looked", async () => {
		const freeze = (frozen: boolean) => w.as(({ edit }, ctx) => edit.setSettings({ frozen }, ctx));
		const side = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
		const lead = await leads("Lead", [task("Bob", "First"), task("Cy", "Second")]);
		const bob = await w.add("Bob", [sleeps(3), "First done."]);
		const cy = await w.add("Cy", [sleeps(3), "Second done."], { sector: side.id });
		await lead.go();
		await w.heard(lead.id, /Asked\./u);
		// Nothing is brought back while the grid is frozen: so both have answered, and are open still.
		await freeze(true);
		await w.heard(bob, /First done/u);
		await w.heard(cy, /Second done/u);
		await nap(1000);
		await w.as(({ edit }, ctx) => edit.remove({ ids: [bob], archive: true }, ctx));
		await w.as(({ edit }, ctx) => edit.closeSector({ id: side.id, discard: true }, ctx));
		assert.equal((await over("First")).found.result, "First done.");
		assert.equal((await over("Second")).found.result, "Second done.");
		await freeze(false);
		await w.heard(lead.id, /First\]\n\nFirst done\./u);
		await w.heard(lead.id, /Second\]\n\nSecond done\./u);
	});

	it("says so where its agent ended without a word", async () => {
		const lead = await leads("Lead", [task("Bob", "First")]);
		await w.add("Bob", [" "]);
		await lead.go();
		assert.equal((await over("First")).found.result, "It ended without a word.");
	});
});

describe("no answer", () => {
	it("is what a stop leaves of what its agent is on and what waits for it, not of what waits for a helper", async () => {
		const lead = await leads("Lead", [task("Bob", "First")]);
		const [ann, dee] = [await leads("Ann", [task("Bob", "Second")]), await leads("Dee", [task("Bob", "Third")])];
		const bob = await w.add("Bob", [assign([task("Cy", "Part")]), "Waiting for Cy.", sleeps(60), "First done."], {
			operator: true,
		});
		const cy = await w.add("Cy", [sleeps(15), "My part."]);
		const ends = async (...ids: SessionId[]) => {
			const said = await w.as(({ edit }, ctx) => edit.endedByStop({ ids }, ctx));
			const all = await w.settled("tasks");
			return all.filter(({ id }) => said.includes(id)).map(({ title }) => title);
		};
		await lead.go();
		await w.heard(bob, /Waiting for Cy/u);
		await ann.go();
		await w.heard(bob, /\] Second/u);
		await dee.go();
		await w.heard(dee.id, /Asked\./u);
		assert.deepEqual(sorted(await ends(bob)), ["Second", "Third"]);
		assert.deepEqual(await ends(cy), ["Part"]);
		await stop(bob);
		assert.equal((await over("Third")).found.state, "cancelled");
		const { found, stateOf: state } = await over("Second");
		assert.deepEqual([found.state, state("First")], ["cancelled", "open"]);
		assert.equal((await over("First")).found.result, "First done.");
	});

	it("is told once to who gave it when its agent is taken off or removed, whatever that says later", async () => {
		for (const archive of [false, true]) {
			const name = archive ? "Cy" : "Bob";
			const lead = await leads(`Lead of ${name}`, [task(name, "Build")]);
			const id = await w.add(name, [sleeps(6), "Built."]);
			await lead.go();
			await w.heard(id, /Build/u);
			await w.as(({ edit }, ctx) => edit.remove({ ids: [id], archive }, ctx));
			await w.heard(lead.id, /No answer to task \w+: Build\]\n\nThe agent is no longer on the grid\./u);
			if (!archive) {
				await w.heard(id, /Built\./u);
			}
			// Everything open is looked at again meanwhile.
			await nap(6000);
			const said = await w.spoken(lead.id);
			assert.deepEqual([said.match(/task \w+: Build/gu)?.length, said.includes("Built.")], [1, false]);
		}
	});

	it("is waited for once its grid is deleted, though a task was just being given there", async () => {
		const lead = await leads("Lead", [task("Bob", "First")]);
		const bob = await w.add("Bob", [sleeps(5), "First done."]);
		await lead.go();
		await w.heard(bob, /First/u);
		const open = await w.settled("tasks");
		await w.asServer(async (ctx) => {
			const store = await ctx.get(KurowireStore, {});
			await store.drop({ grid: w.grid }, ctx);
			// One that was being given at that moment.
			await store.putTasks({ grid: w.grid, tasks: open, delivered: false }, ctx);
			assert.deepEqual((await store.tasks.live.page({}, 100, ctx)).items, []);
		});
	});

	it("is told at once to whom an agent worked for when it was stopped, and what it says later isn't one", async () => {
		const boss = await leads("Boss", [task("Bob", "Build")]);
		const lead = await leads("Lead", [task("Bob", "Look")]);
		const next = await leads("Next", [task("Bob", "Wait")]);
		const bob = await w.add("Bob", [assign([task("Cy", "Part")]), "Waiting for Cy.", sleeps(60), "Woken by Cy."], {
			operator: true,
		});
		await w.add("Cy", [sleeps(12), "My part."]);
		await boss.go();
		await w.heard(bob, /Waiting for Cy/u);
		await lead.go();
		await w.heard(bob, /\] Look/u);
		await next.go();
		await w.heard(next.id, /Asked\./u);
		await stop(bob);
		const looked = await over("Look");
		assert.deepEqual(
			[looked.found.state, looked.found.result],
			["cancelled", "The agent was stopped while it worked on it."],
		);
		assert.equal((await over("Wait")).found.result, "The agent was stopped before it started on it.");
		// What it waits for goes on: the stop ended nothing of it.
		assert.equal(looked.stateOf("Build"), "open");
		assert.equal((await over("Build")).found.result, "Woken by Cy.");
		assert.doesNotMatch((await w.spoken(lead.id)) + (await w.spoken(next.id)), /Woken by Cy/u);
	});

	it("is told of the task whose run failed, and the one behind it is given all the same", async () => {
		const lead = await leads("Lead", [task("Bob", "First")]);
		const ann = await leads("Ann", [task("Bob", "Second")]);
		const bob = await w.add("Bob", [sleeps(3), call("bash", {}).slice(0, -1)]);
		await lead.go();
		await w.heard(bob, /First/u);
		await ann.go();
		// Its model fails each time: at Second in a run of its own, not along with First.
		const why = /^The agent's run failed \(.+\) while it worked on it\.$/u;
		assert.match((await over("First")).found.result, why);
		assert.match((await over("Second")).found.result, why);
	});

	it("is what half a sentence comes to when its agent is stopped in it", async () => {
		const provider = await modelsNamed({}, { pace: 5 });
		const slow = await kurowireServer({ provider });
		w = await world(slow.t);
		try {
			const lead = await w.add("Lead", [assign([task("Bob", "First")]), "Asked."], { operator: true });
			const bob = await w.add("Bob", [Array.from({ length: 200 }, (_, n) => `word ${n}`).join(" ")]);
			await w.tell(lead, "Go");
			await w.heard(bob, /First/u);
			await nap(4000);
			await stop(bob);
			assert.equal((await over("First")).found.state, "cancelled");
			assert.match(await w.spoken(bob), /word 0/u);
		} finally {
			await w.close();
			await slow.close();
			await rm(provider, { recursive: true, force: true });
			w = await world(server.t);
		}
	});
});
