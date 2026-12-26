// An agent that an operator dismissed, and brings back. No page.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { rename } from "node:fs/promises";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import {
	ChordError,
	BACKGROUND_CONTEXT as context,
	type SessionId,
	type Static,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { kurowireAuthor, say } from "../deliver.ts";
import { dismissedBy } from "../dismissed.ts";
import type { Overview } from "../seen.ts";
import type { Agent, Link } from "../shapes.ts";
import { edit as editBoard } from "../store.ts";
import { sure } from "../sure.ts";
import { call, kurowireServer, type World, world } from "./kit.ts";
import { sorted } from "./lists.ts";
import "./proof.ts";
import { BUSY, STEPS, stepsIn, worksFor } from "./steps.ts";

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

const { runs, asAgent, boss, isAtWork, atWork } = stepsIn(() => w);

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
		assert.match(none.refused, /you dismissed nobody named Zoe who can come back.*Ann/u);
		assert.ok(await isAway(ann));

		assert.deepEqual(await runs(id, `return grid.bring_back({ agents: ["ann", "Lead"] });`), {
			agents: [
				{ name: "Ann", sector: "Core" },
				{ name: "Lead", sector: "Core" },
			],
		});
		// All of it, whom Lead works for too, but for what closes its messaging: that is made anew.
		const cards = (all: readonly Agent[]) =>
			sorted(all, ({ id: one }) => one).map((agent) => ({ ...agent, fence: agent.fence !== null }));
		assert.deepEqual(cards(await w.agents()), cards(agents));
		const pairs = (all: readonly Link[]) => sorted(all.map(({ a, b }) => sorted([a, b]).join(" ")));
		assert.deepEqual(pairs(await w.settled("links")), pairs(links));
		const cut = await runs<{ refused: string }>(id, `return grid.add_uplink({ a: "Ann", b: "Cy" });`);
		assert.match(cut.refused, /only a person/u);
		await w.tell(ann, "Still there?");
		assert.match(await w.heard(ann, /Here again/u), /Hi.*Hello\..*Still there/su);
		const twice = await runs<{ refused: string }>(id, `return grid.bring_back({ agents: ["Ann"] });`);
		assert.match(twice.refused, /nobody named Ann who can come back. There are: nobody/u);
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

	it("stays away where operators add nobody, for a person who may not change it, or deleted", async () => {
		const id = await boss();
		const ann = await w.add("Ann", ["ok"]);
		await asAgent(id, (use, ctx) => use.remove({ ids: [ann], archive: true }, ctx));
		const back = () => asAgent(id, (use, ctx) => use.bringBack({ names: ["Ann"] }, ctx));
		await w.as(({ edit }, ctx) => edit.setSettings({ operatorsSpawn: false }, ctx));
		await assert.rejects(back(), /adding agents is the person's here/u);
		await w.as(({ edit }, ctx) => edit.setSettings({ operatorsSpawn: true, maxAgents: 1 }, ctx));
		await assert.rejects(back(), /may have 1 agents and has 1/u);
		await w.as(({ edit }, ctx) => edit.setSettings({ maxAgents: 0 }, ctx));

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
		await assert.rejects(back(), /dismissed nobody named Ann/u);
	});

	/** Has operator `by` put `ids` away, and bring back whom it names. */
	const dismisses = (by: SessionId, ...ids: SessionId[]) =>
		asAgent(by, (use, ctx) => use.remove({ ids, archive: true }, ctx));
	const bringsBack = (by: SessionId, ...names: string[]) => asAgent(by, (use, ctx) => use.bringBack({ names }, ctx));
	const listed = async (by: SessionId) =>
		(await asAgent(by, (use, ctx) => use.overview({}, ctx))).dismissed.map(({ name }) => name);
	const dismissedOf = (by: SessionId) => w.asServer((root) => dismissedBy(by, w.grid, root));
	/** As a person does in Pi's archive, past Kurowire. */
	const archives = (id: SessionId, archived: boolean) =>
		w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
			await place.archiveWorkspace({ workspace: id, archived }, ctx);
		}, context);

	it("is the person's once they had it back, on the grid or from Pi's archive, whatever they did with it since", async () => {
		const id = await boss();
		const [ann, bob] = [await w.add("Ann", ["ok"]), await w.add("Bob", ["ok"])];
		const [was] = await w.agents();
		assert.equal(sure(was).id, id);
		const card = await w.agent("Ann");
		await dismisses(id, ann, bob);
		assert.deepEqual((await listed(id)).toSorted(), ["Ann", "Bob"]);
		// Undone on the grid, then taken off it and kept; and put away again by the person.
		await w.as(({ edit }, ctx) => edit.putBack({ agents: [card], pins: [], links: [] }, ctx));
		await w.as(({ edit }, ctx) => edit.remove({ ids: [ann], archive: false }, ctx));
		await assert.rejects(bringsBack(id, "Ann"), /dismissed nobody named Ann/u);
		assert.equal(await isAway(ann), false);
		await archives(ann, true);
		assert.deepEqual(await listed(id), ["Bob"]);
		// Undone, and put away in Pi at once, before anybody looked.
		const cy = await w.add("Cy", ["ok"]);
		const cys = await w.agent("Cy");
		await dismisses(id, cy);
		await w.as(({ edit }, ctx) => edit.putBack({ agents: [cys], pins: [], links: [] }, ctx));
		await archives(cy, true);
		assert.deepEqual(await listed(id), ["Bob"]);
		await w.as(({ edit }, ctx) => edit.remove({ ids: [cy], archive: false }, ctx));
		// Restored in Pi, and put away there again.
		await archives(bob, false);
		assert.deepEqual(await listed(id), []);
		await nap(6000);
		await archives(bob, true);
		await assert.rejects(bringsBack(id, "Bob"), /dismissed nobody named Bob/u);
		assert.equal((await w.agents()).length, 1);
	});

	it("comes with all that were named, or none does, and who is the person's meanwhile stays at work", async () => {
		const id = await boss();
		const ann = await w.add("Ann", BUSY);
		const [bob, cy] = [await w.add("Bob", ["ok"]), await w.add("Cy", ["ok"])];
		await dismisses(id, ann, bob, cy);
		await archives(ann, false);
		await w.tell(ann, "Go on with it");
		await atWork(ann);
		await assert.rejects(bringsBack(id, "Bob", "Ann"), /dismissed nobody named Ann/u);
		assert.ok((await isAtWork(ann)) && !(await isAway(ann)) && (await isAway(bob)));
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
			await place.removeWorkspace({ workspace: cy }, ctx);
		}, context);
		await assert.rejects(bringsBack(id, "Bob", "Cy"), /Cy/u);
		assert.ok(await isAway(bob));
		assert.equal((await w.agents()).length, 1);
		// It is there to be brought back still.
		assert.deepEqual((await bringsBack(id, "Bob")).agents, [{ name: "Bob", sector: "Core" }]);
	});

	it("is put away again, to be brought back still, where another that was named may not come", async () => {
		const id = await boss();
		const [ann, bob] = [await w.add("Ann", ["ok"]), await w.add("Bob", ["ok"])];
		// Its operator works for Mo, who may change what is in the project, but for Bob.
		const mo = await person(w.t, { name: "Mo" }, context);
		const party = { kind: "person", person: mo.person } as const;
		await w.share(party, "editor");
		await w.link.root(async (ctx) => {
			const session = sure(withTicks(await ctx.get(Workspace, { workspace: bob }), "share"));
			await session.setRole({ party, role: "none" }, ctx);
		}, context);
		await w.asServer((root) => editBoard(w.grid, worksFor(mo.person), root));
		await dismisses(id, ann, bob);
		await assert.rejects(bringsBack(id, "Ann", "Bob"), /isn't yours to change/u);
		assert.ok((await isAway(ann)) && (await isAway(bob)));
		assert.equal((await w.agents()).length, 1);
		assert.deepEqual((await bringsBack(id, "Ann")).agents, [{ name: "Ann", sector: "Core" }]);
	});

	it("stays away, and off the grid, where it can't be given a folder to work in", async () => {
		const id = await boss();
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Fix" }, ctx));
		const [ann, bob] = [await w.add("Ann", ["ok"], { sector: sector.id }), await w.add("Bob", ["ok"])];
		await dismisses(id, ann, bob);
		await rename(sector.folder, `${sector.folder}-gone`);
		await assert.rejects(bringsBack(id, "Bob", "Ann"));
		assert.ok((await isAway(ann)) && (await isAway(bob)));
		assert.equal((await w.agents()).length, 1);
		await rename(`${sector.folder}-gone`, sector.folder);
		assert.equal((await bringsBack(id, "Ann", "Bob")).agents.length, 2);
		assert.equal((await w.worksIn(ann))?.folder, sector.workdir);
	});

	it("is brought back by the operator that dismissed it, and no other, and acts for that one's person", async () => {
		const [id, other] = [await boss(), await boss(["ok"], "Other")];
		const lead = await boss(["ok"], "Lead");
		const [theirs, persons] = [await w.add("Theirs", ["ok"]), await w.add("Persons", ["ok"])];
		await dismisses(other, theirs);
		await w.as(({ edit }, ctx) => edit.remove({ ids: [persons], archive: true }, ctx));
		assert.deepEqual([await listed(id), await listed(other)], [[], ["Theirs"]]);
		await assert.rejects(bringsBack(id, "Theirs"), /dismissed nobody named Theirs/u);
		await assert.rejects(bringsBack(id, "Persons"), /dismissed nobody named Persons/u);
		// Lead was made an operator by somebody else.
		const mo = await person(w.t, { name: "Mo" }, context);
		const mos = { kind: "person", person: mo.person } as const;
		await w.asServer((root) =>
			editBoard(
				w.grid,
				(board) => ({
					...board,
					agents: board.agents.map((agent) => (agent.id === lead ? { ...agent, sponsor: mos } : agent)),
				}),
				root,
			),
		);
		await dismisses(id, lead);
		await bringsBack(id, "Lead");
		assert.deepEqual((await w.agent("Lead")).sponsor, { kind: "person", person: w.owner.person });
	});

	it("leaves its cell where that is in another sector by now, and stands clear of all else", async () => {
		const id = await boss();
		const [ann, bob] = [await w.add("Ann", ["ok"]), await w.add("Bob", ["ok"])];
		await w.as(({ edit }, ctx) => edit.makeCell({ name: "Pair", members: [ann, bob] }, ctx));
		const side = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side", kind: "shared" }, ctx));
		await dismisses(id, ann);
		await w.as(({ edit }, ctx) => edit.moveAgents({ ids: [bob], sector: side.id }, ctx));
		// Where its cell stood, somebody else does.
		const { x: left, y: top } = sure((await dismissedOf(id))[0]).card.agent;
		await w.as(({ edit }, ctx) => edit.place({ boxes: [{ id, x: left, y: top }] }, ctx));
		await bringsBack(id, "Ann");
		const back = await w.agent("Ann");
		assert.deepEqual([back.sector, back.cell], ["core", null]);
		const { x, y, w: width, h: height } = await w.agent("Boss");
		assert.ok(back.x >= x + width || back.x + back.w <= x || back.y >= y + height || back.y + back.h <= y);
	});

	it("is forgotten with its grid", async () => {
		const id = await boss();
		await dismisses(id, await w.add("Ann", ["ok"]));
		const kept = () => dismissedOf(id);
		assert.equal((await kept()).length, 1);
		await w.asServer(async (root) => (await root.get(Things, {})).remove({ thing: w.grid }, root));
		for (let tries = 0; tries < 50 && (await kept()).length > 0; tries++) {
			await nap(100);
		}
		assert.deepEqual(await kept(), []);
	});

	it("is given what comes for it though its former worker is still closing", async () => {
		const sent: string[] = [];
		const closing = (times: number) => ({
			...context,
			get: async () => ({
				send: async ({ requestId }: { requestId: string }) => {
					sent.push(requestId);
					if (sent.length <= times) {
						throw new ChordError({ code: "unavailable", message: "the link closed" });
					}
				},
			}),
		});
		const words = { to: "x", text: "Go", author: kurowireAuthor(), requestId: "once", whenBusy: "steer" } as const;
		await say(words as never, closing(2) as never);
		// Under one id: were one of them there after all, it is placed once.
		assert.deepEqual(sent, ["once", "once", "once"]);
		// What is refused for another reason isn't tried again.
		const refuses = { ...context, get: () => Promise.reject(new Error("no such session")) };
		await assert.rejects(say(words as never, refuses as never), /no such session/u);
	});
});
