// Where a grid can be, and a session that is there already put on one: who it is there, the folder it works in, and who
// may do it. No page: `put-on.e2e.test.ts` has that.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import {
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	mayMake,
	type SessionId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { person, within } from "@earendil-works/pi-roam/v1/testing";
import { GridKind, Whereabouts } from "../contract.ts";
import { expect, settleAll, stateOf } from "../ops/settling.ts";
import type { Root } from "../root.ts";
import { KurowireStore } from "../store.ts";
import { sure } from "../sure.ts";
import { call, type GridRef, gridAs, kurowireServer, machineCopy, script, type World, world } from "./kit.ts";
import { sorted } from "./lists.ts";
import "./proof.ts";
import type { Board } from "../board.ts";
import { CORE } from "../shapes.ts";
import { OtherMachine } from "./machine/contract.ts";

let machine: string;
let server: Awaited<ReturnType<typeof kurowireServer>>;
let w: World;
before(async () => {
	machine = await machineCopy();
	server = await kurowireServer({ more: [machine] });
});
beforeEach(async () => {
	w = await world(server.t);
});
afterEach(() => w?.close());
after(async () => {
	await server?.close();
	await rm(machine, { recursive: true, force: true });
});

/** A session goes by the id of its workspace. */
const placeOf = (session: SessionId) => session as string as WorkspaceId;
const by = () => ({ kind: "person", person: w.owner.person }) as const;
const titleOf = (session: SessionId) =>
	w.asServer(async (ctx) => (await ctx.get(Workspace, { workspace: placeOf(session) })).info.value.name);
type Adopt = Parameters<Awaited<ReturnType<typeof gridAs>>["edit"]["adopt"]>[0];
const putOn = (args: Adopt) => w.as(({ edit }, ctx) => edit.adopt(args, ctx));
/** A folder of a session's own, beside the project. */
async function elsewhere(): Promise<string> {
	const folder = join(w.base, "elsewhere");
	await mkdir(folder);
	return folder;
}

describe("a grid", () => {
	const makesIn = (workspace: WorkspaceId) =>
		w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace }), "present"));
			return mayMake(await until(place.makes, () => true, ctx), GridKind);
		}, context);
	const makeAt = (workspace: WorkspaceId) =>
		w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace }), "make"));
			return place.makeThing({ kind: GridKind.name, name: "Mine", input: {} }, ctx);
		}, context);

	it("is offered to a person, made and moved where sessions are, never in a session", async () => {
		const session = placeOf(await w.makeSession("Solo"));
		assert.deepEqual([await makesIn(w.home), await makesIn(session)], [true, false]);
		const { thing } = await makeAt(w.home);
		await assert.rejects(makeAt(session), /appliesOnlyBelow/u);
		const moved = w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: session }), "move"));
			await place.moveThing({ thing, from: w.home }, ctx);
		}, context);
		await assert.rejects(moved, /holds none/u);
	});

	it("is refused to an agent that makes it in its session, which is told where to make it", async () => {
		const solo = await w.makeSession("Solo");
		await w.scripted(solo, [
			script(`return await tools.pasevin__kurowire__grid__make({ workspace: "${solo}", name: "Mine" });`),
			"Refused.",
		]);
		await w.tell(solo, "Make a grid here");
		await w.heard(solo, /Refused\./u);
		const said = await w.entriesIn(solo);
		assert.match(said, /can't be in a session/u);
		assert.ok(said.includes(`Make it in Shop (workspace ${w.home})`), said);
	});

	it("opens, and can be deleted, where an earlier version made it in a session", async () => {
		const session = placeOf(await w.makeSession("Solo"));
		const contract = join(server.plugin, "contract.ts");
		const now = await readFile(contract, "utf8");
		const before15 = now.replace("\tappliesOnlyBelow: true,\n", "");
		assert.notEqual(before15, now);
		await writeFile(contract, before15);
		await server.t.apply(context);
		const { thing } = await w.asServer(async (ctx) =>
			makeThing(await ctx.get(Things, {}), GridKind, { workspace: session, name: "Old", input: {}, by: by() }, ctx),
		);
		await writeFile(contract, now);
		await server.t.apply(context);
		await w.link.root(async (ctx) => {
			const { read, edit } = await gridAs(ctx, session, thing);
			assert.deepEqual(await until(read.agents, () => true, ctx), []);
			await edit.addNote({ name: "Kept", text: "Read me." }, ctx);
			await assert.rejects(edit.addAgent({ name: "Ann" }, ctx), /in a session/u);
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: session }), "move"));
			await place.removeThing({ thing }, ctx);
			const { list } = await ctx.get(ThingsList, { workspace: session, kind: GridKind.name, from: "here" });
			await until(list, ({ rows }) => rows.length === 0, ctx);
		}, context);
	});
});

