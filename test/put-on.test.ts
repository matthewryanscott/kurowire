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
	mayMake,
	type SessionId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { GridKind } from "../contract.ts";
import { sure } from "../sure.ts";
import { call, gridAs, kurowireServer, machineCopy, script, type World, world } from "./kit.ts";
import "./proof.ts";
import { CORE } from "../shapes.ts";
import { OtherMachine } from "./machine/contract.ts";

let machine: string;
let server: Awaited<ReturnType<typeof kurowireServer>>;
let w: World;
before(async () => {
	machine = await machineCopy();
	server = await kurowireServer(machine);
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
		await putOn({ session: solo, name: "Lead", role: "Lead", brief: "Hand it out.", operator: true });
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
		// And its session is called as its card is.
		const named = await w.link.root(
			async (ctx) => (await ctx.get(Workspace, { workspace: placeOf(solo) })).info.value.name,
			context,
		);
		assert.equal(named, "Lead");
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

	it("is refused while it is on a grid already, this one or another of the project", async () => {
		const ann = await w.makeSession("Ann");
		await putOn({ session: ann, name: "Ann" });
		await assert.rejects(putOn({ session: ann, name: "Ann" }), /on the grid already/u);
		const second = await w.makeGrid("Second");
		const onSecond = () =>
			w.link.root(async (ctx) => {
				await (await gridAs(ctx, w.home, second)).edit.adopt({ session: ann, name: "Ann" }, ctx);
			}, context);
		await assert.rejects(onSecond(), /on the grid Kurowire\. Take it off there first/u);
		await w.as(({ edit }, ctx) => edit.remove({ ids: [ann], archive: false }, ctx));
		await onSecond();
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
