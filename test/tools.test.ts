// Every tool agents have on a grid, used by an agent as its model would, and what came of each looked at where it counts:
// the grid, git, the other agent's conversation. No page.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, type SessionId, until, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { within } from "@earendil-works/pi-roam/v1/testing";
import { noteSize } from "../board/note-size.ts";
import { NOTE } from "../board/spots.ts";
import { briefing } from "../briefing.ts";
import { GridKind } from "../contract.ts";
import { changedBy } from "../lock.ts";
import { sure } from "../sure.ts";
import { assign, call, type GridRef, kurowireServer, run, script, type World, world } from "./kit.ts";
import { named } from "./lists.ts";
import { STEPS, stepsIn } from "./steps.ts";
import "./proof.ts";
import type { GitState, Link } from "../shapes.ts";
import { edit as editBoard } from "../store.ts";
import { rolesIn } from "./role-kit.ts";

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

const { runs, refusal, asAgent } = stepsIn(() => w);
const boss = (words: readonly string[] = STEPS) => w.add("Boss", words, { role: "Operator", operator: true });
/** Whether an uplink joins `a` and `b`, whichever way round it was drawn. */
const joins = (link: Link, a: string, b: string) => [link.a, link.b].includes(a) && [link.a, link.b].includes(b);

describe("an operator's tools", () => {
	it("are told again only of what changed: nothing for a report, the agents for one more, the roles for one saved", async () => {
		const id = await w.add("Boss", ["One.", "Two.", "Three.", "Four."], { operator: true });
		const ann = await w.add("Ann", ["ok"]);
		/** The pieces Pi has sent it so far, in turn, once it said `last`. */
		const sent = async (last: RegExp) => {
			await w.heard(id, last);
			const entries = JSON.parse(await w.entriesIn(id)) as {
				model?: { role: string; sections?: Record<string, string | null> }[];
			}[];
			return entries
				.flatMap(({ model = [] }) => model.filter(({ role }) => role === "system"))
				.flatMap(({ sections = {} }) => Object.keys(sections).filter((key) => key.startsWith("kurowire")));
		};
		const first = [
			"kurowire",
			"kurowire_operator",
			"kurowire_agents",
			"kurowire_elsewhere",
			"kurowire_sectors",
			"kurowire_roles",
		];
		await w.tell(id, "Go");
		assert.deepEqual(await sent(/One\./u), first);
		await asAgent(ann, (use, ctx) => use.report({ text: "Half of it", state: "working" }, ctx));
		await w.tell(id, "Go on");
		assert.deepEqual(await sent(/Two\./u), first);
		await w.add("Bob", ["ok"]);
		await w.tell(id, "Go on");
		assert.deepEqual(await sent(/Three\./u), [...first, "kurowire_agents"]);
		await rolesIn(() => w).save({ name: "Poet", brief: "Rhyme." });
		await w.tell(id, "Go on");
		assert.deepEqual(await sent(/Four\./u), [...first, "kurowire_agents", "kurowire_roles"]);
	});

	it("read what a person says to all of them after Kurowire's own text, and none of them can change it", async () => {
		const id = await w.add("Ann", ["One."], { operator: true, brief: "Be brief." });
		const told = () => asAgent(id, async (use, ctx) => briefing(sure(await until(use.desk, Boolean, ctx)), "grid"));
		assert.doesNotMatch(await told(), /The person says/u);
		await w.as(({ edit }, ctx) => edit.setOwnWords({ text: "  Answer in German.\n" }, ctx));
		assert.match(
			await told(),
			/You are an operator.*Your role:\n\nBe brief\.\n\nThe person says to every agent on this grid:\n\nAnswer in German\.$/su,
		);
		await w.tell(id, "Go");
		await w.heard(id, /One\./u);
		assert.match(await w.entriesIn(id), /"kurowire_person":"[^"]*Answer in German/u);

		// By no call: neither the grid's own nor a tool.
		await assert.rejects(
			asAgent(id, async (use, ctx) => (use as unknown as GridRef["edit"]).setOwnWords({ text: "Mine" }, ctx)),
		);
		assert.deepEqual(await runs(await boss(), "return Object.keys(grid).filter((name) => /word/iu.test(name));"), []);
		assert.equal(await w.settled("ownWords"), "Answer in German.");
		await assert.rejects(w.as(({ edit }, ctx) => edit.setOwnWords({ text: "x".repeat(4001) }, ctx)));

		await w.as(({ edit }, ctx) => edit.setOwnWords({ text: " " }, ctx));
		assert.doesNotMatch(await told(), /The person says/u);
	});

	it("say who is there: roster, check", async () => {
		const id = await boss();
		await w.add("Ann", ["ok"], { role: "Builder" });
		const roster = await runs<{ agents: { name: string; role: string; linked: boolean }[]; sectors: object[] }>(
			id,
			"return grid.roster();",
		);
		assert.deepEqual(
			roster.agents.map(({ name, role, linked }) => [name, role, linked]),
			[["Ann", "Builder", false]],
		);
		assert.equal(roster.sectors.length, 1);
		assert.equal((await runs<{ state: string }>(id, `return grid.check({ agent: "ann" });`)).state, "new");
		assert.match(
			await refusal(id, `return grid.check({ agent: "Nobody" });`),
			/Nobody.*Ann/su,
			"it isn't told who there is",
		);
	});

	it("join and part agents and notes: add_uplink, cut_uplink, add_note; what a person cut stays cut", async () => {
		const id = await boss();
		const [ann, bob] = [await w.add("Ann", ["ok"]), await w.add("Bob", ["ok"])];
		await runs(
			id,
			`await grid.add_note({ name: "Spec", text: "# Spec" }); await grid.add_uplink({ a: "Ann", b: "Bob" }); await grid.add_uplink({ a: "Spec", b: "Bob" });`,
		);
		const links = await w.settled("links");
		const joined = (a: string, b: string) => links.some((link) => joins(link, a, b));
		const [pin] = await w.settled("pins");
		assert.equal(sure(pin).name, "Spec");
		assert.ok(joined(ann, bob) && joined(sure(pin).id, bob) && !joined(sure(pin).id, ann));
		await runs(id, `await grid.cut_uplink({ a: "Ann", b: "Bob" });`);
		await w.settled("links", (all) => all.length === links.length - 1);
		// An operator may put back what it cut itself, not what a person did.
		await runs(id, `await grid.add_uplink({ a: "Ann", b: "Bob" });`);
		await w.as(({ edit }, ctx) => edit.unlink({ a: ann, b: bob }, ctx));
		assert.match(await refusal(id, `return grid.add_uplink({ a: "Ann", b: "Bob" });`), /only a person/u);
	});

	it("say who sees a note: add_note, change_note; what is global is the person's", async () => {
		const id = await boss();
		await w.add("Ann", ["ok"]);
		await runs(
			id,
			`await grid.add_note({ name: "Plan" }); await grid.add_note({ name: "Aside", scope: "linked" }); await grid.add_uplink({ a: "Aside", b: "Ann" });`,
		);
		const scopes = async () => (await w.settled("pins")).map(({ name, scope }) => [name, scope]);
		assert.deepEqual(await scopes(), [
			["Plan", "grid"],
			["Aside", "linked"],
		]);
		await runs(id, `await grid.change_note({ note: "plan", scope: "linked" });`);
		assert.deepEqual((await scopes())[0], ["Plan", "linked"]);
		assert.match(await refusal(id, `return grid.change_note({ note: "Roadmap", scope: "grid" });`), /Plan, Aside/u);
		assert.match(await refusal(id, `return grid.change_note({ note: "Plan", scope: "global" });`), /scope/u);
		const [plan] = await w.settled("pins");
		await w.as(({ edit }, ctx) => edit.setScope({ id: sure(plan).id, scope: "global" }, ctx));
		assert.match(
			await refusal(id, `return grid.change_note({ note: "Plan", scope: "grid" });`),
			/the person's to say/u,
		);
		// Taken off this grid it is seen all the same, and can't be uplinked here.
		await w.as(({ edit }, ctx) => edit.remove({ ids: [sure(plan).id], archive: false }, ctx));
		assert.match(await refusal(id, `return grid.add_uplink({ a: "Plan", b: "Ann" });`), /isn't shown on this grid/u);
	});

	it("add a note as large as its text, which grows as agents write more, until somebody sizes it", async () => {
		const id = await boss();
		const text = Array.from({ length: 12 }, (_, n) => `- Point ${n + 1}`).join("\n");
		const { document } = await runs<{ document: string }>(
			id,
			`const made = await grid.add_note({ name: "Plan", text: ${JSON.stringify(text)} }); return made;`,
		);
		const size = async (name: string) => {
			const { w: wide, h, grows } = named(await w.settled("pins"), name);
			return [wide, h, grows];
		};
		const { w: wide, h } = noteSize(text);
		assert.deepEqual(await size("Plan"), [wide, h, true]);
		assert.ok(h > NOTE.h);
		const write = (words: string) =>
			runs(
				id,
				`await tools.pi__markdown_documents__document__write({ document: "${document}", markdown: ${JSON.stringify(words)} });`,
			);
		const longer = `${text}\n${text}`;
		await write(longer);
		const grown = noteSize(longer);
		assert.deepEqual(await size("Plan"), [grown.w, grown.h, true]);
		await write("Done.");
		assert.deepEqual(await size("Plan"), [grown.w, grown.h, true], "it got smaller by itself");
		const { id: pin } = named(await w.settled("pins"), "Plan");
		await w.as(({ edit }, ctx) => edit.place({ boxes: [{ id: pin, x: 40, y: 40 }] }, ctx));
		assert.equal((await size("Plan"))[2], true, "a move is no size");
		await w.as(({ edit }, ctx) => edit.place({ boxes: [{ id: pin, x: 40, y: 40, w: 360, h: 280 }] }, ctx));
		await write(`${longer}\n${longer}`);
		assert.deepEqual(await size("Plan"), [360, 280, false]);
		await runs(
			id,
			`await grid.add_note({ name: "Wide", width: 700 }); await grid.add_note({ name: "Own", text: "Short.", width: 500, height: 260 });`,
		);
		assert.deepEqual(
			[await size("Wide"), await size("Own")],
			[
				[700, 300, false],
				[500, 260, false],
			],
		);
	});

	it("read where all stands and put it elsewhere: layout, place, line_up, tidy; and add what goes beside something", async () => {
		const id = await boss();
		await w.add("Ann", ["ok"], { x: 2000, y: 40 });
		const bob = await w.add("Bob", ["ok"], { x: 2100, y: 40 });
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Web", members: [bob], x: 5000, y: 0 }, ctx));
		interface Item {
			readonly name: string;
			readonly kind: string;
			readonly x: number;
			readonly y: number;
			readonly width: number;
			readonly height: number;
			readonly agents: readonly string[];
		}
		type Layout = Readonly<Record<"items", readonly Item[]> & Record<"overlaps", readonly string[][]>>;
		const layout = await runs<Layout & { sector: string; bounds: { width: number } }>(id, "return grid.layout();");
		assert.deepEqual(
			layout.items.map(({ name, kind, x, agents }) => [name, kind, x, agents]),
			[
				["Boss", "agent", 0, []],
				["Ann", "agent", 2000, []],
				["Web", "cell", 5000, ["Bob"]],
			],
		);
		assert.deepEqual([layout.sector, layout.overlaps, layout.bounds.width], ["Core", [], 5340]);
		const put = await runs<Layout>(
			id,
			`return grid.place({ items: [{ name: "ann", at: { beside: "Boss", side: "right" }, width: 500 }, { name: "Web", at: { x: 40, y: 60 } }] });`,
		);
		assert.deepEqual(
			put.items.map(({ name, x, width }) => [name, x, width]),
			[
				["Ann", 520, 500],
				["Web", 40, 340],
			],
		);
		assert.deepEqual(put.overlaps, [["Boss", "Web"]], "it isn't told what it laid over what");
		// What is added goes where it is said, too.
		await runs(
			id,
			`await grid.add_note({ name: "Plan", at: { beside: "Ann", side: "below" }, width: 400 }); await grid.make_cell({ name: "Later", at: { x: 0, y: 3000 } }); await tools.spawn_agent({ name: "Cy", role: "Tester", at: { beside: "Plan", side: "right", gap: 40 }, height: 600 });`,
		);
		const ann = await w.agent("Ann");
		const plan = named(await w.settled("pins"), "Plan");
		assert.deepEqual([plan.x, plan.y, plan.w], [ann.x, ann.y + ann.h + 60, 400]);
		const cy = await w.agent("Cy");
		assert.deepEqual([cy.x, cy.y, cy.h], [plan.x + 440, plan.y, 600]);
		assert.equal(named(await w.settled("cells"), "Later").y, 3000);
		const line = await runs<Layout>(
			id,
			`return grid.line_up({ names: ["Ann", "Plan", "Cy"], as: "row", x: 0, y: 5000 });`,
		);
		assert.deepEqual(
			line.items.map((each) => each.y),
			[5000, 5000, 5000],
		);
		assert.deepEqual((await runs<Layout>(id, "return grid.tidy();")).overlaps, []);
		assert.match(
			await refusal(id, `return grid.place({ items: [{ name: "Bob", at: { x: 1, y: 1 } }] });`),
			/row of/u,
		);
		assert.match(
			await refusal(id, `return grid.place({ items: [{ name: "Ann", at: { x: 1 } }] });`),
			/both x and y/u,
		);
		assert.match(await refusal(id, `return grid.place({ items: [{ name: "Zed" }] });`), /no agent named Zed/u);
		assert.match(await refusal(id, `return grid.place({ items: [{ name: "Ann", width: 40 }] });`), /width/u);
		assert.match(
			await refusal(id, `return grid.place({ items: [{ name: "Ann", at: { x: 2000000, y: 0 } }] });`),
			/over the edge of the grid/u,
		);
		// All of it is one step for a person to take back, back to where it stood at first.
		const [step, ...more] = await w.settled("arranged");
		assert.deepEqual([step?.by, more.length], ["Boss", 0]);
		assert.deepEqual(
			step?.from.filter((each) => each.id === ann.id).map((each) => [each.x, each.y, each.w]),
			[[2000, 40, 420]],
		);
	});

	it("arrange what comes back as it was: taken off and put back, moved to a sector and back again", async () => {
		const id = await boss();
		const ann = await w.add("Ann", ["ok"], { x: 520, y: 0 });
		const { document } = await runs<{ document: string }>(
			id,
			`const made = await grid.add_note({ name: "Plan", text: "Short." }); await grid.place({ items: [{ name: "Ann", at: { x: 3000, y: 200 }, width: 500 }, { name: "Plan", at: { beside: "Ann" } }] }); return made;`,
		);
		const { arranged, pins, agents } = {
			arranged: await w.settled("arranged"),
			pins: await w.settled("pins"),
			agents: (await w.agents()).filter((each) => each.id === ann),
		};
		const links = (await w.settled("links")).filter(({ a, b }) => [a, b].includes(sure(pins[0]).id));
		assert.equal(sure(pins[0]).grows, true);
		const box = ({ x, y, w: wide, h }: { x: number; y: number; w: number; h: number }) => [x, y, wide, h];
		const isAsItWas = async () => {
			assert.deepEqual(box(await w.agent("Ann")), [3000, 200, 500, 520]);
			assert.deepEqual(await w.settled("pins"), pins);
			assert.deepEqual(await w.settled("arranged"), arranged, "it can't be taken back any more");
		};
		await w.as(async ({ edit }, ctx) => {
			await edit.remove({ ids: [ann, sure(pins[0]).id], archive: true }, ctx);
			await edit.putBack({ agents, pins, links }, ctx);
		});
		await isAsItWas();
		// It grows on as an agent writes in it, though it was off for a while.
		const long = "- a point\n".repeat(16);
		await runs(
			id,
			`await tools.pi__markdown_documents__document__write({ document: "${document}", markdown: ${JSON.stringify(long)} });`,
		);
		assert.equal(sure((await w.settled("pins"))[0]).h, noteSize(long).h);
		// As a move and its undo do it.
		await w.as(async ({ edit }, ctx) => {
			const { id: side } = await edit.openSector({ name: "Side", kind: "shared" }, ctx);
			await edit.moveAgents({ ids: [ann], sector: side }, ctx);
			await edit.moveAgents({ ids: [ann], sector: "core" }, ctx);
			await edit.place({ boxes: [{ id: ann, x: 3000, y: 200 }] }, ctx);
		});
		assert.deepEqual(box(await w.agent("Ann")), [3000, 200, 500, 520]);
		assert.deepEqual(await w.settled("arranged"), arranged);
	});

	it("see what people look at, and are told when nobody does: views, show", async () => {
		const id = await boss();
		await w.add("Ann", ["ok"]);
		assert.deepEqual(await runs(id, "return grid.views();"), []);
		assert.deepEqual(await runs(id, `return grid.show({ names: ["Ann"], zoom: 1 });`), []);
		assert.match(await refusal(id, `return grid.show({ sector: "Nowhere" });`), /no sector named Nowhere/u);
		// Looking is allowed while the grid is frozen, moving somebody's view isn't.
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: true }, ctx));
		await asAgent(id, async (use, ctx) => {
			assert.deepEqual(await use.look({}, ctx), []);
			await assert.rejects(use.look({ show: { ids: [] } }, ctx), /froze/u);
		});
	});

	it("change, move and dismiss agents: change_agent, move_agent, dismiss", async () => {
		const id = await boss();
		const ann = await w.add("Ann", ["ok"]);
		await w.as(({ edit }, ctx) => edit.openSector({ name: "Side", kind: "shared" }, ctx));
		await runs(
			id,
			`await grid.change_agent({ agent: "Ann", name: "Anna", role: "Critic", brief: "Find faults." }); await grid.move_agent({ agent: "Anna", sector: "Side" });`,
		);
		const anna = await w.agent("Anna");
		assert.deepEqual(
			[anna.id, anna.role, anna.brief, anna.sector === "core"],
			[ann, "Critic", "Find faults.", false],
		);
		assert.match(await refusal(id, `return grid.move_agent({ agent: "Anna", sector: "Nowhere" });`), /Side/u);
		await runs(id, `await grid.dismiss({ agents: ["Anna"] });`);
		assert.deepEqual(
			(await w.agents()).map(({ name }) => name),
			["Boss"],
		);
		// Put away, not deleted: gone from where sessions are read.
		await assert.rejects(w.link.root((ctx) => ctx.get(Workspace, { workspace: ann }), context));
	});

	it("group agents: make_cell of those there are, change_cell, and out again", async () => {
		const id = await boss();
		await w.add("Ann", ["ok"]);
		await w.add("Bob", ["ok"]);
		await runs(
			id,
			`await grid.make_cell({ name: "Pair", members: ["Ann", "Bob"], goal: "One thing" }); await grid.change_cell({ cell: "Pair", name: "Duo", goal: "Another" });`,
		);
		const [cell] = await w.settled("cells");
		assert.deepEqual([sure(cell).name, sure(cell).goal, sure(cell).spawner], ["Duo", "Another", id]);
		assert.equal((await w.agents()).filter((agent) => agent.cell === sure(cell).id).length, 2);
		await runs(id, `await grid.change_agent({ agent: "Ann", cell: "" });`);
		assert.equal((await w.agent("Ann")).cell, null);
		assert.match(
			await refusal(id, `return grid.change_cell({ cell: "Trio", goal: "x" });`),
			/no cell named Trio.*Duo/u,
		);
	});

	it("tell others: message_agent to one, and to all of a cell", async () => {
		const id = await boss([
			call("message_agent", { to: "Ann", message: "Only you." }),
			call("message_agent", { to: "Pair", message: "Both of you." }),
			"Told.",
		]);
		const [ann, bob] = [await w.add("Ann", ["ok"]), await w.add("Bob", ["ok"])];
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Pair", members: [ann, bob], spawner: id }, ctx));
		await w.tell(id, "Tell them");
		await w.heard(id, /Told\./u);
		await w.heard(ann, /Both of you\./u);
		await w.heard(bob, /Both of you\./u);
		assert.match(await w.spoken(ann), /Only you\./u);
		assert.doesNotMatch(await w.spoken(bob), /Only you\./u);
		assert.match(await w.spoken(bob), /\[To all of Pair\]/u);
		const traffic = await w.settled("traffic");
		assert.ok(traffic.length >= 2 && traffic.every(({ kind }) => kind === "message"));
	});

	it("run and list protocols: protocols, run_protocol, all uplinked to it", async () => {
		const id = await boss();
		const said = await runs<{ all: { id: string }[]; run: { agents: string[] } }>(
			id,
			`const all = await grid.protocols(); return { all, run: await grid.run_protocol({ protocol: "kurowire:bug" }) };`,
		);
		assert.equal(said.all.length, 8);
		assert.equal(said.run.agents.length, 2);
		const links = await w.settled("links");
		for (const agent of (await w.agents()).filter((each) => each.id !== id)) {
			assert.ok(links.some((link) => joins(link, id, agent.id)));
		}
		assert.match(await refusal(id, `return grid.run_protocol({ protocol: "nope" });`), /that protocol is gone/u);
	});

	it("keep the clock: start_daemon for itself and another, end_daemon", async () => {
		const id = await boss();
		await w.add("Ann", ["ok"]);
		const { mine } = await runs<{ mine: { id: string } }>(
			id,
			`const mine = await grid.start_daemon({ name: "Look", prompt: "Look.", agent: "Boss", rule: { kind: "weekly", days: [1, 3], at: "09:00" } });
			await grid.start_daemon({ name: "Watch", prompt: "Watch.", agent: "Ann", rule: { kind: "every", minutes: 5 } });
			return { mine };`,
		);
		const daemons = await w.settled("daemons");
		assert.deepEqual(
			daemons.map(({ name, to }) => [name, to === id]),
			[
				["Look", true],
				["Watch", false],
			],
		);
		assert.ok(daemons.every(({ next }) => sure(next) > Date.now()));
		await runs(id, `await grid.end_daemon({ id: "${mine.id}" });`);
		await w.settled("daemons", (all) => all.length === 1);
		// A daemon to an agent that leaves goes with it.
		const ann = await w.agent("Ann");
		await w.as(({ edit }, ctx) => edit.remove({ ids: [ann.id], archive: true }, ctx));
		await w.settled("daemons", (all) => all.length === 0);
	});

	it("give no two cells one name, nor a cell an agent's, and are told a name that is free", async () => {
		const id = await boss();
		await w.add("Ann", ["ok"]);
		const said = await runs<Record<string, { refused: string }>>(
			id,
			`await grid.make_cell({ name: "Crew" });
			await grid.make_cell({ name: "Other" });
			return {
				again: await grid.make_cell({ name: "crew" }).catch(why),
				agents: await grid.make_cell({ name: "Ann" }).catch(why),
				renamed: await grid.change_cell({ cell: "Other", name: "Crew" }).catch(why),
				spawned: await tools.spawn_agent({ name: "Crew", role: "Tester" }).catch(why),
				same: await grid.change_cell({ cell: "Crew", name: "Crew", goal: "Ship it" }),
			};`,
		);
		assert.match(
			sure(said.again).refused,
			/there is a cell named crew on this grid already; pick another name, such as crew 2/u,
		);
		assert.match(sure(said.agents).refused, /there is an agent named Ann .* such as Ann 2/u);
		assert.match(sure(said.renamed).refused, /there is a cell named Crew .* such as Crew 2/u);
		assert.match(sure(said.spawned).refused, /there is a cell named Crew/u);
		const cells = await w.settled("cells", (all) => all.some(({ goal }) => goal === "Ship it"));
		assert.deepEqual(
			cells.map(({ name }) => name),
			["Crew", "Other"],
		);
	});

	it("say which two there are where a grid of before has two cells of one name, and take neither", async () => {
		const id = await boss([assign([{ to: "Crew", title: "Build", details: "x" }]), "Refused.", ...STEPS]);
		const [ann, bob] = [await w.add("Ann", ["ok"]), await w.add("Bob", ["ok"])];
		await w.as(async ({ edit }, ctx) => {
			await edit.makeCell({ name: "Crew", members: [ann, bob], spawner: id }, ctx);
			await edit.makeCell({ name: "Crew two", members: [], spawner: id }, ctx);
		});
		await w.asServer((root) =>
			editBoard(w.grid, (now) => ({ ...now, cells: now.cells.map((cell) => ({ ...cell, name: "Crew" })) }), root),
		);
		await w.tell(id, "Give it to Crew");
		await w.heard(id, /Refused\./u);
		const two = /2 are named Crew: a cell of Ann and Bob, led by Boss and a cell with nobody in it, led by Boss/u;
		assert.match(await w.entriesIn(id), two);
		assert.deepEqual(await w.settled("tasks"), []);
		const said = await runs<Record<string, { refused: string }>>(
			id,
			`return {
				change: await grid.change_cell({ cell: "Crew", goal: "x" }).catch(why),
				link: await grid.add_uplink({ a: "Crew", b: "Boss" }).catch(why),
			};`,
		);
		for (const { refused } of Object.values(said)) {
			assert.match(refused, two);
		}
		// A person names one anew, and the name is one cell's again.
		const [first] = await w.settled("cells");
		await w.as(({ edit }, ctx) => edit.updateCell({ id: sure(first).id, name: "Builders" }, ctx));
		await runs(id, `await grid.change_cell({ cell: "Crew", goal: "Later" });`);
		await w.settled("cells", ([, other]) => other?.goal === "Later");
	});

	it("take a task back before its answer: take_back", async () => {
		const id = await boss([assign([{ to: "Ann", title: "Slow", details: "x" }]), "Given.", ...STEPS]);
		await w.add("Ann", [call("bash", { command: "sleep 30" }), "Late."]);
		await w.tell(id, "Give it");
		await w.heard(id, /Given\./u);
		const [task] = await w.tasks((all) => all.length === 1 && all);
		const ann = await w.agent("Ann");
		await runs(id, `await grid.take_back({ task: "${sure(task).id}" });`);
		await w.tasks((all) => sure(all[0]).state === "cancelled");
		await w.as(({ edit }, ctx) => edit.stop({ ids: [ann.id] }, ctx));
	});

	it("work on sectors: inspect, commit, close_sector with its recovery, merge_sector where allowed", async () => {
		const id = await boss();
		await w.as(({ edit }, ctx) => edit.setSettings({ operatorsMerge: true }, ctx));
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Fix" }, ctx));
		await w.add("Hand", ["ok"], { sector: sector.id });
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", sector: sector.id }, ctx));
		await writeFile(join(sector.workdir, "new.txt"), "new\n");
		const refusals = await runs<Record<string, { refused: string }>>(
			id,
			`return { early: await grid.merge_sector({ sector: "Fix" }).catch(why), lost: await grid.close_sector({ sector: "Fix" }).catch(why) };`,
		);
		assert.match(sure(refusals.early).refused, /uncommitted changes \(new\.txt\)/u);
		assert.match(sure(refusals.lost).refused, /isn't merged/u);
		assert.ok(existsSync(join(sector.workdir, "new.txt")), "a refused close touched the work");
		const states = await runs<GitState[]>(
			id,
			`await grid.commit({ sector: "Fix", message: "Add it" }); return grid.inspect({ sector: "Fix" });`,
		);
		assert.deepEqual([sure(states[0]).ahead, sure(states[0]).dirty, sure(states[0]).conflicts], [1, 0, []]);
		const merged = await runs<{ into: string; closed: boolean; again: { refused: string } }>(
			id,
			`const done = await grid.merge_sector({ sector: "Fix", message: "Bring it in" }); return { ...done, again: await grid.merge_sector({ sector: "Fix" }).catch(why) };`,
		);
		assert.deepEqual([merged.into, merged.closed], ["main", false]);
		assert.match(merged.again.refused, /nothing to merge/u);
		assert.equal(await run(w.folder, "git", "log", "-1", "--format=%s"), "Bring it in");
		await writeFile(join(sector.workdir, "lost.txt"), "kept\n");
		const { recovery } = await runs<{ recovery: string }>(
			id,
			`return grid.close_sector({ sector: "Fix", discard: true });`,
		);
		assert.equal(await run(w.folder, "git", "show", `${recovery}:lost.txt`), "kept");
		assert.ok(!existsSync(sector.folder));
		assert.deepEqual(
			(await w.agents()).map(({ name }) => name),
			["Boss"],
		);
		assert.deepEqual(await w.settled("pins"), [], "its note stayed on the grid");
	});

	it("give a sector another name: change_sector, its branch and folder as they were, who works there told", async () => {
		const id = await boss();
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Login" }, ctx));
		const hand = await w.add("Hand", ["ok"], { sector: sector.id });
		const toldHand = () =>
			asAgent(hand, async (use, ctx) => briefing(sure(await until(use.desk, Boolean, ctx)), "grid"));
		assert.match(await toldHand(), /You work in the sector "Login"/u);
		assert.deepEqual(
			await runs(id, `return grid.change_sector({ sector: "Login", name: "Accounts", hue: "red" });`),
			{},
		);
		const renamed = named(await w.settled("sectors"), "Accounts");
		assert.deepEqual(renamed, { ...sector, name: "Accounts", hue: "red" });
		assert.match(await run(w.folder, "git", "worktree", "list"), new RegExp(`${sector.folder}.*\\[login\\]`, "u"));
		const told = await toldHand();
		assert.match(told, /You work in the sector "Accounts", a git worktree: the branch login,/u);
		assert.ok(told.includes(sector.folder));
		// Only the colour: the name stays.
		await runs(id, `return grid.change_sector({ sector: "Accounts", hue: "teal" });`);
		assert.equal(named(await w.settled("sectors"), "Accounts").hue, "teal");

		// One named while its folder is still being made, which this hook of git's draws out, keeps that name.
		await writeFile(join(w.folder, ".git/hooks/post-checkout"), "#!/bin/sh\nsleep 3\n", { mode: 0o755 });
		const opening = w.as(({ edit }, ctx) => edit.openSector({ name: "Slow" }, ctx));
		await w.settled("sectors", (all) => all.length === 3);
		await runs(id, `return grid.change_sector({ sector: "Slow", name: "Quick" });`);
		assert.equal(named(await w.settled("sectors"), "Quick").state, "preparing");
		await opening;
		const quick = named(await w.settled("sectors"), "Quick");
		assert.deepEqual([quick.state, quick.branch], ["ready", "slow"]);
	});

	it("refuse a sector's new name: taken, Core's, or from an agent that is no operator", async () => {
		const id = await boss();
		const ann = await w.add("Ann", ["ok"]);
		const { id: side } = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side", kind: "shared" }, ctx));
		await w.as(({ edit }, ctx) => edit.openSector({ name: "Other", kind: "shared" }, ctx));
		const why = await runs<Record<string, { refused: string }>>(
			id,
			`const change = (sector, name) => grid.change_sector({ sector, name }).catch(why);
			return { taken: await change("Side", " other "), core: await change("Core", "Main"), none: await change("Nowhere", "Here") };`,
		);
		assert.match(sure(why.taken).refused, /there is a sector named {2}other {2}on this grid already/u);
		assert.match(sure(why.core).refused, /Core is the project itself/u);
		assert.match(sure(why.none).refused, /no sector named Nowhere.*Core, Side, Other/u);
		await assert.rejects(
			asAgent(ann, (use, ctx) => use.updateSector({ id: side, name: "Mine" }, ctx)),
			/only an operator does this/u,
		);
		assert.deepEqual(
			(await w.settled("sectors")).map(({ name }) => name),
			["Core", "Side", "Other"],
		);
	});

	it("refuse a merge that would conflict, both sides as they were", async () => {
		const id = await boss();
		await w.as(({ edit }, ctx) => edit.setSettings({ operatorsMerge: true }, ctx));
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Clash" }, ctx));
		for (const [folder, words] of [
			[sector.workdir, "theirs\n"],
			[w.folder, "ours\n"],
		] as const) {
			await writeFile(join(folder, "a.txt"), words);
			await run(folder, "git", "commit", "-qam", words.trim());
		}
		const head = await run(w.folder, "git", "rev-parse", "HEAD");
		assert.match(
			await refusal(id, `return grid.merge_sector({ sector: "Clash" });`),
			/would conflict with main in a\.txt/u,
		);
		assert.equal(await run(w.folder, "git", "rev-parse", "HEAD"), head);
		assert.equal(await readFile(join(w.folder, "a.txt"), "utf8"), "ours\n");
		assert.equal(await run(w.folder, "git", "status", "--porcelain", "--untracked-files=no"), "");
	});

	it("open a sector as asked, and leave nothing where one can't be", async () => {
		const id = await boss([
			call("open_sector", { name: "Named", branch: "feature/named", from: "main" }),
			call("open_sector", { name: "Broken", from: "no-such-branch" }),
			call("open_sector", { name: "Same", sharesFolder: true }),
			"Opened.",
		]);
		await w.tell(id, "Open them");
		await w.heard(id, /Opened\./u);
		const sectors = await w.settled("sectors");
		assert.deepEqual(
			sectors.map(({ name, branch, kind, state }) => [name, branch, kind, state]),
			[
				["Core", "", "core", "ready"],
				["Named", "feature/named", "worktree", "ready"],
				["Same", "", "shared", "ready"],
			],
		);
	});
});