describe("a session put on a grid", () => {
	it("has the name, the role and the brief it is given, and is an operator where that is said", async () => {
		const [solo, plain] = [await w.makeSession("Solo"), await w.makeSession("Plain")];
		await putOn({ session: solo, name: "Lead", rename: true, role: "Lead", brief: "Hand it out.", operator: true });
		await putOn({ session: plain, name: "Plain" });
		const { role, brief, operator, sponsor } = await w.agent("Lead");
		assert.deepEqual([role, brief, operator, sponsor], ["Lead", "Hand it out.", true, by()]);
		const other = await w.agent("Plain");
		assert.deepEqual([other.role, other.brief, other.operator, other.sponsor], ["", "", false, null]);
		// It can what an operator can.
		await w.scripted(solo, [call("spawn_agent", { name: "Ada", role: "Builder" }), "Spawned."]);
		await w.tell(solo, "Spawn one");
		await w.heard(solo, /Spawned\./u);
		await w.agent("Ada");
		// Asked to, its session is called as its card is.
		assert.equal(await titleOf(solo), "Lead");
	});

	it("keeps its session's title, however its card is called, until a person gives it another name", async () => {
		const title = "Investigate why the nightly export of the orders of the northern warehouses stops half way";
		const long = await w.makeSession(title);
		await w.add("Ann", ["ok"]);
		const other = await w.makeSession("Ann");
		await putOn({ session: long, name: title.slice(0, 50) });
		await putOn({ session: other, name: "Ann" });
		assert.deepEqual([(await w.agent("Ann 2")).id, await titleOf(other)], [other, "Ann"]);
		// Its role alone changed, in its dialog, which sends its name along.
		const { name } = sure((await w.agents()).find(({ id }) => id === long));
		await w.as(({ edit }, ctx) => edit.updateAgent({ id: long, name, role: "Builder" }, ctx));
		assert.equal(await titleOf(long), title);
		await w.as(({ edit }, ctx) => edit.updateAgent({ id: long, name: "Nightly" }, ctx));
		assert.equal(await titleOf(long), "Nightly");
	});

	it("works in its sector's folder from then on, not in the one it was in", async () => {
		const folder = await elsewhere();
		const at = { machine: await w.machine(), folder };
		const [ann, bob] = [await w.makeSession("Ann", w.home, at), await w.makeSession("Bob", w.home, at)];
		const sector = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
		await putOn({ session: ann, name: "Ann" });
		await putOn({ session: bob, name: "Bob", sector: sector.id });
		assert.deepEqual(
			[await w.worksIn(ann), await w.worksIn(bob)],
			[
				{ ...at, folder: w.folder },
				{ ...at, folder: sector.workdir },
			],
		);
		await w.scripted(bob, [call("bash", { command: "echo here > where.txt" }), "Done."]);
		await w.tell(bob, "Go");
		await w.heard(bob, /Done\./u);
		assert.ok(existsSync(join(sector.workdir, "where.txt")) && !existsSync(join(folder, "where.txt")));
	});

	it("goes on in the new folder with its next step when it is at work", async () => {
		const folder = await elsewhere();
		const ann = await w.makeSession("Ann", w.home, { machine: await w.machine(), folder });
		await w.scripted(ann, [
			call("bash", {
				command: "touch started; for i in $(seq 100); do [ -e go ] && break; sleep 0.1; done; echo 1 > first.txt",
			}),
			call("bash", { command: "echo 2 > second.txt" }),
			"Done.",
		]);
		await w.tell(ann, "Go");
		while (!existsSync(join(folder, "started"))) {
			await nap(50);
		}
		await putOn({ session: ann, name: "Ann" });
		await writeFile(join(folder, "go"), "");
		await w.heard(ann, /Done\./u);
		assert.ok(existsSync(join(folder, "first.txt")), "the step under way was cut");
		assert.ok(existsSync(join(w.folder, "second.txt")), "the next step went on in the old folder");
	});

	it("comes to the project's machine from another one", async () => {
		const [here, other] = [await w.machine(), await w.machine(OtherMachine.name)];
		const ann = await w.makeSession("Ann", w.home, { machine: other, folder: await elsewhere() });
		assert.equal(sure(await w.worksIn(ann)).machine, other);
		await putOn({ session: ann, name: "Ann" });
		assert.deepEqual(await w.worksIn(ann), { machine: here, folder: w.folder });
	});

	it("stays as it was, and off the grid, where its folder can't change", async () => {
		const at = { machine: await w.machine(), folder: await elsewhere() };
		const ann = await w.makeSession("Ann", w.home, at);
		await rename(w.folder, `${w.folder}-away`);
		await assert.rejects(putOn({ session: ann, name: "Ann" }));
		await rename(`${w.folder}-away`, w.folder);
		assert.deepEqual([await w.agents(), await w.worksIn(ann)], [[], at]);
		// Its own messaging is open again.
		await w.asServer(async (ctx) => {
			const { list } = await ctx.get(ThingsList, { workspace: placeOf(ann), kind: MessagesKind.name, from: "here" });
			await until(list, ({ rows }) => rows.length === 0, ctx);
		});
		await putOn({ session: ann, name: "Ann" });
		assert.equal((await w.agent("Ann")).sector, CORE);
	});

	it("is refused to a person who may not change it, and from another project", async () => {
		const mo = await person(server.t, { name: "Mo" }, context);
		await w.share({ kind: "person", person: mo.person }, "editor");
		const at = { machine: await w.machine(), folder: await elsewhere() };
		const ann = await w.makeSession("Ann", w.home, at);
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: placeOf(ann) }), "share"));
			await place.setPrivate({ private: true }, ctx);
		}, context);
		const theirs = await server.t.client(mo, context);
		await assert.rejects(
			theirs.root(async (ctx) => {
				await (await gridAs(ctx, w.home, w.grid)).edit.adopt({ session: ann, name: "Ann" }, ctx);
			}, context),
			/isn't yours to change/u,
		);
		assert.deepEqual([await w.agents(), await w.worksIn(ann)], [[], at]);
		const far = await w.makeSession("Far", w.pi);
		await assert.rejects(putOn({ session: far, name: "Far" }), /isn't in this grid's project/u);
	});
});

