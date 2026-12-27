// The roles and protocols that come with Kurowire: changed, deleted and brought back, for every project of a Pi. No page.
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, ThingsList, until, withTicks } from "@earendil-works/pi-roam/v1";
import { person, within } from "@earendil-works/pi-roam/v1/testing";
import { LibraryKind, Roles } from "../contract.ts";
import { allOf, type DefaultRow, defaultsOf, protocolsWith } from "../defaults.ts";
import { PROTOCOLS, ROLES } from "../library.ts";
import { firstOf } from "../roles/here.ts";
import type { SeenRole } from "../roles/kept.ts";
import type { Root } from "../root.ts";
import { sure } from "../sure.ts";
import { kurowireServer, type World, world } from "./kit.ts";
import { named } from "./lists.ts";
import { joins, rolesIn } from "./role-kit.ts";
import "./proof.ts";
import { STEPS, stepsIn } from "./steps.ts";

let server: Awaited<ReturnType<typeof kurowireServer>>;
let w: World;
const { here, save, remove, putBack } = rolesIn(() => w);
const { runs, refusal, boss } = stepsIn(() => w);

type Library = Awaited<ReturnType<typeof libraryFor>>;
async function libraryFor(ctx: Root) {
	const { list } = await ctx.get(ThingsList, { workspace: w.pi, kind: LibraryKind.name, from: "here" });
	const { rows } = await until(list, (there) => there.rows.length === 1, within("the library", ctx));
	const library = await ctx.get(LibraryKind.contract, { workspace: w.pi, thing: sure(rows[0]).thing as never });
	return { read: sure(withTicks(library, "read")), edit: sure(withTicks(library, "edit")) };
}
const inLibrary = <T>(fn: (library: Library, ctx: Root) => Promise<T>, link = w.link) =>
	link.root(async (ctx) => fn(await libraryFor(ctx), ctx), context);
/** The protocols there are, once they are `done`. */
const protocols = (done: (them: readonly { readonly name: string }[]) => boolean = () => true) =>
	inLibrary(({ read }, ctx) => until(read.protocols, done, within("the protocols", ctx)));
const allOfThem = (what: "removeDefaults" | "bringDefaults", link = w.link) =>
	link.root(async (ctx) => (await ctx.get(Roles, { place: w.home }))[what]({}, ctx), context);
/** Default `name`, once it is `done`. */
const role = async (name: string, done: (role: SeenRole) => boolean = () => true) => {
	const isIt = (each: SeenRole) => each.at === "kurowire" && each.name === name && done(each);
	return sure((await here(({ roles }) => roles.some(isIt))).roles.find(isIt));
};

before(async () => {
	server = await kurowireServer();
});
beforeEach(async () => {
	w = await world(server.t);
});
afterEach(async () => {
	// They are every test's: as they come, for the next one.
	await allOfThem("bringDefaults");
	for (const { id, ...said } of ROLES) {
		await save(said, { id, to: "kurowire" });
	}
	await inLibrary(async ({ edit }, ctx) => {
		await edit.bringDefaults({}, ctx);
		for (const plan of PROTOCOLS) {
			await edit.putProtocol(plan, ctx);
		}
	});
	await w.close();
});
after(() => server?.close());

