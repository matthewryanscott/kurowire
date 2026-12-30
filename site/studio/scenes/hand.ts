// The ticket shop once more, for the page's part about the phone (../phone.ts). It is laid out so that what a phone shows of
// it is the middle of what a desk does, card on card: Nova, the four below it, and a cell. Beside that is what only a desk
// has the room for.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../../../sure.ts";
import type { World } from "../../../test/kit.ts";
import { sh } from "../kit.ts";

type Spot = readonly [x: number, y: number, w: number, h: number];

/** What somebody works on for as long as pictures are taken. */
const works = (what: string) => sh(`npm test -- ${what}`);

/** What the lead gives out as the pictures begin. */
const JOBS = [
	{ to: "Kaito", title: "Seats by keyboard", details: "The seat map has to work without a mouse." },
	{ to: "Juno", title: "Refunds", details: "One press, the whole order." },
	{
		to: "Mika",
		title: "How a held seat looks",
		details: "Somebody else is about to buy it. One has to see that at a glance, and see it when it is free again.",
	},
	{ to: "Rehearsal", title: "40,000 buyers", details: "No seat may be sold twice." },
	{ to: "Orders", title: "Expire old holds", details: "Every minute, all of them." },
	{ to: "Launch page", title: "Seven languages", details: "Dates and prices, too." },
];
const PLAN = [
	"Read the seat map",
	"Move with the arrows",
	"Take a seat with Enter",
	"Say it out loud",
	"Run all tests",
];
const ASKS = {
	about: "How a held seat looks",
	questions: [
		{
			question: "How should a seat look while somebody else holds it?",
			because: "It is free again after ten minutes.",
			choices: ["Grey, with the minutes left", "Crossed out", "Not there at all"],
			suggested: ["Grey, with the minutes left"],
		},
	],
};
/** What Mika says once it knows, with the next thing it does (`speaks` in ../phone.ts). */
const GOES_ON = `Grey it is. This is what I draw:

- the seat in grey, with the minutes left on it
- a ring round it that runs out with them
- its own colour again, once it is free

Then I try it on all six blocks.

${works("held-seats")}`;

/** Two who have answered: beside each other, as one swipes. */
const SAFE = `No card number is ever stored. What I read:

- \`pay.ts\` hands it on and forgets it
- the log keeps the last four digits
- a receipt has none

One thing is open: a test has a real number in it. Shall I take it out?`;
const SOLD = `The front rows, and row 14.

| Rows | Gone after |
| --- | --- |
| 1 to 4 | 3 minutes |
| 14 | 5 minutes |
| 5 to 9 | 20 minutes |

Nobody knows why row 14. I ask who sat there.`;

interface Agent {
	readonly role: string;
	readonly at: Spot;
	/** What it was asked before, if anything. */
	readonly asked?: string;
	readonly says: readonly string[];
}
const AGENTS: Readonly<Record<string, Agent>> = {
	Nova: {
		role: "Lead",
		at: [-290, 0, 580, 420],
		says: [callAnswer("assign_task", { tasks: JOBS }), "Six are on it."],
	},
	Kaito: {
		role: "Builder",
		at: [-570, 540, 480, 420],
		says: [
			callAnswer("report_status", { steps: PLAN, done: 0 }),
			callAnswer("report_status", { done: 3 }),
			works("seats"),
		],
	},
	Juno: { role: "Builder", at: [90, 540, 480, 420], says: [works("refunds")] },
	Mika: {
		role: "Designer",
		at: [-570, 1080, 480, 420],
		says: [callAnswer("ask_person", ASKS), "I asked you, and go on as soon as I know.", GOES_ON, "Done."],
	},
	Vera: {
		role: "Security",
		at: [90, 1080, 480, 420],
		asked: "Read whatever touches card data.",
		says: [SAFE],
	},
	Iris: { role: "Reviewer", at: [-1330, 250, 440, 390], asked: "Review src/seats.", says: ["One finding, fixed."] },
	Ash: { role: "Analyst", at: [-1930, 1260, 440, 390], asked: "What sells first?", says: [SOLD] },
	Ren: { role: "Researcher", at: [-1250, 1500, 440, 390], asked: "How do others hold a seat?", says: ["By time."] },
	Quill: { role: "Writer", at: [850, 120, 440, 390], asked: "Write what a buyer reads.", says: ["Nine words."] },
	Wren: { role: "Watch", at: [1560, 830, 440, 390], asked: "Look at the shop every night.", says: ["All is well."] },
};