/** Does something on grid `grid` in `place`, as the owner. */
const on = <T>(
	{ place, grid }: { readonly place: WorkspaceId; readonly grid: string },
	fn: (ref: GridRef, ctx: Root) => Promise<T>,
) => w.link.root(async (ctx) => fn(await gridAs(ctx, place, grid as never), ctx), context);
/** Makes a grid in `place`. */
const gridIn = (place: WorkspaceId, name: string) =>
	w.asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const { thing } = await makeThing(things, GridKind, { workspace: place, name, input: {}, by: by() }, ctx);
		return { place, grid: thing as string };
	});
/** The things that close a session's own messaging. */
const fencesOf = (session: SessionId) =>
	w.asServer(async (ctx) => {
		const { list } = await ctx.get(ThingsList, {
			workspace: placeOf(session),
			kind: MessagesKind.name,
			from: "here",
		});
		return (await until(list, () => true, ctx)).rows.map(({ thing }) => thing as string);
	});
const agentsOn = (at: Parameters<typeof on>[0]) => on(at, ({ read }, ctx) => until(read.agents, () => true, ctx));
const here = () => ({ place: w.home, grid: w.grid as string });
/** Puts a session in Pi's Archive or brings it back, as a person does there. */
const archived = (session: SessionId, is: boolean) =>
	w.link.root(async (ctx) => {
		const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
		await place.archiveWorkspace({ workspace: placeOf(session), archived: is }, ctx);
	}, context);
/** Writes the grid as it is onto grid `at` too, as an earlier version let it be; `change`: but for that. */
const copyTo = (at: { readonly grid: string }, change: (board: Board) => Board = (board) => board) =>
	w.asServer(async (ctx) => {
		const store = await ctx.get(KurowireStore, {});
		const { place, revision, board } = sure(await store.read({ grid: w.grid }, ctx));
		const whole = { place, revision, board: change(board), tasks: [], traffic: [] };
		await store.take({ grid: at.grid as never, whole }, ctx);
	});
const putBack = (agents: Awaited<ReturnType<typeof agentsOn>>) =>
	w.as(({ edit }, ctx) => edit.putBack({ agents, pins: [], links: [] }, ctx));

