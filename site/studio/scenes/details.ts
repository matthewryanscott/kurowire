// Pictures without a film, each of one thing close by: the sectors with one that is merged, a plan, a group of notes, a file.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Tint } from "../../../shapes.ts";
import { run } from "../../../test/kit.ts";
import { later } from "../film.ts";
import {
	type Act,
	assign,
	awake,
	card,
	edits,
	key,
	look,
	many,
	plans,
	prompt,
	put,
	rail,
	report,
	type Stage,
	says,
	see,
	sh,
	ticks,
	uplink,
} from "../kit.ts";
import { COMMITS } from "./login.ts";

const PLAN = `# The seat map

2,304 seats in six blocks. It has to work on a phone, in the dark, with one thumb.

## What it does

- A press holds a seat for ten minutes
- A second press lets it go
- What somebody else holds is grey, and says so

## How a seat is held

| Step | Where | If it fails |
| --- | --- | --- |
| Hold | \`src/seats/hold.js\` | The seat turns grey |
| Pay | \`src/checkout.js\` | It is free again |

## Open

- [x] Six blocks, drawn from one file
- [x] Hold a seat
- [ ] Two people press at the same time
`;

const commit = async (folder: string, files: readonly (readonly [path: string, text: string, message: string])[]) => {
	for (const [path, text, message] of files) {
		await mkdir(dirname(join(folder, path)), { recursive: true });
		await writeFile(join(folder, path), text);
		await run(folder, "git", "add", "-A");
		await run(folder, "git", "commit", "-qm", message);
	}
};

/** Every line of the cards is written, and nothing says that somebody points at it. */
const rests = async ({ film }: Stage, ms = 1600) => {
	await film.move({ x: 1180, y: 700 }, 60);
	await film.hideCursor();
	await later(ms);
};

/** Nothing is selected or written in any more. */
const letsGo = async (stage: Stage) => {
	await key(stage, "Escape", "Escape", 0, 27);
	await rests(stage);
};