describe("the guardrails hold", () => {
	it("a merge is refused to an operator that isn't allowed, and there is no such tool", async () => {
		const id = await boss();
		const names = await runs<string[]>(id, `return Object.keys(tools).filter((name) => name.includes("merge"));`);
		assert.deepEqual(names, []);
	});

	it("no more messages than were set go out in an hour", async () => {
		const id = await boss([
			call("message_agent", { to: "Ann", message: "First." }),
			call("message_agent", { to: "Ann", message: "Second." }),
			"Stopped there.",
		]);
		await w.add("Ann", ["ok", "ok"]);
		await w.as(({ edit }, ctx) => edit.setSettings({ hourly: 1 }, ctx));
		await w.tell(id, "Tell her");
		await w.heard(id, /Stopped there/u);
		const ann = await w.agent("Ann");
		await w.heard(ann.id, /First\./u);
		assert.doesNotMatch(await w.spoken(ann.id), /Second\./u);
	});

	it("nothing goes out while it is frozen, not a daemon either", async () => {
		const id = await boss();
		const ann = await w.add("Ann", ["ok"]);
		await w.as(async ({ edit }, ctx) => {
			await edit.setSettings({ frozen: true }, ctx);
			await edit.putDaemon(
				{ name: "Soon", prompt: "Now.", to: ann, rule: { kind: "once", at: (Date.now() + 1000) as never } },
				ctx,
			);
		});
		assert.match(await refusal(id, `return grid.add_uplink({ a: "Boss", b: "Ann" });`), /froze this grid/u);
		await nap(3500);
		assert.equal(await w.spoken(ann), "");
	});

	it("an agent that is no operator has none of its tools, and one taken off the grid none at all", async () => {
		const tell = call("message_agent", { to: "Other", message: "Still here?" });
		const plain = await w.add("Plain", [sure(STEPS[0]), sure(STEPS[1]), tell, "No way."]);
		const has = `return Object.keys(tools).filter((name) => name.startsWith("pasevin__kurowire__grid__")).sort();`;
		assert.deepEqual(
			(await runs<string[]>(plain, has)).map((name) => name.split("__").at(-1)),
			["background", "begin", "make", "rename", "withdraw_question"],
		);
		// Nor past its tools.
		await asAgent(plain, async (use, ctx) => {
			const only = /only an operator does this/u;
			await assert.rejects(use.standing({ sector: "core" }, ctx), only);
			await assert.rejects(use.arrange({ kind: "tidy", sector: "core" }, ctx), only);
			await assert.rejects(use.look({}, ctx), only);
		});
		await w.as(({ edit }, ctx) => edit.addAgent({ name: "Other" }, ctx));
		await w.as(({ edit }, ctx) => edit.remove({ ids: [plain], archive: false }, ctx));
		await w.tell(plain, "Try");
		await w.heard(plain, /No way/u);
		assert.deepEqual(await w.settled("traffic"), []);
	});

	it("see what another said last and whom it waits on, keep a few as a protocol, and spawn with a task nobody titled", async () => {
		const id = await boss();
		const ann = await w.add("Ann", [assign([{ to: "Bob", title: "Half", details: "x" }]), "Asked Bob.", "All done."]);
		const bob = await w.add("Bob", [call("bash", { command: "sleep 30" }), "Late."]);
		await w.as(({ edit }, ctx) => edit.link({ a: ann, b: bob }, ctx));
		await w.tell(ann, "Go");
		await w.heard(ann, /Asked Bob/u);
		const seen = await runs<{ last: string; waitingOn: string[] }>(id, `return grid.check({ agent: "Ann" });`);
		assert.match(JSON.stringify(seen), /Asked Bob\./u);
		assert.match(JSON.stringify(seen), /"Bob"/u);
		await w.as(({ edit }, ctx) => edit.stop({ ids: [bob] }, ctx));
		await runs(
			id,
			`return grid.save_protocol({ name: "Pair", description: "Two of them", agents: ["Ann", "Bob"] });`,
		);
		const { agents } = await runs<{ agents: string[] }>(
			id,
			`const pair = (await grid.protocols()).find(({ name }) => name === "Pair"); return grid.run_protocol({ protocol: pair.id });`,
		);
		assert.equal(agents.length, 2, "it kept others than the two named");
		// Last: what becomes of that task wakes the operator, and would take the step after it.
		const long = "Look at every file of the project and say which ones nobody needs any more, one by one. Then stop.";
		const spawned = await runs<{ name?: string }>(
			id,
			`return tools.spawn_agent({ name: "Zed", role: "Reviewer", task: ${JSON.stringify(long)} });`,
		);
		assert.equal(spawned.name, "Zed", JSON.stringify(spawned));
		const mine = sure(await w.tasks((all) => all.find(({ from }) => from === id)));
		assert.match(mine.title, /^Look at every file.*…$/u);
		assert.ok(mine.title.length <= 60);
	});

	it("put a crew on whose model is gone since: on the project's own", async () => {
		// The only one that offers any model: with it gone there is none by that name.
		const ann = (await w.as(({ edit }, ctx) => edit.addAgent({ name: "Ann", role: "Builder" }, ctx))).id;
		const provider = await w.scripted(ann, ["ok"]);
		const { id } = await w.as(({ edit }, ctx) =>
			edit.saveProtocol({ name: "Solo", description: "One", ids: [ann] }, ctx),
		);
		await w.asServer(async (root) => (await root.get(Things, {})).remove({ thing: provider as never }, root));
		await w.as(({ edit }, ctx) => edit.applyProtocol({ protocol: id }, ctx));
		const [, fresh] = await w.settled("agents", (all) => all.length === 2);
		assert.equal(sure(fresh).role, "Builder");
	});

	it("are told so when a person takes them off the grid while they work", async () => {
		const id = await boss();
		const going = refusal(id, `await tools.bash({ command: "sleep 3" }); return grid.inspect();`);
		await nap(1500);
		await w.as(({ edit }, ctx) => edit.remove({ ids: [id], archive: false }, ctx));
		assert.match(await going, /not on this grid any more|is not available/u);
	});

	it("rename: nobody by that name, and who there is", async () => {
		const id = await boss();
		await w.add("Ann", ["ok"]);
		await w.share({ kind: "agent", session: id }, "editor");
		assert.match(
			await refusal(id, `return grid.rename({ grid: "${w.grid}", agents: [{ agent: "Nobody", name: "Sol" }] });`),
			/nobody is named Nobody.*Boss, Ann/su,
		);
	});
});