describe("a session on a grid", () => {
	/** Another project, with a grid and somebody on it. */
	const blogWith = async (name: string) => {
		const folder = join(w.base, "blog");
		await mkdir(folder);
		const { workspace } = await w.asServer(async (ctx) =>
			makeWorkspace(
				await ctx.get(Things, {}),
				Project,
				{ workspace: w.pi, name: "Blog", input: { folder: folder as FolderPath }, by: by() },
				ctx,
			),
		);
		const session = await w.makeSession(name, workspace);
		const blog = await gridIn(workspace, "Posts");
		await on(blog, ({ edit }, ctx) => edit.adopt({ session, name }, ctx));
		return { blog, session };
	};

	it("is refused on another, in any project, before it moves there and after", async () => {
		const { blog, session } = await blogWith("Farley");
		const put = (how: "checkAdopt" | "adopt") =>
			w.as(async ({ edit }, ctx) => {
				await (how === "adopt" ? edit.adopt({ session, name: "Farley" }, ctx) : edit.checkAdopt({ session }, ctx));
			});
		const words = /Farley is on the grid Posts in Blog\. Take it off there first/u;
		await assert.rejects(put("checkAdopt"), words);
		await w.link.root(async (ctx) => {
			const from = sure(withTicks(await ctx.get(Workspace, { workspace: blog.place }), "move"));
			await from.moveWorkspace({ workspace: placeOf(session), to: w.home }, ctx);
		}, context);
		await assert.rejects(put("adopt"), words);
		assert.deepEqual([await w.agents(), (await fencesOf(session)).length], [[], 1]);
		// Off there, it may come.
		await on(blog, ({ edit }, ctx) => edit.remove({ ids: [session], archive: false }, ctx));
		assert.deepEqual(await fencesOf(session), []);
		await put("adopt");
		assert.equal((await w.agent("Farley")).id, session);
	});

	it("is refused on another while it is on one in Global, and on the same one again", async () => {
		const ann = await w.makeSession("Ann");
		const everywhere = await gridIn(w.pi, "Everywhere");
		await on(everywhere, ({ edit }, ctx) => edit.adopt({ session: ann, name: "Ann" }, ctx));
		await assert.rejects(putOn({ session: ann, name: "Ann" }), /is on the grid Everywhere in /u);
		const again = on(everywhere, ({ edit }, ctx) => edit.adopt({ session: ann, name: "Ann" }, ctx));
		await assert.rejects(again, /on the grid already/u);
	});

	it("isn't told which one to a person who may not see it", async () => {
		const { session } = await blogWith("Farley");
		const mo = await person(server.t, { name: "Mo" }, context);
		await w.share({ kind: "person", person: mo.person }, "editor");
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: placeOf(session) }), "share"));
			await place.setRole({ party: { kind: "person", person: mo.person }, role: "admin" }, ctx);
		}, context);
		const theirs = await server.t.client(mo, context);
		await assert.rejects(
			theirs.root(async (ctx) => {
				await (await gridAs(ctx, w.home, w.grid)).edit.checkAdopt({ session }, ctx);
			}, context),
			(error: Error) =>
				/Farley is on a grid you can't see/u.test(error.message) && !/Posts|Blog/u.test(error.message),
		);
		// Whom one asks about, one has access to: of any other nothing is said.
		const [far, known] = [await w.makeSession("Secret", w.pi), await w.makeSession("Known")];
		await putOn({ session: known, name: "Known" });
		const everywhere = await gridIn(w.pi, "Everywhere");
		await on(everywhere, ({ edit }, ctx) => edit.adopt({ session: far, name: "Secret" }, ctx));
		const told = await theirs.root(
			async (ctx) => (await ctx.get(Whereabouts, {})).of({ sessions: [far, known, session] }, ctx),
			context,
		);
		const wanted = [
			[known, "Kurowire", "Shop"],
			[session, "", ""],
		];
		assert.deepEqual(
			sorted(
				told.map(({ session: id, grid, place }) => [id, grid, place]),
				([id]) => sure(id),
			),
			sorted(wanted, ([id]) => sure(id)),
		);
	});

	it("stays there when it is taken back on the one it left", async () => {
		const ann = await w.makeSession("Ann");
		await putOn({ session: ann, name: "Ann" });
		const removed = await w.agents();
		await w.as(({ edit }, ctx) => edit.remove({ ids: [ann], archive: false }, ctx));
		const second = await gridIn(w.home, "Second");
		await on(second, ({ edit }, ctx) => edit.adopt({ session: ann, name: "Ann" }, ctx));
		const back = () => w.as(({ edit }, ctx) => edit.putBack({ agents: removed, pins: [], links: [] }, ctx));
		await assert.rejects(back(), /Ann is on the grid Second in Shop/u);
		// One archived there is on it still.
		await archived(ann, true);
		await assert.rejects(back(), /That session is on the grid Second in Shop/u);
		await archived(ann, false);
		assert.deepEqual([(await w.agents()).length, (await agentsOn(second)).length], [0, 1]);
		assert.equal((await fencesOf(ann)).length, 1);
		await on(second, ({ edit }, ctx) => edit.remove({ ids: [ann], archive: false }, ctx));
		await back();
		assert.deepEqual([(await w.agent("Ann")).fence], await fencesOf(ann));
	});

	it("keeps its messaging closed until it is off both where an earlier version had it on two", async () => {
		const ann = await w.makeSession("Ann");
		await putOn({ session: ann, name: "Ann" });
		const second = await gridIn(w.home, "Second");
		await copyTo(second);
		const leave = (at: typeof second) => on(at, ({ edit }, ctx) => edit.remove({ ids: [ann], archive: false }, ctx));
		await leave(here());
		assert.deepEqual([(await agentsOn(second)).length, (await fencesOf(ann)).length], [1, 1]);
		await leave(second);
		assert.deepEqual(await fencesOf(ann), []);
	});

	it("is on one when two take it at once, its messaging closed", async () => {
		const second = await gridIn(w.home, "Second");
		for (let time = 0; time < 5; time++) {
			const ann = await w.makeSession(`Ann ${time}`);
			const both = [here(), second].map((at) =>
				on(at, ({ edit }, ctx) => edit.adopt({ session: ann, name: `Ann ${time}` }, ctx)),
			);
			const done = await Promise.allSettled(both);
			assert.deepEqual(sorted(done.map(({ status }) => status)), ["fulfilled", "rejected"]);
			const cards = [...(await agentsOn(here())), ...(await agentsOn(second))].filter(({ id }) => id === ann);
			assert.deepEqual([cards.map(({ fence }) => fence)], [await fencesOf(ann)]);
			assert.equal(cards.length, 1);
		}
	});
});

