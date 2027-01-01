import assert from "node:assert/strict";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, type ThingId, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { boardOf, edit as editBoard } from "../store.ts";
import { sure } from "../sure.ts";
import { desk } from "./desk.ts";
import { card, dialog, text } from "./elements.ts";
import { noErrors } from "./hands.ts";
import { View } from "./view/contract.ts";

it("pins a View preview, opens the full page and drops the preview on revocation", {
	skip: BROWSER_SKIP,
}, async (t) => {
	const folder = await mkdtemp(join(tmpdir(), "kurowire-view-"));
	t.after(() => rm(folder, { recursive: true, force: true }));
	await cp(new URL("./view/", import.meta.url), folder, { recursive: true });
	await writeFile(
		join(folder, "plugin.json"),
		JSON.stringify({
			name: "matthewryanscott.databases",
			title: "Test Views",
			description: "Test Views",
			version: "1.0.0",
		}),
	);
	const { h, w, close } = await desk({ more: [folder], inProject: true });
	t.after(close);
	const { thing } = await w.asServer(async (ctx) =>
		makeThing(
			await ctx.get(Things, {}),
			View,
			{ workspace: w.home, by: { kind: "person", person: w.owner.person }, name: "Orders", input: {} },
			ctx,
		),
	);
	await h.click("[data-kurowire-more]");
	await h.choose("Add something already here");
	await h.write("Orders");
	await h.click(text(`${dialog("existing")} button`, "Orders"));
	const [pin] = await w.settled("pins", ([one]) => one?.thing === thing);
	const stored = await w.asServer(async (ctx) => (await boardOf(w.grid, ctx)).board.pins);
	assert.equal(stored[0]?.name, "View");
	assert.equal(JSON.stringify(stored).includes("Six items"), false);
	const preview = '[data-test-result="preview"]';
	await h.says(preview, "Six items");
	await h.says(card("Orders"), "People only");
	await assert.rejects(
		w.as(({ edit }, ctx) => edit.setScope({ id: sure(pin).id, scope: "global" }, ctx)),
		/keep the View/u,
	);
	await assert.rejects(
		w.as(({ edit }, ctx) => edit.deleteNotes({ ids: [sure(pin).id], everywhere: true }, ctx)),
		/Take the View off/u,
	);
	await assert.rejects(
		w.as(({ edit }, ctx) =>
			edit.pin({ thing, kind: BoardKind.name, name: "Orders", sector: "core", w: 420, h: 360 }, ctx),
		),
		/does not match/u,
	);
	await h.menuOn(`${card("Orders")} header strong`);
	await h.choose("Go to it");
	await h.there('[data-test-result="full"]');
	await h.js("history.back()");
	await h.there(preview);
	await w.link.root(async (ctx) => {
		const place = sure(withTicks(await ctx.get(Workspace, { workspace: w.home }), "share"));
		await place.setRole({ party: { kind: "person", person: h.page.as.person }, thing, role: "none" }, ctx);
	}, context);
	await h.there(`${card("View unavailable")} [data-things-not-available]`);
	assert.equal(await h.js('document.body.textContent.includes("Six items")'), false);
	await noErrors(h);
});

it("keeps a removable card without its View plugin", { skip: BROWSER_SKIP }, async (t) => {
	const { h, w, close } = await desk();
	t.after(close);
	const pin = {
		id: "pin-lost",
		thing: "01a2a8db-44e2-71e9-8ac6-64d6eb815ebb" as ThingId,
		kind: View.name,
		name: "Former name",
		sector: "core",
		x: 0,
		y: 0,
		w: 420,
		h: 360,
		scope: "grid" as const,
		grows: false,
	};
	await w.asServer((ctx) => editBoard(w.grid, (board) => ({ ...board, pins: [pin] }), ctx));
	await h.there(`${card("View unavailable")} [data-things-not-available]`);
	await h.menuOn(`${card("View unavailable")} header strong`);
	await h.choose("Take off the grid");
	await h.agree("remove");
	await w.settled("pins", (all) => all.length === 0);
	await noErrors(h);
});
