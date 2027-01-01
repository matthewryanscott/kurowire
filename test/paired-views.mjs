// Runs only through check-views.ts. The public contract is optional, so this test resolves it at run time.
import assert from "node:assert/strict";
import { test as it } from "node:test";
import { pathToFileURL } from "node:url";
import { BACKGROUND_CONTEXT as context, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { desk } from "./desk.ts";
import { card, dialog, text } from "./elements.ts";
import { noErrors } from "./hands.ts";
import { stepsIn } from "./steps.ts";

const { Database, View } = await import(pathToFileURL(process.env.VIEW_CONTRACT).href);
const name = "Parts on hand";
const preview = card(name);
const args = (revision, body) => ({ revision, body: JSON.stringify(body) });

async function makePair(w, engine) {
	const workspace = w.home;
	const by = { kind: "person", person: w.owner.person };
	const make = (kind, title, input) =>
		w.asServer(async (ctx) => makeThing(await ctx.get(Things, {}), kind, { workspace, by, name: title, input }, ctx));
	const { thing: database } = await make(Database, "Inventory", { engine, template: "modules" });
	const manage = (fn) =>
		w.t.host.root(async (ctx) => fn(await ctx.get(Database.contract, { workspace, thing: database }), ctx), context, {
			principal: w.owner,
		});
	const query = await manage(async (ref, ctx) => {
		await ref.edit(args(0, { op: "initialize" }), ctx);
		const {
			queries: [{ id }],
		} = JSON.parse(ref.snapshot.value);
		return id;
	});
	const { thing } = await make(View, name, { database, query });
	return { database, thing, manage, query };
}

async function checkApproval({ h, w }, { manage, thing, database, query }) {
	const { asAgent, boss } = stepsIn(() => w);
	const session = await boss();
	const [pin] = await w.settled("pins");
	await w.as(({ edit }, ctx) => edit.link({ a: session, b: pin.id }, ctx));
	const { notes, uplinks } = await asAgent(session, (grid, ctx) => grid.overview({}, ctx));
	assert.deepEqual(notes, []);
	assert.deepEqual(uplinks, []);
	await assert.rejects(
		asAgent(session, (grid, ctx) => grid.showThing({ thing, sector: "core" }, ctx)),
		/nothing by that id|View is not available/u,
	);
	await manage(async (ref, owner) => {
		const decide = (revision, body) => ref.decide(args(revision, body), owner);
		await w.t.host.root(
			async (ctx) => {
				const agent = await ctx.get(Database.contract, { workspace: session, thing: database });
				assert.equal(agent.inspect, undefined);
				const grants = async () => {
					const { grants: given } = JSON.parse(await agent.assigned({}, ctx));
					return given;
				};
				assert.deepEqual(await grants(), []);
				await assert.rejects(agent.run({ grant: query }, ctx));
				await decide(1, { op: "grant", session, query });
				const [{ id: grant }] = await grants();
				const rows = async () => {
					const { rows: found } = JSON.parse(await agent.run({ grant }, ctx));
					return found;
				};
				const count = (await rows()).length;
				const id = await agent.request(args(2, { op: "insert", table: "modules", values: { name: "Kit" } }), ctx);
				assert.equal((await rows()).length, count);
				const approval = { op: "approve", session, id };
				await decide(2, approval);
				await assert.rejects(decide(3, approval));
				assert.equal((await rows()).length, count + 1);
				await h.says(preview, "Kit");
				await decide(3, { op: "revoke", id: grant });
				await assert.rejects(agent.run({ grant }, ctx));
			},
			context,
			{ principal: { kind: "worker", session } },
		);
	});
}

for (const engine of ["sqlite", "duckdb"]) {
	it(`${engine}: pin, open, revoke access, approve a change and remove the query`, async () => {
		const d = await desk({ more: [process.env.VIEW_PLUGIN], inProject: true });
		const { h, w, close } = d;
		try {
			const pair = await makePair(w, engine);
			const { database, thing, query, manage } = pair;
			await h.click("[data-kurowire-more]");
			await h.choose("Add something already here");
			await h.write(name);
			await h.click(text(`${dialog("existing")} button`, name));
			await w.settled("pins", ([one]) => one?.thing === thing);
			await h.says(preview, "Wavetable");
			await h.click(text(`${preview} button`, "Open full View"));
			await h.gone(preview);
			await h.says("body", "Open Database");
			await h.says("body", "Wavetable");
			await h.js("history.back()");
			await h.says(preview, "Wavetable");
			const role = (target, access) =>
				w.link.root(async (ctx) => {
					const place = withTicks(await ctx.get(Workspace, { workspace: w.home }), "share");
					await place.setRole(
						{ party: { kind: "person", person: h.page.as.person }, thing: target, role: access },
						ctx,
					);
				}, context);
			const noRows = () => h.see('!document.body.textContent.includes("Wavetable")');
			await role(database, "none");
			await h.says(preview, "Database unavailable");
			await noRows();
			await role(database, "viewer");
			await h.says(preview, "Wavetable");
			await role(thing, "none");
			await h.there(`${card("View unavailable")} [data-things-not-available]`);
			await noRows();
			await role(thing, "viewer");
			await h.says(preview, "Wavetable");
			await checkApproval(d, pair);
			await manage(async (ref, ctx) => {
				for (const [revision, part] of [
					[4, "Amp"],
					[5, "Filter"],
				]) {
					await ref.edit(args(revision, { op: "insert", table: "modules", values: { name: part } }), ctx);
				}
			});
			await h.says(preview, "of 6");
			assert.equal(await h.js(`document.querySelectorAll('${preview} tbody tr').length`), 5);
			await manage((ref, ctx) => ref.edit(args(6, { op: "forget", id: query }), ctx));
			await h.says(preview, "Query unavailable");
			await noRows();
			await noErrors(h);
		} finally {
			await close();
		}
	});
}
