// Roles as the server keeps them: a project's and the global ones, who may change which, what an operator does with them,
// and what comes back. No page.
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import type { Static } from "@earendil-works/pi-roam/v1";
import {
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { person, within } from "@earendil-works/pi-roam/v1/testing";
import { LibraryKind } from "../contract.ts";
import type { SeenRole } from "../roles/kept.ts";
import type { Root } from "../root.ts";
import type { ToldRole } from "../seen.ts";
import { edit as editBoard } from "../store.ts";
import { sure } from "../sure.ts";
import { kurowireServer, type World, world } from "./kit.ts";
import { named } from "./lists.ts";
import { joins, rolesIn } from "./role-kit.ts";
import "./proof.ts";
import { STEPS, stepsIn, worksFor } from "./steps.ts";

type Told = Static<typeof ToldRole>;

let server: Awaited<ReturnType<typeof kurowireServer>>;
let w: World;
before(async () => {
	server = await kurowireServer();
});
beforeEach(async () => {
	w = await world(server.t);
});
afterEach(async () => {
	// The global ones are every test's.
	const { roles } = await here(() => true, { place: w.pi });
	for (const { id, at } of roles) {
		if (at === "global") {
			await remove(id, { place: w.pi });
		}
	}
	await w.close();
});
after(() => server?.close());

const { runs, refusal, boss, asAgent } = stepsIn(() => w);
const { here, one, save, remove, putBack, listed } = rolesIn(() => w);

/** Another project of the owner's, in `inside`: in Global where that is left out. */
const project = (name: string, inside: WorkspaceId = w.pi) =>
	w.asServer(async (ctx) => {
		const by = { kind: "person", person: w.owner.person } as const;
		const things = await ctx.get(Things, {});
		const input = { folder: w.folder as FolderPath };
		return (await makeWorkspace(things, Project, { workspace: inside, name, input, by }, ctx)).workspace;
	});
const libraries = (place: WorkspaceId) =>
	w.link.root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: place, kind: LibraryKind.name, from: "here" });
		return (await until(list, () => true, within("the libraries", ctx))).rows;
	}, context);