describe("what can be known before a session moves", () => {
	/** Refused by `words`, asked before and doing it. */
	const refused = async (session: SessionId, words: RegExp, sector?: string) => {
		const at = { session, ...(sector === undefined ? {} : { sector }) };
		await assert.rejects(
			w.as(({ edit }, ctx) => edit.checkAdopt(at, ctx)),
			words,
		);
		await assert.rejects(putOn({ ...at, name: "Ann" }), words);
		assert.deepEqual(await w.agents(), []);
	};

	it("refuses it for a sector that is still being prepared, or closed", async () => {
		const ann = await w.makeSession("Ann");
		const { id } = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
		await w.setSector(id, "preparing");
		await refused(ann, /Side is still being prepared/u, id);
		await w.setSector(id, "ready");
		await w.as(({ edit }, ctx) => edit.closeSector({ id }, ctx));
		await refused(ann, /that sector is closed/u, id);
	});

	it("refuses it where the folder is gone, and where the session hides what comes from above", async () => {
		const ann = await w.makeSession("Ann");
		await rename(w.folder, `${w.folder}-away`);
		await refused(ann, /.+/u);
		await rename(`${w.folder}-away`, w.folder);
		const showsThings = (shown: boolean) =>
			w.link.root(async (ctx) => {
				const place = sure(withTicks(await ctx.get(Workspace, { workspace: placeOf(ann) }), "hide"));
				await place.setShowsThings({ shown }, ctx);
			}, context);
		await showsThings(false);
		await refused(ann, /hides what comes from the places above it/u);
		await showsThings(true);
		await putOn({ session: ann, name: "Ann" });
	});
});