describe("a default role", () => {
	it("is changed for every project, and is Kurowire's again once it says the same", async () => {
		const { id, brief } = await role("Tester");
		await save({ name: "Tester", brief: "Break it, our way." }, { id, to: "kurowire" });
		const changed = await role("Tester", (each) => each.brief === "Break it, our way.");
		assert.equal(changed.by?.kind, "person");
		const inGlobal = (await here(() => true, { place: w.pi })).roles;
		assert.equal(named(inGlobal, "Tester").brief, "Break it, our way.");
		await assert.rejects(save({ name: "builder" }, { id, to: "kurowire" }), /a default named Builder already/u);
		await assert.rejects(
			save({ name: "Tester" }, { id, seen: 1 as never, to: "kurowire" }),
			/changed Tester meanwhile/u,
		);
		await save({ name: "Tester", brief }, { id, to: "kurowire" });
		assert.equal((await role("Tester", (each) => each.brief === brief)).past.length, 2);
	});
	it("is deleted and put back as any other, and whoever has it keeps it", async () => {
		await w.as(({ edit }, ctx) => edit.addAgent({ name: "Ann", role: "Writer" }, ctx));
		const { id, brief } = await role("Writer");
		await remove(id);
		await role("Writer", ({ gone }) => gone);
		assert.equal((await w.agent("Ann")).brief, brief);
		// A role nobody saved is that agent's own.
		await w.as(({ edit }, ctx) => edit.addAgent({ name: "Bob", role: "Writer" }, ctx));
		assert.deepEqual([(await w.agent("Bob")).role, (await w.agent("Bob")).brief], ["Writer", ""]);
		await putBack(id);
		await role("Writer", ({ gone }) => !gone);
	});
	it("goes with all of them at once and comes back with them, changed as it was", async () => {
		const { id } = await role("Tester");
		await save({ name: "Breaker", brief: "Ours." }, { id, to: "kurowire" });
		await save({ name: "Poet", brief: "Rhyme." });
		await allOfThem("removeDefaults");
		const { roles, away } = await here(
			(now) => now.away && now.roles.every(({ gone, at }) => gone || at !== "kurowire"),
		);
		assert.equal(away, true);
		assert.deepEqual(
			roles.filter(({ gone }) => !gone).map(({ name }) => name),
			["Poet"],
		);
		await allOfThem("bringDefaults");
		assert.equal((await role("Breaker", ({ gone }) => !gone)).brief, "Ours.");
		assert.equal((await here()).away, false);
	});
	it("is for who may change what is global: others read it, and don't hear of those that are gone", async () => {
		const mo = await joins(w, await person(server.t, { name: "Mo" }, context), "editor");
		const { id } = await role("Tester");
		for (const refused of [
			() => save({ name: "Tester" }, { id, to: "kurowire" }, { link: mo }),
			() => remove(id, { link: mo }),
			() => putBack(id, { link: mo }),
			() => allOfThem("removeDefaults", mo),
			() => allOfThem("bringDefaults", mo),
		]) {
			await assert.rejects(refused(), /takes Editor/u);
		}
		await remove(id);
		await role("Tester", ({ gone }) => gone);
		const seen = await here(({ roles }) => !roles.some(({ name }) => name === "Tester"), { link: mo });
		assert.equal(seen.away, false);
		// Of the protocols they are told which are left: they may not open the library.
		await inLibrary(({ edit }, ctx) => edit.removeProtocol({ id: "kurowire:bug" }, ctx));
		const left = await here(({ protocols: ids }) => ids.length < PROTOCOLS.length, { link: mo });
		assert.equal(left.protocols.includes("kurowire:bug"), false);
	});
	it("is changed and deleted by an operator its person asks, who has the way back", async () => {
		const id = await boss(STEPS);
		const did = (args: object) =>
			runs<{ from: string; did: string }>(id, `return grid.save_role(${JSON.stringify(args)});`);
		assert.deepEqual(await did({ role: "Tester", brief: "Harsher." }), {
			role: "Tester",
			from: "kurowire",
			did: "changed",
		});
		const changed = await role("Tester", ({ brief }) => brief === "Harsher.");
		assert.match(sure(changed.before).role.brief, /^Try to break/u);
		// Kept in the project, it is one of the project's beside the default.
		assert.deepEqual(await did({ role: "Writer", brief: "Ours.", keep: "project" }), {
			role: "Writer",
			from: "project",
			did: "copied",
		});
		assert.notEqual((await role("Writer")).brief, "Ours.");
		await runs(id, `return grid.delete_role({ role: "Tester" });`);
		await role("Tester", ({ gone }) => gone);
		await putBack(changed.id);
		assert.match((await role("Tester", ({ gone }) => !gone)).brief, /^Try to break/u);
	});
});

describe("a default protocol", () => {
	it("is renamed, saved over and deleted, and all of them at once, for every grid", async () => {
		const bug = sure((await protocols()).find(({ name }) => name === "Bug hunt"));
		await inLibrary(({ edit }, ctx) => edit.putProtocol({ ...bug, name: "Moth hunt", description: "Ours." }, ctx));
		await protocols((them) => them.some(({ name }) => name === "Moth hunt"));
		const ann = await w.add("Ann", ["ok"]);
		const saved = { name: "moth hunt", description: "One.", ids: [ann as string] };
		await assert.rejects(
			w.as(({ edit }, ctx) => edit.saveProtocol(saved, ctx)),
			/a protocol named moth hunt already/u,
		);
		await w.as(({ edit }, ctx) => edit.saveProtocol({ ...saved, replaces: bug.id }, ctx));
		const now = await protocols((each) => each.some(({ name }) => name === "moth hunt"));
		assert.equal(sure(now.find((each) => each.id === bug.id)).agents.length, 1);
		await w.as(({ edit }, ctx) => edit.saveProtocol({ name: "Mine", description: "", ids: [ann] }, ctx));
		await inLibrary(({ edit }, ctx) => edit.removeDefaults({}, ctx));
		assert.deepEqual(
			(await protocols(({ length }) => length === 1)).map(({ name }) => name),
			["Mine"],
		);
		await assert.rejects(
			w.as(({ edit }, ctx) => edit.applyProtocol({ protocol: "kurowire:bug" }, ctx)),
			/that protocol is gone\. There are: protocol-\S+ \(Mine\)/u,
		);
		const id = await boss(STEPS);
		assert.equal((await runs<unknown[]>(id, "return grid.protocols();")).length, 1);
		const crew = `{ name: "Mine", description: "Both.", agents: ["Ann", "Boss"]`;
		assert.match(await refusal(id, `return grid.save_protocol(${crew} });`), /named Mine already/u);
		await runs(id, `return grid.save_protocol(${crew}, replace: true });`);
		assert.equal(sure((await protocols((each) => sure(each[0]).name === "Mine"))[0]).agents.length, 2);
		await inLibrary(({ edit }, ctx) => edit.bringDefaults({}, ctx));
		const back = await protocols(({ length }) => length > 1);
		assert.ok(back.some(({ name }) => name === "moth hunt"));
		await inLibrary(({ edit }, ctx) =>
			edit.removeProtocol({ id: sure(back.find(({ name }) => name === "Mine")).id }, ctx),
		);
	});
});