describe("where a role counts", () => {
	it("is its project alone, or every one, and the nearest of a name is the one that is meant", async () => {
		const other = await project("Other");
		await save({ name: "Reviewer", brief: "Everywhere." }, { to: "global" });
		await save({ name: "Checker", brief: "Here." });
		assert.deepEqual(listed((await here()).roles), [
			["Checker", "project", "Here."],
			["Reviewer", "global", "Everywhere."],
		]);
		assert.deepEqual(listed((await here(() => true, { place: other })).roles), [
			["Reviewer", "global", "Everywhere."],
		]);
		const spawns = async (name: string, role: string) => {
			const { id } = await w.as(({ edit }, ctx) => edit.addAgent({ name, role }, ctx));
			return sure((await w.agents()).find((agent) => agent.id === id)).brief;
		};
		// One's own goes before Kurowire's of its name, and the project's before a global one.
		assert.equal(await spawns("Ann", "reviewer"), "Everywhere.");
		await save({ name: "Reviewer", brief: "Ours." });
		assert.equal(await spawns("Bob", "Reviewer"), "Ours.");
		assert.match(await spawns("Cy", "Tester"), /^Try to break/u);
		// Who has it already keeps what it was.
		assert.equal((await w.agent("Ann")).brief, "Everywhere.");
	});

	it("is made once for a project, however many save its first at once", async () => {
		await Promise.all(["One", "Two", "Three"].map((name) => save({ name })));
		assert.equal((await libraries(w.home)).length, 1);
		assert.deepEqual(
			listed((await here()).roles).map(([name]) => name),
			["One", "Three", "Two"],
		);
	});

	it("moves between the project and all of them, and stays the same role", async () => {
		const id = await save({ name: "Poet", brief: "Rhyme." });
		await save({ name: "Poet", brief: "Rhyme." }, { id, to: "global" });
		assert.deepEqual([(await one("Poet")).at, (await one("Poet")).id], ["global", id]);
		await save({ name: "Bard", brief: "Rhyme." }, { id, to: "project" });
		assert.deepEqual(listed((await here()).roles), [["Bard", "project", "Rhyme."]]);
	});

	it("goes along as its project moves into another, counts below it, and is back once that is brought back", async () => {
		const outer = await project("Outer");
		await save({ name: "Reviewer", brief: "Outer's." }, {}, { place: outer });
		await save({ name: "Poet", brief: "Ours." });
		const pi = async (ctx: Root) => sure(withTicks(await ctx.get(Workspace, { workspace: w.pi }), "move"));
		const archives = (archived: boolean) =>
			w.link.root(async (ctx) => (await pi(ctx)).archiveWorkspace({ workspace: outer, archived }, ctx), context);
		await w.link.root(async (ctx) => (await pi(ctx)).moveWorkspace({ workspace: w.home, to: outer }, ctx), context);
		await one("Reviewer");
		assert.deepEqual(listed((await here()).roles), [
			["Poet", "project", "Ours."],
			["Reviewer", "outer", "Outer's."],
		]);
		await w.as(({ edit }, ctx) => edit.addAgent({ name: "Ann", role: "Reviewer" }, ctx));
		assert.equal((await w.agent("Ann")).brief, "Outer's.");
		// Changed from below it stays where it is.
		const { id } = await one("Reviewer");
		await save({ name: "Reviewer", brief: "Outer's, again." }, { id, to: "outer" });
		assert.equal((await one("Reviewer", { place: outer })).brief, "Outer's, again.");
		await archives(true);
		await assert.rejects(save({ name: "Late" }), /takes Editor/u);
		await archives(false);
		assert.equal((await one("Poet")).brief, "Ours.");
	});

	it("goes with its library, and the next role brings another", async () => {
		await save({ name: "Poet" });
		const [library] = await libraries(w.home);
		await w.asServer(async (ctx) => (await ctx.get(Things, {})).remove({ thing: sure(library).thing }, ctx));
		await here(({ roles }) => listed(roles).length === 0);
		await save({ name: "Bard" });
		assert.deepEqual(listed((await here()).roles), [["Bard", "project", ""]]);
	});
});

