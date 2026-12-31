// What a note begins with: as words, and as the server tells it of a real document. No page.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type ThingId, until, withTicks } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { blocksOf, firstOf, runOn } from "../starts/blocks.ts";
import { NoteStart } from "../starts/contract.ts";
import { wordsOf } from "../starts/held.ts";
import { fillingOf } from "../starts/setting.ts";
import { NO_WORDS, startOf } from "../starts/words.ts";
import { sure } from "../sure.ts";
import { kurowireServer, type World, world } from "./kit.ts";
import "./proof.ts";

describe("what a text begins with", () => {
	it("is its own Markdown, without what isn't shown from afar", () => {
		assert.equal(startOf("# Roadmap\n\nFirst the **map**.\n"), "# Roadmap\n\nFirst the **map**.");
		const hidden = [
			"---\ntitle: Boats\n---\n",
			"<!-- Version 1.0.0 -->\n",
			"```ts\nexport const boats = 3;\n```\n",
			"| Pier | Boats |\n| --- | ---: |\n| North | 3 |\n",
			"![The pier](https://example.com/pier.png)\n",
		];
		for (const one of hidden) {
			assert.equal(startOf(`${one}\nThe boats.`), "The boats.", one);
		}
		// A table alone is no empty note.
		assert.deepEqual([startOf("```sh\nnever closed"), startOf("| A |"), startOf(" \n")], [NO_WORDS, NO_WORDS, ""]);
	});
	it("ends with a whole line, or with a whole word where it has only one", () => {
		const lines = startOf("One more boat.\n".repeat(50_000));
		assert.ok(lines.length <= 2400 && lines.endsWith("\nOne more boat."), lines.slice(-40));
		const words = startOf("Again and again. ".repeat(50_000));
		assert.ok(words.length <= 2401 && words.endsWith("…") && !words.endsWith(" …"), words.slice(-40));
		assert.ok(startOf("One more boat. ".repeat(90), 300).length <= 301);
	});
});

describe("the blocks of a text", () => {
	/** Each as `kind: words`, what is bright in it in `[]` and what is bold in `*`. */
	const said = (markdown: string, name = "") =>
		blocksOf(markdown, name).map(({ kind, number = "", depth, pieces }) => {
			const words = pieces.map(
				({ words: each, how }) => ({ plain: each, strong: `*${each}*`, first: `[${each}]` })[how],
			);
			return `${"  ".repeat(depth)}${kind}${number}: ${words.join("")}`;
		});
	it("are its headings, paragraphs, entries, tasks and quotes, each by itself", () => {
		const text =
			"Boats leave from here.\n\n## Piers\n- North\n  - The old one\n- [x] Lamps\n- [ ] Ropes\n\n3. Dusk\n4. Dawn\n\n> Never late.";
		assert.deepEqual(said(text), [
			"text: [Boats leave from here.]",
			"heading: Piers",
			"entry: North",
			"  entry: The old one",
			"done: Lamps",
			"open: Ropes",
			"entry3: Dusk",
			"entry4: Dawn",
			"quote: Never late.",
		]);
	});
	it("leave out a first heading that says the name again, and no other", () => {
		assert.deepEqual(said("# The Roadmap!\n\n# Roadmap\n", "The roadmap"), ["heading: Roadmap"]);
		assert.deepEqual(said("# Protocols\n", "Protocols: what research says"), []);
		assert.deepEqual(said("# Boats\n", "Piers"), ["heading: Boats"]);
	});
	it("have the first sentence of the first paragraph stand out, with the next where it says too little", () => {
		const [first] = said("Boats leave from the northern pier. Then they come back.");
		assert.equal(first, "text: [Boats leave from the northern pier.] Then they come back.");
		const [date] = said("31 December. From the pier, the whole fleet. Then back.");
		assert.equal(date, "text: [31 December. From the pier, the whole fleet.] Then back.");
		const [bold] = said("**Boats leave** from the northern pier, says he. **Lamps** burn.");
		assert.equal(bold, "text: [Boats leave][ from the northern pier, says he.] *Lamps* burn.");
	});
	it("have words stand out where no sentence ends for long: up to a comma, or else some of them", () => {
		const [breath] = said(`The last boat leaves at twenty to twelve, ${"and nobody waits for it ".repeat(12)}`);
		assert.match(breath ?? "", /^text: \[The last boat leaves at twenty to twelve,\] and/u);
		const [none] = said("and nobody waits for it ".repeat(12));
		const bright = /\[(?<words>[^\]]+)\]/u.exec(none ?? "")?.groups?.words ?? "";
		assert.ok(bright.length > 60 && bright.length <= 90 && / (?:and|nobody|waits|for|it)$/u.test(bright), bright);
	});
	it("have bold words stand out as long as they are few", () => {
		const [, few, many] = said(
			`Boats leave.\n\n**Not here:** they stay.\n\n**${"All of it is loud, so nothing is. ".repeat(3).trim()}**`,
		);
		assert.equal(few, "text: *Not here:* they stay.");
		assert.ok(!many?.includes("*"), many);
	});
	it("are a few of a long text, and none of an empty one", () => {
		assert.equal(blocksOf("- One more boat\n".repeat(200)).length, 14);
		assert.deepEqual(blocksOf(""), []);
	});
	it("give a row its line: words of the first paragraph, else of a list, never a heading", () => {
		const line = (markdown: string) => firstOf(blocksOf(markdown));
		assert.equal(line("# Before you start\n\nHave a **boat**. And a pier."), "Have a boat. And a pier.");
		assert.equal(line("# Before you start\n\n- [ ] Have a boat"), "Have a boat");
		assert.equal(line("# Before you start"), "");
	});
	it("run on as one for a few lines", () => {
		const [all, ...more] = runOn(blocksOf("Boats leave.\n\n- North\n- South"));
		assert.deepEqual([all?.pieces, more], [[{ words: "Boats leave. North South", how: "plain" }], []]);
		assert.deepEqual(runOn([]), []);
	});
	it("are as many on a card as fill it: one that goes on goes on to its end", () => {
		const many = blocksOf("One more boat leaves from here.\n\n".repeat(12));
		assert.deepEqual(
			[2, 6, 60].map((high) => fillingOf(many, { wide: 20, high })),
			[2, 4, 12],
		);
		assert.ok(fillingOf(many, { wide: 8, high: 6 }) < fillingOf(many, { wide: 20, high: 6 }));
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
			assert.equal(await until(start.words, (now) => now !== null, root), "# Roadmap\nFirst the map.");
			const text = sure(withTicks(await root.get(DocumentKind.contract, at(thing) as never), "write"));
			for (const line of ["First the film.", "First a walk."]) {
				await text.writeText({ markdown: `# Roadmap\n${line}` }, root);
				const said = await until(start.words, (now) => now?.endsWith(line) === true, root);
				assert.match(said ?? "", /^# Roadmap\n+First [a-z ]+\.$/u);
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