describe("the role new agents start with", () => {
	const first = async (place = w.home) => firstOf((await here(() => true, { place })).roles)?.name;
	it("is one of a project and one for every project, the project's first, and another takes its place", async () => {
		assert.equal(await first(), undefined);
		await save({ name: "Judge", brief: "Fair." }, { to: "global", first: true });
		assert.deepEqual([await first(), await first(w.pi)], ["Judge", "Judge"]);
		const poet = await save({ name: "Poet", brief: "Rhyme." }, { first: true });
		assert.deepEqual([await first(), await first(w.pi)], ["Poet", "Judge"]);
		// A default is every project's, as a global one is: there is one of them all.
		const tester = await role("Tester");
		await save({ name: "Tester", brief: tester.brief }, { id: tester.id, to: "kurowire", first: true });
		assert.equal(await first(w.pi), "Tester");
		assert.equal((await here()).roles.filter((each) => each.first).length, 2);
		// It stays with a role under another name, and is gone with it until that is back.
		await save({ name: "Bard", brief: "Rhyme." }, { id: poet });
		assert.equal(await first(), "Bard");
		await remove(poet);
		assert.equal(await first(), "Tester");
		await putBack(poet);
		assert.equal(await first(), "Bard");
		await save({ name: "Bard", brief: "Rhyme." }, { id: poet, first: false });
		await allOfThem("removeDefaults");
		assert.equal(await first(), undefined);
		await allOfThem("bringDefaults");
		assert.equal(await first(), "Tester");
		await save({ name: "Tester", brief: tester.brief }, { id: tester.id, to: "kurowire", first: false });
		await remove((await here()).roles.find(({ name }) => name === "Judge")?.id ?? "", { place: w.pi });
	});
	it("is told to an operator, which marks one if its person asks, and spawns by the role it names", async () => {
		const id = await boss(STEPS);
		await runs(id, `return grid.save_role({ role: "Poet", brief: "Rhyme.", first: true });`);
		assert.equal(await first(), "Poet");
		const told = await runs<{ name: string; first: boolean }[]>(id, "return grid.roles();");
		assert.deepEqual(
			told.filter((each) => each.first).map(({ name }) => name),
			["Poet"],
		);
		await runs(id, `return tools.spawn_agent({ name: "Ann", role: "Counter" });`);
		assert.deepEqual([(await w.agent("Ann")).role, (await w.agent("Ann")).brief], ["Counter", ""]);
		// Moved, it is what they start with there.
		await runs(id, `return grid.save_role({ role: "Poet", keep: "global" });`);
		assert.equal(await first(w.pi), "Poet");
		await remove((await here()).roles.find(({ name }) => name === "Poet")?.id ?? "", { place: w.pi });
	});
});

describe("what a later version of Kurowire brings", () => {
	const row = (id: string, more: Partial<DefaultRow> = {}): DefaultRow => ({
		...{ id, kind: "role", saved: 1 as DefaultRow["saved"], gone: false, role: null, protocol: null },
		...{ by: null, before: null, past: [] },
		...more,
	});
	const names = (rows: readonly DefaultRow[]) =>
		defaultsOf("role", rows).all.flatMap(({ one, row: is }) => (is?.gone === true ? [] : [one.name]));
	it("is there for who deleted some, and not for who deleted all", () => {
		const [first, ...others] = ROLES;
		assert.deepEqual(names(others.map(({ id }) => row(id, { gone: true }))), [sure(first).name]);
		// The first one is new since: nothing was stored of it.
		const gone = [...others.map(({ id }) => row(id, { gone: true })), row(allOf("role"), { gone: true })];
		assert.deepEqual(names(gone), []);
		assert.equal(defaultsOf("role", gone).away, true);
		// The protocols are another matter.
		assert.equal(protocolsWith(gone, []).length, PROTOCOLS.length);
	});
	it("reaches those nobody changed, and leaves those somebody did, though it has them no more", () => {
		const mine = { id: "kurowire:builder", name: "Mason", brief: "Ours.", operator: false };
		const old = { id: "kurowire:former", name: "Former", brief: "Kept.", operator: false };
		const now = names([
			row(mine.id, { role: mine }),
			row("kurowire:lead"),
			row(old.id, { role: old }),
			row("kurowire:x"),
		]);
		assert.ok(now.includes("Mason") && !now.includes("Builder") && now.includes("Lead"));
		assert.deepEqual([now.at(-1), now.length], ["Former", ROLES.length + 1]);
	});
});
