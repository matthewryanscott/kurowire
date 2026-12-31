// What a note begins with: as words, and as the server tells it of a real document. No page.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type ThingId, until, withTicks } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { NoteStart } from "../starts/contract.ts";
import { wordsOf } from "../starts/held.ts";
import { startOf } from "../starts/words.ts";
import { sure } from "../sure.ts";
import { kurowireServer, type World, world } from "./kit.ts";
import "./proof.ts";

describe("what a text begins with", () => {
	const says = (markdown: string, words: string) => assert.equal(startOf(markdown).replaceAll("\u00A0", " "), words);
	it("is its words without the signs, and without the title: that is the note's name", () => {
		says("# Roadmap\n\nFirst the **map**, then [the rest](https://x.y).", "First the map, then the rest.");
		says("\n# Roadmap\n", "Roadmap");
		says("## Now\nThe map\n## Later\nThe rest", "Now · The map Later · The rest");
		says("", "");
	});
	it("has the entries of a list apart, and says which are done", () => {
		says("# To do\n- [x] Draw it\n- [ ] Cut it\n1. Colour it", "✓ Draw it · ☐ Cut it · Colour it");
		says("Buy:\n* milk\n* bread\n\nThen come home.", "Buy: · milk · bread · Then come home.");
	});
	it("has no line begin with a dot, or end with the box of a task", () => {
		assert.equal(startOf("- [ ] Draw it\n- [x] Cut it"), "☐\u00A0Draw it\u00A0· ✓\u00A0Cut it");
	});
	it("has a table's cells apart, and leaves out code", () => {
		says("| Who | What |\n| --- | :---: |\n| Ann | the parser |", "Who · What · Ann · the parser");
		says("Run this:\n```sh\nnpm test\n```\nand look.", "Run this: and look.");
	});
	it("ends after a few lines, with a whole word, however long the text is", () => {
		const long = startOf("Again and again. ".repeat(50_000));
		assert.ok(long.length <= 701 && long.endsWith("…") && !long.endsWith(" …"), long);
	});
});

describe("what a card says of it", () => {
	const ready = (words: string | null) => ({ kind: "ready", held: { data: { words } } }) as never;
	it("is what it said last until that is known anew", () => {
		const said = [{ kind: "loading" } as const, ready(null), ready("New."), ready("")].map((hold) =>
			wordsOf(hold, "Old."),
		);
		assert.deepEqual(said, ["Old.", "Old.", "New.", ""]);
	});
	it("is nothing once one may not read the note any more", () => {
		assert.equal(wordsOf({ kind: "unavailable", why: undefined }, "Old."), undefined);
		assert.equal(wordsOf({ kind: "failed", error: "gone" }, "Old."), undefined);
	});
});

describe("what a note begins with", () => {
	let server: Awaited<ReturnType<typeof kurowireServer>>;
	let w: World;
	before(async () => {
		server = await kurowireServer();
		w = await world(server.t);
	});
	after(async () => {
		await w?.close();
		await server?.close();
	});
	const add = async (name: string, text: string) =>
		(await w.as(({ edit }, ctx) => edit.addNote({ name, text, scope: "grid" }, ctx))).thing;
	const at = (thing: ThingId) => ({ workspace: w.home, thing });
	const asOwner = async <T>(fn: Parameters<Awaited<ReturnType<World["t"]["client"]>>["root"]>[0]) =>
		(await (await server.t.client(w.owner, context)).root(fn, context)) as T;

	it("is told to who has it in sight, and anew as somebody writes in it", async () => {
		const thing = await add("Roadmap", "# Roadmap\nFirst the map.");
		await asOwner(async (root) => {
			const start = await root.get(NoteStart, at(thing));
			assert.equal(await until(start.words, (now) => now !== null, root), "First the map.");
			const text = sure(withTicks(await root.get(DocumentKind.contract, at(thing) as never), "write"));
			for (const line of ["First the film.", "First a walk."]) {
				await text.writeText({ markdown: `# Roadmap\n${line}` }, root);
				assert.equal(await until(start.words, (now) => now === line, root), line);
			}
		});
	});
	it("is for nobody who may not read the note", async () => {
		const thing = await add("Secret", "The word is porcupine.");
		const stranger = await server.t.client(await person(server.t, { name: "Stranger" }, context), context);
		await assert.rejects(
			stranger.root(
				async (root) => until((await root.get(NoteStart, at(thing))).words, (now) => now !== null, root),
				context,
			),
			/isn't given to you/u,
		);
	});
	it("ends with the note, and nothing goes wrong by that", async () => {
		const thing = await add("Short", "Soon gone.");
		const pins = await w.settled("pins", (all) => all.some((each) => each.thing === thing));
		const { id } = sure(pins.find((each) => each.thing === thing));
		await asOwner(async (root) => {
			const start = await root.get(NoteStart, at(thing));
			await until(start.words, (now) => now === "Soon gone.", root);
			await w.as(({ edit }, ctx) => edit.deleteNotes({ ids: [id], everywhere: true }, ctx));
			const state = await until(start.state, ({ kind }) => kind !== "live", root);
			assert.deepEqual([state.kind, "cause" in state && state.cause.kind], ["failed", "denied"]);
		});
	});
});