export const DETAILS: Readonly<Record<string, Act>> = {
	/** The sectors of a project: one is merged, one waits to be, two are at it. */
	async board(stage) {
		const { film, w } = stage;
		const names = ["Passwordless login", "Search", "Reviews", "Gift cards"];
		const [login, search, reviews, gifts] = await edits(stage, async (edit, ctx) => [
			await edit.openSector({ name: names[0] as string }, ctx),
			await edit.openSector({ name: names[1] as string }, ctx),
			await edit.openSector({ name: names[2] as string }, ctx),
			await edit.openSector({ name: names[3] as string }, ctx),
		]);
		if (login === undefined || search === undefined || reviews === undefined || gifts === undefined) {
			throw new Error("a sector is missing");
		}
		await commit(login.folder, COMMITS);
		await edits(stage, (edit, ctx) => edit.mergeSector({ id: login.id, message: "Merge passwordless login" }, ctx));
		await commit(search.folder, [["src/search.js", "export const search = {};\n", "Add search"]]);
		const place = { role: "Builder", x: 0, y: 0 };
		await put(stage, "Kaito", ["Merged. Links work once."], { ...place, sector: login.id });
		const juno = await put(
			stage,
			"Juno",
			[
				plans("Build search", "Run the tests", "Commit it"),
				sh("npm test -- search:0.4"),
				report("Tests pass", "review"),
				"Search finds products as you type. Committed, tests pass.",
			],
			{ ...place, sector: search.id },
		);
		const orin = await put(
			stage,
			"Orin",
			[
				plans("Draw the stars", "Only verified buyers", "Sort by date", "Run the tests", "Commit it"),
				sh("npm test -- stars:0.4"),
				ticks(3),
				sh(`echo "export const reviews = {};" > src/reviews.js && npm test -- reviews:300`),
			],
			{ ...place, sector: reviews.id },
		);
		const dex = await put(
			stage,
			"Dex",
			[
				plans("Sell a card", "Pay with one", "Run the tests", "Commit it"),
				sh("npm test -- cards:0.4"),
				ticks(1),
				sh("npm test -- gift:300"),
			],
			{ ...place, sector: gifts.id },
		);
		const nova = await put(
			stage,
			"Nova",
			[
				assign(
					[
						{ to: "Juno", title: "Search", details: "Build it. Commit when the tests pass." },
						{ to: "Orin", title: "Reviews", details: "Build them. Commit when the tests pass." },
						{ to: "Dex", title: "Gift cards", details: "Build them. Commit when the tests pass." },
					],
					true,
				),
				"Passwordless login is merged. Search, reviews and gift cards each have a sector and a builder. None of them touches another's files.",
				"All three are ready to merge.",
			],
			{ role: "Operator", operator: true, x: 0, y: 0, w: 440, h: 420 },
		);
		await uplink(stage, [nova, juno], [nova, orin], [nova, dex]);
		await awake(stage);
		await prompt(w, nova, "Login is merged. Build search, reviews and gift cards. In parallel.");
		await says(juno, "tests pass", w);
		await rail(stage, false);
		await look(stage, -310, -110, 0.95);
		await see(stage, `${many('li[data-kurowire-mark="merged"]')} === 1 && ${many("[data-kurowire-steps]")} >= 2`);
		await rests(stage);
		await film.still("still-sectors");
	},

	/** A plan, open on the card of who is at it. */
	async plan(stage) {
		const { film, w } = stage;
		const kaito = await put(
			stage,
			"Kaito",
			[
				plans(
					"Write the endpoint",
					"Test links that are late or used",
					"Bind a link to the browser",
					"Have Iris review it",
					"Commit it",
				),
				sh("npm test -- links:0.4"),
				ticks(2),
				sh("npm test -- browser:300"),
			],
			{ role: "Builder", x: 0, y: 0, w: 440, h: 470 },
		);
		const iris = await put(stage, "Iris", ["Ready when you are."], {
			role: "Reviewer",
			x: 540,
			y: 0,
			w: 380,
			h: 300,
		});
		await uplink(stage, [kaito, iris]);
		await awake(stage);
		await prompt(w, kaito, "Build the magic links for the login.");
		await look(stage, -130, -90, 1.12);
		const plan = `${card("Kaito")} [data-kurowire-plan]`;
		await see(stage, `document.querySelector('${plan}')?.textContent.includes("2 of 5")`);
		await film.click(`${plan} button`, 200);
		await letsGo(stage);
		await film.still("still-plan");
	},

	/** Notes on one card, with tints, and one that stands by itself. */
	async group(stage) {
		const { film } = stage;
		const add = async (name: string, lines: string, tint?: Tint) => {
			const { id } = await edits(stage, (edit, ctx) => edit.addNote({ name, text: `# ${name}\n\n${lines}\n` }, ctx));
			if (tint !== undefined) {
				await edits(stage, (edit, ctx) => edit.tint({ of: [{ id, tint }] }, ctx));
			}
			return id;
		};
		const notes = [
			await add(
				"Opening day",
				"The doors open at 19:00, the shop two weeks before.\n\n- 2,304 seats in six blocks\n- Four seats for each buyer\n- Nobody pays twice\n\n1. Rehearse with 40,000 buyers\n2. Ship\n3. Watch the first hour",
				"yellow",
			),
			await add("Roadmap", "1. Seat map\n2. Checkout\n3. Refunds", "teal"),
			await add("Refunds", "- One press, the whole order", "violet"),
			await add("Prices", "- Three, by block"),
		];
		const ideas = await add(
			"Ideas",
			"- A waitlist for nights that are sold out\n- Choose seats together\n- Tickets as a present",
			"pink",
		);
		const { id: group } = await edits(stage, (edit, ctx) => edit.groupNotes({ notes, name: "Opening day" }, ctx));
		await edits(stage, (edit, ctx) =>
			edit.place(
				{
					boxes: [
						{ id: group, x: 0, y: 0, w: 660, h: 400 },
						{ id: ideas, x: 720, y: 0, w: 360, h: 260 },
					],
				},
				ctx,
			),
		);
		await look(stage, -60, -110, 1.05, "core", "[data-kurowire-group]");
		await rests(stage);
		await film.still("still-group");
	},

	/** A file an agent named, open over the grid. */
	async file(stage) {
		const { film, w } = stage;
		await mkdir(join(w.folder, "docs"), { recursive: true });
		await writeFile(join(w.folder, "docs/seat-map.md"), PLAN);
		const kaito = await put(
			stage,
			"Kaito",
			[
				"The plan for the seat map is in `docs/seat-map.md`. One thing is open: two people who press at the same time.",
			],
			{ role: "Builder", x: 0, y: 0, w: 420, h: 440 },
		);
		const iris = await put(stage, "Iris", ["Ready when you are."], {
			role: "Reviewer",
			x: 560,
			y: 0,
			w: 420,
			h: 440,
		});
		await uplink(stage, [kaito, iris]);
		await prompt(w, kaito, "Write down how the seat map works.");
		await says(kaito, "One thing is open", w);
		await look(stage, -120, -100, 1);
		// What one presses in a conversation is there once somebody is with it.
		await stage.page.browser.click(`${card("Kaito")} [data-composer-field]`);
		const chip = `[...document.querySelectorAll('${card("Kaito")} [data-mention-open]')].find((each) => each.textContent.includes("seat-map"))`;
		await see(stage, chip);
		await stage.page.browser.evaluate(`${chip}.click()`);
		await see(stage, `document.querySelector('[data-kurowire-dialog="shown"] h1')?.textContent.includes("seat map")`);
		await stage.page.browser.evaluate("document.activeElement.blur()");
		await rests(stage);
		await film.still("still-file");
	},
};