describe("a session that leaves the grid", () => {
	const openSide = () => w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));
	const takeOff = (session: SessionId, archive = false) =>
		w.as(({ edit }, ctx) => edit.remove({ ids: [session], archive }, ctx));
	const closeSide = (id: string) => w.as(({ edit }, ctx) => edit.closeSector({ id, discard: true }, ctx));
	/** Has a session run a command: whether it could. */
	const works = async (session: SessionId, folder: string) => {
		await w.scripted(session, [call("bash", { command: "echo here > after.txt" }), "Done."]);
		await w.tell(session, "Go on");
		await w.heard(session, /Done\./u);
		assert.ok(existsSync(join(folder, "after.txt")), await w.entriesIn(session));
	};

	it("works again where it did before, also once its sector is closed", async () => {
		const at = { machine: await w.machine(), folder: await elsewhere() };
		const ann = await w.makeSession("Ann", w.home, at);
		const side = await openSide();
		await putOn({ session: ann, name: "Ann", sector: side.id });
		assert.deepEqual(await takeOff(ann), { works: [{ id: ann, folder: at.folder }] });
		assert.deepEqual(await w.worksIn(ann), at);
		await closeSide(side.id);
		await works(ann, at.folder);
	});

	it("works in the project's folder where it was made in a sector's, or the one it had is gone", async () => {
		const side = await openSide();
		const bob = await w.add("Bob", ["ok"], { sector: side.id });
		const folder = await elsewhere();
		const ann = await w.makeSession("Ann", w.home, { machine: await w.machine(), folder });
		await putOn({ session: ann, name: "Ann", sector: side.id });
		await rm(folder, { recursive: true });
		for (const id of [ann, bob]) {
			assert.deepEqual(await takeOff(id), { works: [{ id, folder: w.folder }] });
			assert.equal(sure(await w.worksIn(id)).folder, w.folder);
		}
		// Nothing is said of one that stays where it is.
		const cy = await w.add("Cy", ["ok"]);
		assert.deepEqual(await takeOff(cy), { works: [] });
	});

	it("is back in its sector's folder when that is undone, or in Core's where the sector is closed", async () => {
		const side = await openSide();
		const bob = await w.add("Bob", ["ok"], { sector: side.id });
		const removed = await w.agents();
		const undo = () => w.as(({ edit }, ctx) => edit.putBack({ agents: removed, pins: [], links: [] }, ctx));
		await takeOff(bob);
		await undo();
		assert.deepEqual([(await w.agent("Bob")).sector, sure(await w.worksIn(bob)).folder], [side.id, side.workdir]);
		await takeOff(bob);
		await closeSide(side.id);
		await undo();
		assert.deepEqual([(await w.agent("Bob")).sector, sure(await w.worksIn(bob)).folder], [CORE, w.folder]);
		await works(bob, w.folder);
	});

	const restore = (session: SessionId) => archived(session, false);
	/** Waits until nothing of ours closes a session's own messaging. */
	const opens = (session: SessionId) =>
		w.asServer(async (ctx) => {
			const { list } = await ctx.get(ThingsList, {
				workspace: placeOf(session),
				kind: MessagesKind.name,
				from: "here",
			});
			await until(list, ({ rows }) => rows.length === 0, within("its messaging open", ctx));
		});

	it("works where it did and writes to other sessions again once its grid is deleted", async () => {
		const side = await openSide();
		const at = { machine: await w.machine(), folder: await elsewhere() };
		const ann = await w.makeSession("Ann", w.home, at);
		await putOn({ session: ann, name: "Ann", sector: side.id });
		const bob = await w.add("Bob", ["ok"], { sector: side.id });
		assert.deepEqual([(await fencesOf(ann)).length, (await fencesOf(bob)).length], [1, 1]);
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
			await place.removeThing({ thing: w.grid }, ctx);
		}, context);
		await opens(ann);
		await opens(bob);
		assert.deepEqual([await w.worksIn(ann), sure(await w.worksIn(bob)).folder], [at, w.folder]);
		const second = await gridIn(w.home, "Second");
		await on(second, ({ edit }, ctx) => edit.adopt({ session: ann, name: "Ann" }, ctx));
	});

	it("is off with the others though Pi has it in its archive, and settled once it is back", async () => {
		const side = await openSide();
		const [ann, bob] = [await w.makeSession("Ann"), await w.makeSession("Bob")];
		await putOn({ session: ann, name: "Ann", sector: side.id });
		await putOn({ session: bob, name: "Bob", sector: side.id });
		await archived(ann, true);
		// Where the one in the archive goes is known only once it is back.
		const goes = await w.as(({ edit }, ctx) => edit.foldersAfter({ ids: [ann, bob] }, ctx));
		assert.deepEqual(goes, [{ id: bob, folder: w.folder }]);
		const { works: moved } = await w.as(({ edit }, ctx) => edit.remove({ ids: [ann, bob], archive: false }, ctx));
		assert.deepEqual(moved, [{ id: bob, folder: w.folder }]);
		assert.deepEqual([await w.agents(), await fencesOf(bob)], [[], []]);
		await closeSide(side.id);
		await restore(ann);
		await opens(ann);
		await works(ann, w.folder);
	});

	it("has a folder that is there when Pi had it in its archive as its sector closed", async () => {
		const side = await openSide();
		const bob = await w.add("Bob", ["ok"], { sector: side.id });
		await archived(bob, true);
		await closeSide(side.id);
		await restore(bob);
		await opens(bob);
		await works(bob, w.folder);
	});

	it("has a folder that is there when it was on two grids, and its sector on one of them closes", async () => {
		const side = await openSide();
		const ann = await w.makeSession("Ann");
		await putOn({ session: ann, name: "Ann", sector: side.id });
		const second = await gridIn(w.home, "Second");
		await copyTo(second, (board) => ({
			...board,
			sectors: board.sectors.filter(({ id }) => id === CORE),
			agents: board.agents.map((agent) => ({ ...agent, sector: CORE })),
		}));
		await closeSide(side.id);
		await restore(ann);
		assert.deepEqual([(await agentsOn(second)).length, (await fencesOf(ann)).length], [1, 1]);
		await works(ann, w.folder);
	});

	it("works where it did when it is taken off while it is still being put on", async () => {
		const at = { machine: await w.machine(), folder: await elsewhere() };
		const ann = await w.makeSession("Ann", w.home, at);
		for (let time = 0; time < 5; time++) {
			const putting = putOn({ session: ann, name: "Ann" });
			await w.settled("agents", (all) => all.some(({ id }) => id === ann));
			await Promise.allSettled([takeOff(ann), putting]);
			assert.deepEqual([await w.agents(), await fencesOf(ann), await w.worksIn(ann)], [[], [], at]);
		}
	});

	it("is settled as the server starts where that stopped halfway, coming or leaving", async () => {
		const side = await openSide();
		const at = { machine: await w.machine(), folder: await elsewhere() };
		const [ann, bob] = [await w.makeSession("Ann", w.home, at), await w.makeSession("Bob")];
		await putOn({ session: ann, name: "Ann", sector: side.id });
		const [card] = await w.agents();
		await w.asServer(async (ctx) => {
			const store = await ctx.get(KurowireStore, {});
			const { revision, board } = sure(await store.read({ grid: w.grid }, ctx));
			// The one's card is gone and the other's there, and nothing else came of it.
			const agents = [{ ...sure(card), id: bob, name: "Bob", fence: null }];
			await expect([bob], w.grid, ctx);
			await store.write({ grid: w.grid, revision, board: { ...board, agents } }, ctx);
		});
		// Kurowire starts anew with any change to it, as it does with the server.
		const engine = join(server.plugin, "engine.ts");
		const now = await readFile(engine, "utf8");
		const changed = now.replace("LOOK_MS = 5000", "LOOK_MS = 4999");
		assert.notEqual(changed, now);
		await writeFile(engine, changed);
		await server.t.apply(context);
		await opens(ann);
		await w.settled("agents", ([one]) => (one?.fence ?? null) !== null);
		await w.asServer(async (ctx) => {
			// Again, with nothing left to do.
			await settleAll(ctx);
		});
		assert.deepEqual([await fencesOf(ann), await w.worksIn(ann)], [[], at]);
		assert.deepEqual(
			[await fencesOf(bob), sure(await w.worksIn(bob)).folder.endsWith("side")],
			[[(await w.agent("Bob")).fence], true],
		);
	});

	it("is settled as it is used again where it left a grid of an earlier version", async () => {
		const folder = await elsewhere();
		const at = { machine: await w.machine(), folder };
		const [ann, own, bob] = [
			await w.makeSession("Ann", w.home, at),
			await w.makeSession("Own", w.home, at),
			await w.add("Bob", ["ok"]),
		];
		const close = (workspace: SessionId, disabled: ("send" | "answer" | "stop" | "list" | "manage")[]) =>
			w.asServer(async (ctx) => {
				const input = { disabled };
				const made = { workspace: placeOf(workspace), name: "Kurowire uplinks only", input, by: by() };
				await makeThing(await ctx.get(Things, {}), MessagesKind, made, ctx);
			});
		await close(ann, ["send", "answer", "stop", "list", "manage"]);
		// A person's own, that only sounds like it.
		await close(own, ["send"]);
		await rm(folder, { recursive: true });
		for (const session of [ann, own, bob]) {
			await w.scripted(session, ["Awake.", call("bash", { command: "echo here > after.txt" }), "Done."]);
			await w.tell(session, "Hello");
			await w.heard(session, /Awake\./u);
		}
		await opens(ann);
		await w.tell(ann, "Go on");
		await w.heard(ann, /Done\./u);
		assert.ok(existsSync(join(w.folder, "after.txt")));
		assert.deepEqual([(await fencesOf(own)).length, (await fencesOf(bob)).length], [1, 1]);
		assert.equal(sure(await w.worksIn(own)).folder, folder);
	});

	it("comes back by an undo without those who can't, and says who and why", async () => {
		const [ann, bob, cy, dee] = await Promise.all(["Ann", "Bob", "Cy", "Dee"].map((name) => w.makeSession(name)));
		for (const [name, session] of Object.entries({ Ann: ann, Bob: bob, Cy: cy, Dee: dee })) {
			await putOn({ session: sure(session), name });
		}
		const was = await w.agents();
		await w.as(({ edit }, ctx) => edit.remove({ ids: was.map(({ id }) => id), archive: true }, ctx));
		await restore(sure(ann));
		await restore(sure(bob));
		const second = await gridIn(w.home, "Second");
		await on(second, ({ edit }, ctx) => edit.adopt({ session: sure(ann), name: "Ann" }, ctx));
		const { workspace: blog } = await w.asServer(async (ctx) =>
			makeWorkspace(
				await ctx.get(Things, {}),
				Project,
				{ workspace: w.pi, name: "Blog", input: { folder: w.folder as FolderPath }, by: by() },
				ctx,
			),
		);
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
			await place.moveWorkspace({ workspace: placeOf(sure(bob)), to: blog }, ctx);
		}, context);
		assert.deepEqual(await putBack(was), {
			refused: [
				{ name: "Ann", why: "Ann is on the grid Second in Shop. Take it off there first" },
				{ name: "Bob", why: "Its session isn't in this grid's project any more" },
			],
		});
		assert.deepEqual(
			(await w.agents()).map(({ name }) => name),
			["Cy", "Dee"],
		);
		await assert.rejects(putBack(was.filter(({ id }) => id === bob)), /isn't in this grid's project any more/u);
	});

	it("isn't brought back by an undo once its session was deleted for good, which says so", async () => {
		const ann = await w.makeSession("Ann");
		await putOn({ session: ann, name: "Ann" });
		const was = await w.agents();
		await takeOff(ann, true);
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "move"));
			await place.removeWorkspace({ workspace: placeOf(ann) }, ctx);
		}, context);
		await assert.rejects(putBack(was), /: Its session was deleted for good$/u);
	});

	it("isn't named to a person who may not see it, by an undo", async () => {
		const secret = await w.makeSession("Secret merger", w.pi);
		const everywhere = await gridIn(w.pi, "Everywhere");
		await on(everywhere, ({ edit }, ctx) => edit.adopt({ session: secret, name: "Secret" }, ctx));
		const [card] = await agentsOn(everywhere);
		const mo = await person(server.t, { name: "Mo" }, context);
		await w.share({ kind: "person", person: mo.person }, "editor");
		const theirs = await server.t.client(mo, context);
		const undone = theirs.root(async (ctx) => {
			const { edit } = await gridAs(ctx, w.home, w.grid);
			await edit.putBack({ agents: [sure(card)], pins: [], links: [] }, ctx);
		}, context);
		await assert.rejects(undone, /: That session isn't yours to change$/u);
	});

	it("writes to other sessions again once it is brought back from the archive, and not once that is undone", async () => {
		const bob = await w.add("Bob", ["ok"]);
		const removed = await w.agents();
		await takeOff(bob, true);
		await restore(bob);
		await opens(bob);
		await w.as(({ edit }, ctx) => edit.putBack({ agents: removed, pins: [], links: [] }, ctx));
		assert.deepEqual([(await w.agent("Bob")).fence], await fencesOf(bob));
		assert.equal((await fencesOf(bob)).length, 1);
	});

	it("has a folder that is there when it is brought back from the archive its sector's closing put it in", async () => {
		const side = await openSide();
		const bob = await w.add("Bob", ["ok"], { sector: side.id });
		await closeSide(side.id);
		await restore(bob);
		await works(bob, w.folder);
	});

	it("stays in a folder a person chose for it meanwhile", async () => {
		const folder = await elsewhere();
		const ann = await w.makeSession("Ann");
		await putOn({ session: ann, name: "Ann" });
		const others = () => w.as(({ edit }, ctx) => edit.foldersAfter({ ids: [ann, bob] }, ctx));
		const side = await openSide();
		const bob = await w.add("Bob", ["ok"], { sector: side.id });
		await w.as(({ edit }, ctx) => edit.moveAgents({ ids: [ann], sector: side.id }, ctx));
		assert.deepEqual(await others(), [
			{ id: ann, folder: w.folder },
			{ id: bob, folder: w.folder },
		]);
		await w.workIn(ann, { machine: await w.machine(), folder });
		assert.deepEqual(await others(), [{ id: bob, folder: w.folder }]);
		assert.deepEqual(await takeOff(ann), { works: [] });
		assert.equal(sure(await w.worksIn(ann)).folder, folder);
	});

	it("leaves a project in Pi's archive alone as the server starts, its agents as they were once that is back", async () => {
		const side = await openSide();
		const ann = await w.add("Ann", ["ok"], { sector: side.id });
		const was = [await w.agents(), await w.worksIn(ann)];
		const put = (away: boolean) =>
			w.link.root(async (ctx) => {
				const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.pi }), "move"));
				await place.archiveWorkspace({ workspace: w.home, archived: away }, ctx);
			}, context);
		await put(true);
		await w.asServer((ctx) => settleAll(ctx));
		await put(false);
		assert.deepEqual([await w.agents(), await w.worksIn(ann)], was);
		await works(ann, side.workdir);
	});
});