interface Cell {
	readonly hue: "amber" | "green" | "violet";
	readonly at: Spot;
	readonly goal: string;
	readonly who: Readonly<Record<string, string>>;
}
const CELLS: Readonly<Record<string, Cell>> = {
	Rehearsal: {
		hue: "amber",
		at: [-170, 1640, 340, 345],
		goal: "40,000 buyers, no seat sold twice.",
		who: { Dex: "Tester", Haru: "Tester", Zuri: "Tester", Bram: "Data" },
	},
	Orders: {
		hue: "green",
		at: [-1960, 640, 340, 345],
		goal: "Every order is written once.",
		who: { Suki: "Data", Rook: "Builder", Sable: "Reviewer", Orin: "Builder" },
	},
	"Launch page": {
		hue: "violet",
		at: [890, 760, 340, 345],
		goal: "Make somebody want to go to a concert.",
		who: { Lyra: "Designer", Onyx: "Writer", Milo: "Builder" },
	},
};

const NOTES: Readonly<Record<string, readonly [at: Spot, text: string]>> = {
	Context: [[-1990, 90, 440, 330], "- A seat is held for ten minutes\n- A payment may arrive twice"],
	Tasks: [[-1290, 880, 440, 390], "- [x] Seat map\n- [x] Checkout\n- [ ] Refunds\n- [ ] Seven languages"],
	Ideas: [[1530, 250, 440, 330], "- A waitlist for nights that are sold out\n- Tickets as a present"],
	Roadmap: [[850, 1400, 440, 390], "1. Rehearse with 40,000 buyers\n2. Ship\n3. Watch the first hour"],
};

const LINKS = [
	["Nova", "Kaito"],
	["Nova", "Juno"],
	["Nova", "Mika"],
	["Nova", "Rehearsal"],
	["Nova", "Orders"],
	["Nova", "Launch page"],
	["Kaito", "Iris"],
	["Iris", "Context"],
	["Orders", "Tasks"],
	["Orders", "Ash"],
	["Ash", "Ren"],
	["Juno", "Vera"],
	["Juno", "Quill"],
	["Quill", "Ideas"],
	["Launch page", "Wren"],
	["Launch page", "Roadmap"],
] as const;

/** Lays it all out and sets it to work; everything on it by its name. */
export async function inHand(w: World): Promise<ReadonlyMap<string, string>> {
	const ids = new Map<string, string>();
	const place = async (name: string, id: string, [x, y, wide, high]: Spot) => {
		await w.as(({ edit }, ctx) => edit.place({ boxes: [{ id, x, y, w: wide, h: high }] }, ctx));
		ids.set(name, id);
	};
	for (const [name, { role, at, asked, says }] of Object.entries(AGENTS)) {
		const id = await w.add(name, says, { role, operator: role === "Lead", x: at[0], y: at[1] });
		await place(name, id, at);
		if (asked !== undefined) {
			await w.tell(id, asked);
		}
	}
	for (const [name, { hue, at, goal, who }] of Object.entries(CELLS)) {
		const cell = { name, hue, goal, members: [], x: at[0], y: at[1] };
		const { id } = await w.as(({ edit }, ctx) => edit.makeCell(cell, ctx));
		for (const [each, role] of Object.entries(who)) {
			await w.add(each, [works(name.toLowerCase().replaceAll(" ", "-"))], { role, cell: id });
		}
		await place(name, id, at);
	}
	for (const [name, [at, text]] of Object.entries(NOTES)) {
		const { id } = await w.as(({ edit }, ctx) => edit.addNote({ name, text: `# ${name}\n\n${text}\n` }, ctx));
		await place(name, id, at);
	}
	for (const [a, b] of LINKS) {
		await w.as(({ edit }, ctx) => edit.link({ a: sure(ids.get(a)), b: sure(ids.get(b)) }, ctx));
	}
	await w.tell(sure(ids.get("Nova")) as SessionId, "Get the shop ready for opening day.");
	return ids;
}
