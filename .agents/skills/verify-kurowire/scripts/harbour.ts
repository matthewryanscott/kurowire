// A small harbour's grid with one of each there is to see: somebody who leads, works by a plan, asks, failed, is done with code
// to read, and left something running; a cell, notes, one of them tinted, two on one card, and a sector where nobody is yet.

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inTurn } from "../../../../lists.ts";
import { call, run, type World } from "../../../../test/kit.ts";

const says = (args: object) => call("report_status", args as never);
const sh = (command: string) => call("bash", { command });
/** Not to be read as a call: its run fails. */
const BROKEN = call("bash", {}).slice(0, -1);

const STEPS = [
	"Find where the day changes",
	"Work it out in one place",
	"Have every page ask that place",
	"Run all tests",
	"Say what changed",
];
const ASKS = call("ask_person", {
	about: "How a late boat looks",
	questions: [
		{
			question: "How should a late boat look?",
			because: "The list of departures and the large clock both show it.",
			choices: ["Amber, with the minutes", "Red, the old time struck through", "Only the new time"],
			suggested: ["Amber, with the minutes"],
		},
		{
			question: "What goes on the front page?",
			choices: ["The clock", "The tides", "The next three boats"],
			suggested: ["The clock"],
			several: true,
		},
	],
} as never);
const CODE =
	"// As the harbour's own clock says it.\nexport function today(harbour: Harbour): Day {\n\treturn dayIn(harbour.timeZone, Date.now());\n}\n";
const WRITTEN = [
	"The help page is written. It says how to read the board, and **what the colours mean**.",
	"- the list of departures\n- the large clock",
	"The day is worked out in `today.ts` now:",
	`\`\`\`ts\n${CODE}\`\`\``,
	"See [the plan](https://example.com) for the rest.",
].join("\n\n");

/** Whom it is made of: where each stands, what it is, what it answers, and what it is asked. */
const AGENTS = [
	["Mira", "Lead", 0, 0, ["I wait for the others."], undefined],
	[
		"Tomas",
		"Backend engineer",
		520,
		0,
		[says({ steps: STEPS }), says({ done: 3 }), sh("sleep 3600")],
		"Mend the times",
	],
	["Okoro", "Tester", 1040, 0, [sh("sleep 3600")], "Test the live times on a slow network"],
	["Lune", "Designer", 0, 600, [ASKS, "I asked."], "Draw how a late boat looks"],
	["Pia", "Writer", 520, 600, [WRITTEN], "Write the help page"],
	["Rafa", "Researcher", 1040, 600, [BROKEN], "Which harbours give out live times?"],
	[
		"Vesper",
		"Researcher",
		1560,
		0,
		[sh("nohup sleep 3000 >/dev/null 2>&1 &"), "The feed is read every minute."],
		"Read the feed of pier 3",
	],
] as const;
const ROADMAP =
	"# Roadmap\n\n- [x] New timetable\n- [ ] Late boats\n- [ ] Signs at the pier\n\nWhat isn't here can **wait**.";
const NOTES = [
	["What a boat needs", "# What a boat needs\n\n- A pier\n- A time", 2100, 0],
	["Words we use", "# Words\n\nBoat, pier, late.", 2100, 500],
	["Roadmap", ROADMAP, 2100, 960],
	["How other ports do it", "# How other ports do it\n\nMost show a late boat in **amber**.", 2560, 0],
	["Tides in January", "# Tides in January\n\nOn the 3rd the last boat goes earlier.", 2560, 400],
] as const;

/** Makes all of it on the grid of `w`. */
export async function harbour(w: World): Promise<void> {
	await writeFile(join(w.folder, "today.ts"), CODE);
	const ids = new Map<string, Awaited<ReturnType<World["add"]>>>();
	await inTurn(AGENTS, async ([name, role, x, y, answers]) => {
		ids.set(name, await w.add(name, answers, { x, y, role, operator: name === "Mira" }));
	});
	const of = (name: string) => ids.get(name) as string & Awaited<ReturnType<World["add"]>>;
	const notes = new Map<string, string>();
	await w.as(async ({ edit }, ctx) => {
		const goal = "The timetable after midnight, tried on every pier";
		const { id: cell } = await edit.makeCell({ name: "Night watch", goal, members: [], x: 1560, y: 600 }, ctx);
		await edit.addAgent({ name: "Sol", role: "Builder", cell }, ctx);
		await edit.addAgent({ name: "Wren", role: "Tester", cell }, ctx);
		await edit.link({ a: of("Mira"), b: of("Tomas") }, ctx);
		await edit.link({ a: of("Tomas"), b: of("Okoro") }, ctx);
		await inTurn(NOTES, async ([name, text, x, y]) => {
			notes.set(name, (await edit.addNote({ name, text, x, y }, ctx)).id);
		});
		const those = ["How other ports do it", "Tides in January"].map((name) => notes.get(name) ?? "");
		await edit.groupNotes({ notes: those, name: "Research" }, ctx);
		await edit.tint({ of: [{ id: notes.get("Roadmap") ?? "", tint: "teal" }] }, ctx);
		await edit.openSector({ name: "Harbour lights", kind: "shared" }, ctx);
	});
	const { folder } = await w.as(({ edit }, ctx) => edit.openSector({ name: "Night boats" }, ctx));
	await writeFile(join(folder, "night.ts"), "export const boats = 3;\n");
	await run(folder, "git", "add", "-A");
	await run(folder, "git", "commit", "-qm", "Night boats");
	await inTurn(AGENTS, async ([name, , , , , asked]) => {
		if (asked !== undefined) {
			await w.tell(of(name), asked);
		}
	});
}