describe("a session whose machine is hidden in it", () => {
	const machineShown = async (session: SessionId, shown: boolean) => {
		const thing = await w.machine();
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: placeOf(session) }), "hide"));
			await place.hideThing({ thing, shown }, ctx);
		}, context);
	};
	const openSide = () => w.as(({ edit }, ctx) => edit.openSector({ name: "Side" }, ctx));

	it("isn't put on the grid, and works where it did", async () => {
		const at = { machine: await w.machine(), folder: await elsewhere() };
		const ann = await w.makeSession("Ann", w.home, at);
		await machineShown(ann, false);
		await assert.rejects(putOn({ session: ann, name: "Ann" }));
		assert.deepEqual([await w.agents(), await fencesOf(ann), await w.worksIn(ann)], [[], [], at]);
		await machineShown(ann, true);
		await putOn({ session: ann, name: "Ann" });
		assert.equal(sure(await w.worksIn(ann)).folder, w.folder);
	});

	it("stays in its sector when it is moved, also twice at once, and the others go", async () => {
		const side = await openSide();
		const [ann, bob] = [await w.add("Ann", ["ok"]), await w.add("Bob", ["ok"])];
		await machineShown(ann, false);
		const move = () => w.as(({ edit }, ctx) => edit.moveAgents({ ids: [ann, bob], sector: side.id }, ctx));
		const done = await Promise.allSettled([move(), move()]);
		assert.ok(done.some(({ status }) => status === "rejected"));
		assert.deepEqual([(await w.agent("Ann")).sector, (await w.agent("Bob")).sector], [CORE, side.id]);
		assert.deepEqual(
			[sure(await w.worksIn(ann)).folder, sure(await w.worksIn(bob)).folder],
			[w.folder, side.workdir],
		);
	});

	it("isn't brought back by an undo, but the others are, and is in Pi's archive again", async () => {
		const side = await openSide();
		const ann = await w.add("Ann", ["ok"], { sector: side.id });
		await w.add("Bob", ["ok"], { sector: side.id });
		const was = await w.agents();
		await w.as(({ edit }, ctx) => edit.remove({ ids: was.map(({ id }) => id), archive: true }, ctx));
		await archived(ann, false);
		await machineShown(ann, false);
		await archived(ann, true);
		const { refused } = await putBack(was);
		assert.deepEqual(
			refused.map(({ name }) => name),
			["Ann"],
		);
		assert.deepEqual(
			(await w.agents()).map(({ name }) => name),
			["Bob"],
		);
		assert.equal(await w.asServer((ctx) => stateOf(ann, ctx)), "archived");
	});
});