describe("a global note", () => {
	const DOCUMENT = "pi__markdown_documents__document";
	/** One every project's agents read, by its document. */
	const style = async () => {
		const { thing } = await w.as(({ edit }, ctx) =>
			edit.addNote({ name: "Style", text: "Say it short.\n", scope: "global" }, ctx),
		);
		return thing as string;
	};
	const textOf = (thing: string) =>
		w.link.root(async (ctx) => {
			const document = await ctx.get(DocumentKind.contract, { workspace: w.home, thing: thing as never });
			return (await sure(withTicks(document, "read")).readText({}, ctx)).markdown;
		}, context);
	const edits = (thing: string, old: string, words: string) =>
		`tools.${DOCUMENT}__edit(${JSON.stringify({ document: thing, edits: [{ old, new: words }] })})`;
	/** What each of `calls` came to: `null`, or why it was refused. */
	const tries = (id: SessionId, ...calls: string[]) =>
		runs<(string | null)[]>(
			id,
			`const out = []; for (const go of [${calls.map((each) => `() => ${each}`).join(", ")}]) out.push(await go().then(() => null, (error) => why(error).refused)); return out;`,
		);

	it("is read by an agent, which changes it only once a person lets those of its grid do that", async () => {
		const ann = await w.add("Ann", STEPS);
		const thing = await style();
		assert.equal(
			await runs(ann, `return (await tools.${DOCUMENT}__read({ document: "${thing}" })).markdown;`),
			"Say it short.\n",
		);
		const write = `tools.${DOCUMENT}__write({ document: "${thing}", markdown: "Mine now." })`;
		const refused = await tries(ann, edits(thing, "short", "at length"), write);
		for (const why of refused) {
			assert.match(why ?? "", /a global note.*the person's.*under Guardrails/u);
		}
		assert.equal(await textOf(thing), "Say it short.\n");
		// One for its grid alone is anybody's there, as before.
		const { thing: plan } = await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", text: "One\n" }, ctx));
		assert.deepEqual(await tries(ann, edits(plan, "One", "Two")), [null]);
		assert.equal(await textOf(plan), "Two\n");

		await w.as(({ edit }, ctx) => edit.setSettings({ agentsEditGlobals: true }, ctx));
		assert.deepEqual(await tries(ann, edits(thing, "short", "in few words")), [null]);
		assert.equal(await textOf(thing), "Say it in few words.\n");
		await w.as(({ edit }, ctx) => edit.setSettings({ agentsEditGlobals: false }, ctx));
		assert.match((await tries(ann, write))[0] ?? "", /a global note/u);
	});

	it("is as closed to a subagent, and to a session on no grid whatever a grid allows", async () => {
		const thing = await style();
		const tried = script(
			`const why = await ${edits(thing, "short", "at length")}.then(() => "changed", (error) => String(error.message)); await tools.bash({ command: "cat >> tries.txt <<'END'\\n" + why + "\\nEND" });`,
		);
		/** What came of each try to change it, in the order they were made. */
		const answers = async () => (await readFile(join(w.folder, "tries.txt"), "utf8")).trim().split("\n");
		// Its helper goes on where it is in the script, and so does Ann after it: both try.
		const ann = await w.add("Ann", [
			script(`await tools.pi__subagents__tools__spawn({ name: "Helper", task: "Change it", once: true });`),
			tried,
			"Tried it.",
		]);
		await w.tell(ann, "Have it changed");
		await w.heard(ann, /Tried it/u);
		assert.equal((await answers()).length, 2);
		for (const why of await answers()) {
			assert.match(why, /a global note/u);
		}

		await w.as(({ edit }, ctx) => edit.setSettings({ agentsEditGlobals: true }, ctx));
		const alone = await w.makeSession("Alone");
		await w.scripted(alone, [tried, "Tried it, too."]);
		await w.tell(alone, "Change it");
		await w.heard(alone, /Tried it, too/u);
		const why = (await answers())[2] ?? "";
		assert.match(why, /a global note/u);
		// There is no grid whose settings could let it.
		assert.doesNotMatch(why, /Guardrails/u);
		assert.equal(await textOf(thing), "Say it short.\n");
	});

	it("is looked at and not touched where it is a board or a widget", async () => {
		const ann = await w.add("Ann", STEPS);
		const [board, widget] = [
			{ kind: "pi.canvas.board", tools: "tools.pi__canvas__board__" },
			{ kind: "pi.html-widgets.widget", tools: "tools.pi__html_widgets__widget__" },
		] as const;
		const made = await runs<{ board: string; widget: string }>(
			ann,
			`const { board } = await ${board.tools}make({ name: "Map" }); const { widget } = await ${widget.tools}make({ name: "Dice", html: "<p>6</p>" }); return { board, widget };`,
		);
		const ids: string[] = [];
		for (const [thing, kind] of [
			[made.board, board.kind],
			[made.widget, widget.kind],
		] as const) {
			const SPOT = { sector: "core", x: 0, y: 900 + ids.length * 400, w: 340, h: 300 };
			await w.as(({ edit }, ctx) =>
				edit.pin({ thing: thing as never, kind: kind as never, name: kind, ...SPOT }, ctx),
			);
			ids.push(sure((await w.settled("pins")).find((pin) => pin.thing === thing)).id);
		}
		const draw = `${board.tools}draw({ board: "${made.board}", items: [{ kind: "rect", x: 0, y: 0, w: 9, h: 9 }] })`;
		const looks = [
			`${board.tools}read({ board: "${made.board}" })`,
			`${widget.tools}read({ widget: "${made.widget}" })`,
			`${widget.tools}state({ widget: "${made.widget}" })`,
		];
		const changes = [
			draw,
			`${widget.tools}write({ widget: "${made.widget}", html: "<p>1</p>" })`,
			`${widget.tools}change_state({ widget: "${made.widget}", ops: [["s", ["a"], 1]] })`,
		];
		assert.deepEqual(await tries(ann, draw), [null]);
		for (const id of ids) {
			await w.as(({ edit }, ctx) => edit.setScope({ id, scope: "global" }, ctx));
		}
		assert.deepEqual(await tries(ann, ...looks), [null, null, null]);
		for (const why of await tries(ann, ...changes)) {
			assert.match(why ?? "", /a global note/u);
		}
		await w.as(({ edit }, ctx) => edit.setSettings({ agentsEditGlobals: true }, ctx));
		assert.deepEqual(await tries(ann, ...changes), [null, null, null]);
	});

	it("is asked about by its id whatever an agent does to it, and nothing else is", () => {
		const thing = "01a2a8db-44e2-71e9-8ac6-64d6eb815ebb";
		assert.equal(changedBy(`${DOCUMENT}__edit`, { document: thing, edits: [] }), thing);
		assert.equal(changedBy(`${DOCUMENT}__append`, { document: thing }), thing, "a tool Pi adds one day");
		for (const verb of ["rename", "move", "remove"]) {
			assert.equal(changedBy(`pi__things__workspace__${verb}`, { thing }), thing);
		}
		for (const [tool, args] of [
			[`${DOCUMENT}__read`, { document: thing }],
			[`${DOCUMENT}__make`, { name: "New" }],
			["pi__things__workspace__open", { thing }],
			["pi__things__workspace__remove", { workspace: thing }],
			["pasevin__kurowire__grid__change_note", { note: "Style" }],
			["bash", { command: "ls" }],
		] as const) {
			assert.equal(changedBy(tool, args as never), undefined, tool);
		}
	});
});

describe("what goes wrong", () => {
	it("a sector git won't let go of stays, says why, and closes once it can", async () => {
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Stuck" }, ctx));
		await run(w.folder, "git", "worktree", "lock", sector.workdir);
		await assert.rejects(w.as(({ edit }, ctx) => edit.closeSector({ id: sector.id, discard: true }, ctx)));
		const stuck = named(await w.settled("sectors"), "Stuck");
		assert.equal(stuck.state, "ready");
		assert.match(stuck.problem, /couldn't be closed.*lock/su);
		await run(w.folder, "git", "worktree", "unlock", sector.workdir);
		await w.as(({ edit }, ctx) => edit.closeSector({ id: sector.id, discard: true }, ctx));
		await w.settled("sectors", (all) => all.length === 1);
		assert.ok(!existsSync(sector.workdir));
	});

	it("a project that is under git no more says so for each sector", async () => {
		await rm(join(w.folder, ".git"), { recursive: true });
		const states = await w.as(({ read }, ctx) => read.inspect({}, ctx));
		assert.deepEqual(
			states.map(({ repo, problem }) => [repo, problem]),
			[[false, ""]],
		);
	});

	it("a thing put on the grid twice is there once", async () => {
		await w.as(({ edit }, ctx) => edit.addNote({ name: "Plan", text: "x" }, ctx));
		const [pin] = await w.settled("pins", (all) => all.length === 1);
		const { thing, kind, name, sector } = sure(pin);
		await w.as(({ edit }, ctx) => edit.pin({ thing, kind, name, sector, x: 0, y: 0, w: 300, h: 300 }, ctx));
		assert.equal((await w.settled("pins")).length, 1);
	});

	it("a task given long ago in a long conversation still finds its answer", async () => {
		// Its conversation is longer before the task than what is read at once, and after it too.
		const id = await boss([assign([{ to: "Bob", title: "Long", details: "x" }]), "Asked.", "Good.", ...STEPS]);
		const work = Array.from({ length: 55 }, () => call("bash", { command: "true" }));
		const bob = await w.add("Bob", [...work, "Not this: 41.", ...work, "After all that: 42."]);
		await w.tell(bob, "Warm up");
		await w.heard(bob, /41/u);
		await w.tell(id, "Go");
		await w.heard(id, /Good\./u);
		const told = await w.spoken(id);
		assert.match(told, /After all that: 42/u);
		assert.doesNotMatch(told, /Not this/u);
		const seen = await runs<{ answer: string }>(id, `return grid.check({ agent: "Bob" });`);
		assert.match(seen.answer, /42/u);
	});
});

it("makes a grid of its own and starts a crew it describes: make, begin", async () => {
	const asker = await w.add("Asker", STEPS);
	await w.share({ kind: "agent", session: asker }, "editor");
	const said = await runs<{
		made: { grid: string };
		begun: { agents: { name: string }[]; told: string };
		twice: { refused: string };
		stray: { refused: string };
		again: { refused: string };
	}>(
		asker,
		`const made = await grid.make({ workspace: "${w.home}", name: "Second" });
		const crew = {
			agents: [
				{ name: "Lead", role: "", operator: true },
				{ name: "Ada", role: "Builder", cell: "Team" }, { name: "Bea", role: "Tester", cell: "Team" },
				{ name: "Cid", role: "Writer", model: "faux thinking", effort: "low" }, { name: "Dov", role: "Reviewer" }, { name: "Eve", role: "Poet", brief: "Rhyme." },
			],
			cells: [{ name: "Team", goal: "Build it" }],
			notes: [{ name: "Brief", text: "# Brief" }],
		};
		const twice = await grid.begin({ grid: made.grid, crew: { ...crew, agents: [...crew.agents, { name: "ada", role: "Builder" }] } }).catch(why);
		const stray = await grid.begin({ grid: made.grid, crew: { ...crew, uplinks: [["Lead", "Zoe"]] } }).catch(why);
		const begun = await grid.begin({ grid: made.grid, crew });
		const again = await grid.begin({ grid: made.grid, protocol: "kurowire:bug" }).catch(why);
		return { made, twice, stray, begun, again };`,
	);
	assert.match(said.twice.refused, /two of the crew are named/iu);
	assert.match(said.stray.refused, /nobody and nothing named Zoe/u);
	assert.match(said.again.refused, /has agents already/u);
	assert.equal(said.begun.agents.length, 6);
	await w.link.root(async (ctx) => {
		const grid = await ctx.get(GridKind.contract, { workspace: w.home, thing: said.made.grid as never });
		const agents = await until(sure(grid.agents), (all) => all.length === 6, within("the crew", ctx));
		const [cell] = await until(sure(grid.cells), (all) => all.length === 1, within("the cell", ctx));
		const links = await until(sure(grid.links), (all) => all.length > 0, within("the uplinks", ctx));
		assert.equal(agents.filter((agent) => agent.cell === sure(cell).id).length, 2);
		assert.equal(sure(agents.find(({ name }) => name === "Eve")).brief, "Rhyme.");
		// Left out, the uplinks go from the operator to everyone, the cell as one.
		const lead = sure(agents.find(({ operator }) => operator)).id as string;
		assert.equal(links.filter(({ a, b }) => a === lead || b === lead).length, 4);
	}, context);
});