describe("who may change a role", () => {
	it("is who has Editor where it is kept: others see it, and are refused past the page too", async () => {
		const [mo, lo] = [
			await joins(w, await person(server.t, { name: "Mo" }, context), "editor"),
			await joins(w, await person(server.t, { name: "Lo" }, context), "viewer"),
		];
		const everywhere = await save({ name: "Judge", brief: "Fair." }, { to: "global" });
		const ours = await save({ name: "Poet", brief: "Rhyme." }, {}, { link: mo });
		assert.deepEqual((await here(() => true, { link: mo })).may, ["project"]);
		assert.deepEqual((await here(() => true, { link: lo })).may, []);
		assert.deepEqual(
			(await here(() => true, { link: mo })).roles
				.filter(({ at }) => at !== "kurowire")
				.map(({ name, may }) => [name, may]),
			[
				["Poet", true],
				["Judge", false],
			],
		);
		const role = { name: "Judge", brief: "Mine." };
		for (const refused of [
			() => save(role, { id: everywhere, to: "global" }, { link: mo }),
			() => save(role, { id: everywhere, to: "project" }, { link: mo }),
			() => save({ name: "New" }, { to: "global" }, { link: mo }),
			() => save({ name: "Poet" }, { id: ours, to: "global" }, { link: mo }),
			() => remove(everywhere, { link: mo }),
			() => save(role, { id: ours }, { link: lo }),
			() => save({ name: "New" }, {}, { link: lo }),
			() => remove(ours, { link: lo }),
		]) {
			await assert.rejects(refused(), /takes Editor where the role is kept/u);
		}
		await remove(ours);
		await assert.rejects(putBack(ours, { link: lo }), /takes Editor/u);
		// What was deleted is told to who may put it back, and to nobody else.
		const gone = async (link: typeof mo) => (await here(() => true, { link })).roles.some((each) => each.gone);
		assert.deepEqual([await gone(mo), await gone(lo)], [true, false]);
		assert.equal((await one("Judge")).brief, "Fair.");
	});

	it("is nobody for Kurowire's own", async () => {
		await assert.rejects(save({ name: "Builder" }, { id: "kurowire:builder" }), /stay as they are/u);
		await assert.rejects(remove("kurowire:builder"), /stay as they are/u);
	});

	it("refuses a second role of one name in a place, and lets each of two from before be changed", async () => {
		const id = await save({ name: "Poet" });
		await assert.rejects(save({ name: "poet" }), /a role named Poet there already/u);
		await save({ name: "Poet" }, { to: "global" });
		await assert.rejects(save({ name: "Poet" }, { id, to: "global" }), /a role named Poet there already/u);
	});

	it("refuses what was written over a role somebody saved or deleted meanwhile, and takes it once that is seen", async () => {
		const id = await save({ name: "Poet", brief: "One." });
		const { saved } = await one("Poet");
		const mo = await joins(w, await person(server.t, { name: "Mo" }, context), "editor");
		await save({ name: "Poet", brief: "Mo's." }, { id }, { link: mo });
		await assert.rejects(save({ name: "Poet", brief: "Mine." }, { id, seen: saved }), /Mo changed Poet meanwhile/u);
		const theirs = await one("Poet", {}, ({ brief }) => brief === "Mo's.");
		assert.deepEqual(theirs.by, { kind: "person", name: "Mo", for: "" });
		await save({ name: "Poet", brief: "Mine." }, { id, seen: theirs.saved });
		const mine = await one("Poet", {}, ({ brief }) => brief === "Mine.");
		await remove(id, { link: mo });
		await assert.rejects(
			save({ name: "Poet", brief: "Late." }, { id, seen: mine.saved }),
			/Mo deleted Poet meanwhile/u,
		);
		await save({ name: "Poet", brief: "Late." }, { id, seen: (await one("Poet", {}, ({ gone }) => gone)).saved });
		assert.equal((await one("Poet", {}, ({ gone }) => !gone)).brief, "Late.");
	});

	it("puts back what was deleted, under another name where its own is taken, and keeps only the last ones", async () => {
		const long = "R".repeat(60);
		const id = await save({ name: long, brief: "First." });
		await remove(id);
		await save({ name: long, brief: "Second." });
		const { name } = await putBack(id);
		assert.deepEqual([name.length <= 60, name.endsWith(" 2")], [true, true]);
		await assert.rejects(putBack(id), /isn't among those deleted/u);
		for (let n = 0; n < 22; n++) {
			await remove(await save({ name: `Old ${n}` }));
		}
		// The global library has its own.
		const isGone = (each: SeenRole) => each.gone && each.at === "project";
		const gone = (await here(({ roles }) => roles.filter(isGone).length === 20)).roles.filter(isGone);
		assert.ok(gone.some((each) => each.name === "Old 21") && !gone.some((each) => each.name === "Old 0"));
	});
});

describe("what an operator does with roles", () => {
	it("sees which there are and where each comes from, by their names and one whole", async () => {
		await save({ name: "Poet", brief: "Rhyme. Then rest." });
		await save({ name: "Judge", brief: "Fair." }, { to: "global" });
		await save({ name: "Builder", brief: "Ours." });
		const id = await boss(STEPS);
		const all = await runs<Told[]>(id, "return grid.roles();");
		assert.deepEqual(
			all.slice(0, 4).map(({ name, from, brief, mayChange }) => [name, from, brief, mayChange]),
			[
				["Builder", "project", "Ours.", true],
				["Poet", "project", "Rhyme.", true],
				["Judge", "global", "Fair.", true],
				["Operator", "kurowire", "Can spawn agents and arrange the grid", false],
			],
		);
		assert.equal(all.filter(({ name }) => name === "Builder").length, 1);
		const [poet] = await runs<Told[]>(id, `return grid.roles({ role: "poet" });`);
		assert.equal(sure(poet).brief, "Rhyme. Then rest.");
		assert.match(sure(poet).changed, /^\S.*, 20/u);
		// Told of them by name in what it is always told; an agent that is no operator isn't.
		const told = (who: typeof id) =>
			asAgent(who, async (use, ctx) => sure(await until(use.desk, (desk) => desk !== null, ctx)).roles);
		assert.deepEqual((await told(id)).slice(0, 3), [
			{ name: "Builder", at: "project" },
			{ name: "Poet", at: "project" },
			{ name: "Judge", at: "global" },
		]);
		assert.deepEqual(await told(await w.add("Cy", ["ok"])), []);
		// An agent it spawns by the name has it.
		await runs(id, `return tools.spawn_agent({ name: "Ann", role: "Poet" });`);
		assert.equal((await w.agent("Ann")).brief, "Rhyme. Then rest.");
	});

	it("makes, changes, moves and deletes any, and a person sees that and has the way back", async () => {
		const judge = await save({ name: "Judge", brief: "Fair." }, { to: "global" });
		const id = await boss(STEPS);
		interface Did {
			readonly role: string;
			readonly from: string;
			readonly did: string;
		}
		const did = async (args: object) => {
			const saved = await runs<Did>(id, `return grid.save_role(${JSON.stringify(args)});`);
			return [saved.role, saved.from, saved.did];
		};
		assert.deepEqual(await did({ role: "Poet", brief: "Rhyme." }), ["Poet", "project", "made"]);
		assert.deepEqual((await one("Poet")).by, { kind: "operator", name: "Boss", for: (await one("Judge")).by?.name });
		assert.equal((await one("Poet")).before, null);
		// A global one, for every project: what is left out stays. Twice changed, a person's words are still there.
		assert.deepEqual(await did({ role: "Judge", brief: "Harsh." }), ["Judge", "global", "changed"]);
		assert.deepEqual(await did({ role: "Judge", brief: "Harsher.", operator: true, name: "Critic" }), [
			"Critic",
			"global",
			"changed",
		]);
		const changed = await one("Critic");
		assert.deepEqual([changed.id, changed.brief, changed.operator], [judge, "Harsher.", true]);
		assert.deepEqual(changed.before, {
			role: { id: judge, name: "Judge", brief: "Fair.", operator: false },
			at: "global",
		});
		// Moved to the project, it says where it was; a person saves it, and it is theirs again.
		assert.deepEqual(await did({ role: "Critic", keep: "project" }), ["Critic", "project", "changed"]);
		assert.equal((await one("Critic", {}, ({ at }) => at === "project")).before?.at, "global");
		await save({ name: "Judge", brief: "Fair." }, { id: judge, to: "global" });
		assert.deepEqual([(await one("Judge")).before, (await one("Judge")).by?.kind], [null, "person"]);
		// Kurowire's own stays: changing it saves another one of its name.
		assert.deepEqual(await did({ role: "Tester", brief: "Ours." }), ["Tester", "project", "copied"]);
		assert.deepEqual(await runs(id, `return grid.delete_role({ role: "Tester" });`), { instead: "kurowire" });
		assert.match(await refusal(id, `return grid.delete_role({ role: "Tester" });`), /stay as they are/u);
		// Deleted after it was changed, it comes back as the person had left it.
		await did({ role: "Judge", brief: "Gone soon." });
		assert.deepEqual(await runs(id, `return grid.delete_role({ role: "Judge" });`), { instead: "" });
		await putBack(judge);
		assert.equal((await one("Judge", {}, ({ gone }) => !gone)).brief, "Fair.");
	});

	it("tells what it was before to who can put it back, and to nobody who couldn't read it there", async () => {
		const id = await save({ name: "Checkout", brief: "The live key is in vault/shop." });
		const operator = await boss(STEPS);
		await runs(operator, `return grid.save_role({ role: "Checkout", brief: "Check it out.", keep: "global" });`);
		assert.equal(
			(await one("Checkout", {}, ({ at }) => at === "global")).before?.role.brief,
			"The live key is in vault/shop.",
		);
		// Somebody of another project sees the global one, and not what it said in this one.
		const blog = await project("Blog");
		const zoe = await person(server.t, { name: "Zoe" }, context);
		await w.link.root(async (ctx) => {
			const place = sure(withTicks(await ctx.get(Workspace, { workspace: blog }), "share"));
			await place.setRole({ party: { kind: "person", person: zoe.person }, role: "editor" }, ctx);
		}, context);
		const seen = await one("Checkout", { link: await server.t.client(zoe, context), place: blog });
		assert.deepEqual([seen.id, seen.brief, seen.before], [id, "Check it out.", null]);
		// Nor does who may look at both, and change neither.
		const lo = await joins(w, await person(server.t, { name: "Lo" }, context), "viewer");
		assert.equal((await one("Checkout", { link: lo })).before, null);
	});

	it("tells apart two of one name, and says which there are for one there isn't", async () => {
		await save({ name: "Judge", brief: "Ours." });
		await save({ name: "Judge", brief: "All's." }, { to: "global" });
		const id = await boss(STEPS);
		await runs(id, `return grid.save_role({ role: "Judge", of: "global", brief: "Harsh." });`);
		const briefs = listed((await here()).roles).map(([, at, brief]) => [at, brief]);
		assert.deepEqual(briefs, [
			["project", "Ours."],
			["global", "Harsh."],
		]);
		assert.match(
			await refusal(id, `return grid.save_role({ role: "Judge", keep: "global" });`),
			/named Judge there already/u,
		);
		assert.match(
			await refusal(id, `return grid.save_role({ role: "Jugde" });`),
			/no role named Jugde.*There are: Judge/u,
		);
		assert.match(
			await refusal(id, `return grid.delete_role({ role: "Poet", of: "project" });`),
			/no role named Poet in this project/u,
		);
	});

	it("does what the person it acts for may do, and no more; and nothing on a frozen grid", async () => {
		const mo = await person(server.t, { name: "Mo" }, context);
		await joins(w, mo, "editor");
		await save({ name: "Judge", brief: "Fair." }, { to: "global" });
		const id = await boss(STEPS);
		await w.asServer((ctx) => editBoard(w.grid, worksFor(mo.person), ctx));
		assert.match(
			await refusal(id, `return grid.save_role({ role: "Judge", brief: "Mine." });`),
			/Mo may not: .*Editor/u,
		);
		assert.match(await refusal(id, `return grid.delete_role({ role: "Judge" });`), /Mo may not/u);
		assert.match(
			await refusal(id, `return grid.save_role({ role: "Poet", brief: "Rhyme.", keep: "global" });`),
			/Mo may not|takes Editor/u,
		);
		await runs(id, `return grid.save_role({ role: "Poet", brief: "Rhyme." });`);
		assert.deepEqual((await one("Poet")).by, { kind: "operator", name: "Boss", for: "Mo" });
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: true }, ctx));
		assert.match(await refusal(id, `return grid.save_role({ role: "Poet", brief: "Late." });`), /froze/u);
		assert.equal((await one("Poet")).brief, "Rhyme.");
	});
});

it("starts a crew in the roles saved where it goes, not in Kurowire's alone", async () => {
	await save({ name: "Poet", brief: "Rhyme.", operator: true });
	await save({ name: "Builder", brief: "Ours." });
	const asker = await w.makeSession("Asker");
	await w.scripted(asker, STEPS);
	await w.share({ kind: "agent", session: asker }, "editor");
	const crew = {
		agents: [
			{ name: "Ann", role: "poet" },
			{ name: "Bob", role: "Builder" },
			{ name: "Cy", role: "Builder", brief: "Alone." },
		],
	};
	await runs(asker, `return grid.begin({ grid: "${w.grid}", crew: ${JSON.stringify(crew)} });`);
	const agents = await w.settled("agents", (all) => all.length === 3);
	assert.deepEqual(
		["Ann", "Bob", "Cy"].map((name) => [
			named(agents, name).role,
			named(agents, name).brief,
			named(agents, name).operator,
		]),
		[
			["Poet", "Rhyme.", true],
			["Builder", "Ours.", false],
			["Builder", "Alone.", false],
		],
	);
});
