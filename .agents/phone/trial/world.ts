// The invented grid of the trial: who is on it, what they said, and what they ask. Nothing here is real.

import { asked } from "./asked.ts";

export type Tone = "working" | "waiting" | "needs" | "failed" | "answered" | "idle";
export type Hue = "blue" | "red" | "green" | "violet" | "teal" | "amber";
export type Tint = "red" | "orange" | "yellow" | "green" | "teal" | "blue" | "violet" | "pink";

export interface Box {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}
export interface Row {
	/** `task`: another agent gave it. `steps`: what it did, in one line. */
	readonly by: "you" | "task" | "agent" | "steps";
	readonly text: string;
	readonly from?: string;
	readonly at?: string;
}
export interface One {
	readonly question: string;
	readonly because?: string;
	readonly choices: readonly string[];
	readonly suggested?: string;
}
export interface Matter {
	readonly about: string;
	readonly questions: readonly One[];
}
interface Thing {
	readonly id: string;
	readonly name: string;
	readonly sector: string;
	readonly box: Box;
}
export interface Agent extends Thing {
	readonly kind: "agent";
	readonly role: string;
	readonly operator?: boolean;
	readonly tone: Tone;
	/** What it does this minute, whom it waits on, or why it failed. */
	readonly now: string;
	readonly job: string;
	readonly plan?: { readonly steps: readonly string[]; readonly done: number };
	readonly behind?: string;
	readonly model: string;
	readonly cost: string;
	readonly cell?: string;
	readonly asks?: Matter;
	readonly talk: readonly Row[];
}
export interface Cell extends Thing {
	readonly kind: "cell";
	readonly goal: string;
	readonly hue: Hue;
	readonly lead: string;
}
export interface Note extends Thing {
	readonly kind: "note";
	readonly tint?: Tint;
	readonly text: string;
	readonly group?: string;
	readonly by: string;
}
export interface Group extends Thing {
	readonly kind: "group";
	readonly tint?: Tint;
}
export type Item = Agent | Cell | Note | Group;
export interface Sector {
	readonly id: string;
	readonly name: string;
	readonly hue: Hue;
	readonly branch?: string;
	readonly says: string;
	readonly git?: string;
	readonly merged?: boolean;
}

export const SECTORS: readonly Sector[] = [
	{ id: "core", name: "Core", hue: "teal", says: "Lune asks: how should a late boat look?" },
	{
		id: "night",
		name: "Night boats",
		hue: "violet",
		branch: "night-boats",
		says: "Sol tries the timetable of the winter",
		git: "3 commits to merge",
	},
	{
		id: "tickets",
		name: "Tickets",
		hue: "amber",
		branch: "tickets",
		says: "Merged into main yesterday",
		merged: true,
	},
	{ id: "fleet", name: "Fleet of 300", hue: "blue", says: "240 agents and 60 notes, to try how it moves" },
	{ id: "empty", name: "Harbour lights", hue: "green", branch: "harbour-lights", says: "Nobody here yet" },
];

const CARD = { w: 420, h: 520 };
const LOW = { w: 420, h: 340 };

const mira: Agent = {
	kind: "agent",
	id: "mira",
	name: "Mira",
	role: "Operator",
	operator: true,
	sector: "core",
	box: { x: 0, y: 0, ...CARD },
	tone: "waiting",
	now: "Waiting on Tomas and Okoro",
	job: "Boats of yesterday show after midnight. Have it found and fixed.",
	model: "Opus 5.5",
	cost: "$2.14",
	talk: [
		{
			by: "you",
			at: "22:41",
			text: "The timetable shows yesterday's boats after midnight. Have it found and fixed, and tell me before anything goes out.",
		},
		{ by: "steps", text: "Read 4 files, gave 2 tasks" },
		{
			by: "agent",
			at: "22:43",
			text: "Two of us are on it:\n\n- **Tomas** looks for where the day is worked out, and mends it there.\n- **Okoro** writes a test that fails first, on both sides of midnight.\n\nWhen both are back I put it together, and come to you before anything goes out.",
		},
		{
			by: "task",
			from: "Okoro",
			at: "22:58",
			text: "The test fails as it should: at 00:20 the list says 29 December.",
		},
		{
			by: "agent",
			at: "22:59",
			text: "Good, so we see it now. I wait for Tomas. Lune has a question for you meanwhile: it is about how a late boat looks, and holds nobody up.",
		},
	],
};

const tomas: Agent = {
	kind: "agent",
	id: "tomas",
	name: "Tomas",
	role: "Backend engineer",
	sector: "core",
	box: { x: 520, y: 0, ...CARD },
	tone: "working",
	now: "Runs all tests",
	job: "Find why boats of yesterday show after midnight, and mend it.",
	plan: {
		steps: [
			"Find where the day changes",
			"Work it out in one place",
			"Have every page ask that place",
			"Run all tests",
			"Say what changed",
		],
		done: 3,
	},
	behind: "The tests on all phone sizes",
	model: "Sonnet 5.5",
	cost: "$0.86",
	talk: [
		{
			by: "task",
			from: "Mira",
			at: "22:43",
			text: "Find why boats of yesterday show after midnight. Mend it where the day is worked out, not on each page.",
		},
		{ by: "steps", text: "Searched the project, read 7 files" },
		{
			by: "agent",
			at: "22:51",
			text: "The day changes in the wrong place. The timetable asks for *today* in London's time, and the harbour is an hour ahead of it. So between midnight and one o'clock it shows the boats of the day before.",
		},
		{
			by: "agent",
			at: "22:55",
			text: "It is worked out in one place now, and every page asks that:\n\n```\n// The day as the harbour's own clock says it.\nexport function today(harbour: Harbour): Day {\n\treturn dayIn(harbour.timeZone, Date.now());\n}\n```\n\nThree of them did it on their own until now:\n\n- the list of departures\n- the large clock on the front page\n- the reminder before a boat goes",
		},
		{ by: "you", at: "22:58", text: "Does the reminder still come at the right time for boats after midnight?" },
		{
			by: "agent",
			at: "22:59",
			text: "Yes. It counts back from the boat, not from the day, so it was right all along. I moved it only so that nobody does it a second way again.",
		},
		{ by: "steps", text: "Edited 4 files, now runs all tests" },
	],
};

const okoro: Agent = {
	kind: "agent",
	id: "okoro",
	name: "Okoro",
	role: "Tester",
	sector: "core",
	box: { x: 1040, y: 0, ...CARD },
	tone: "working",
	now: "Tests on a slow network",
	job: "A test that fails first, on both sides of midnight.",
	plan: { steps: ["Around midnight", "On all phone sizes", "On a slow network"], done: 2 },
	model: "Sonnet 5.5",
	cost: "$0.52",
	talk: [
		{
			by: "task",
			from: "Mira",
			at: "22:43",
			text: "Write a test that fails first, on both sides of midnight. On phone sizes too.",
		},
		{ by: "steps", text: "Wrote 1 file, ran it 3 times" },
		{
			by: "agent",
			at: "22:57",
			text: "It fails as it should. At 00:20 the list says 29 December, and has the boats of that day.",
		},
		{
			by: "agent",
			at: "23:02",
			text: "With what Tomas changed it passes. I go on with a slow network, because there the old day stands for a moment before the new one comes.",
		},
	],
};

const lune: Agent = {
	kind: "agent",
	id: "lune",
	name: "Lune",
	role: "Designer",
	sector: "core",
	box: { x: 0, y: 640, ...CARD },
	tone: "needs",
	now: "How should a late boat look?",
	job: "Show how a boat that is late could look.",
	model: "Opus 5.5",
	cost: "$1.07",
	asks: {
		about: "Late boats",
		questions: [
			{
				question: "How should a late boat look?",
				because: "It is the one thing people open the app for in bad weather.",
				choices: ["Amber, with the minutes", "Red, the old time struck through", "Only the new time"],
				suggested: "Amber, with the minutes",
			},
			{
				question: "How large is the clock on the front page?",
				choices: ["As large as fits", "Like the times of the boats"],
				suggested: "As large as fits",
			},
		],
	},
	talk: [
		{ by: "you", at: "22:30", text: "Show me how a boat that is late could look." },
		{ by: "steps", text: "Drew 3 pictures" },
		{
			by: "agent",
			at: "22:46",
			text: "Three ways, all at the size they have in a hand:\n\n1. **Amber, with the minutes.** The time keeps its place, `+12` stands behind it. Nobody has to look twice.\n2. **Red, the old time struck through.** Seen from further away, but it looks like a cancelled one.\n3. **Only the new time.** Calm, and one doesn't notice that it changed.\n\nI would take the first.",
		},
	],
};

const pia: Agent = {
	kind: "agent",
	id: "pia",
	name: "Pia",
	role: "Writer",
	sector: "core",
	box: { x: 520, y: 640, ...LOW },
	tone: "answered",
	now: "The help page is written",
	job: "What to do when a boat is cancelled, in four sentences.",
	model: "Haiku 5.5",
	cost: "$0.08",
	talk: [
		{ by: "you", at: "22:12", text: "Write what to do when a boat is cancelled. Four sentences at most." },
		{
			by: "agent",
			at: "22:14",
			text: "It is in `help/cancelled.md`:\n\n> Your boat doesn't go. Your ticket is good for the next one, today or tomorrow, without a call. If you can't wait, the bus 14 leaves from the same pier every half hour. You get your money back at the counter, or by a message to us.",
		},
	],
};

const rafa: Agent = {
	kind: "agent",
	id: "rafa",
	name: "Rafa",
	role: "Release engineer",
	sector: "core",
	box: { x: 520, y: 1040, ...LOW },
	tone: "failed",
	now: "Usage limit reached until 06:00",
	job: "Prepare Thursday's release.",
	model: "Sonnet 5.5",
	cost: "$0.31",
	talk: [
		{ by: "you", at: "21:40", text: "Prepare Thursday's release. Don't push anything." },
		{ by: "steps", text: "Read 12 commits" },
		{
			by: "agent",
			at: "21:44",
			text: "Twelve changes since last Thursday, nine that people will notice. I write them up now.",
		},
		{ by: "steps", text: "Stopped: usage limit reached until 06:00" },
	],
};

const watch: Cell = {
	kind: "cell",
	id: "watch",
	name: "Harbour watch",
	sector: "core",
	hue: "blue",
	lead: "Mira",
	goal: "Look at the live times every morning, and say what is off.",
	box: { x: 1040, y: 640, w: 340, h: 298 },
};
const member = (id: string, name: string, role: string, tone: Tone, now: string, talk: readonly Row[]): Agent => ({
	kind: "agent",
	id,
	name,
	role,
	tone,
	now,
	job: now,
	talk,
	cell: "watch",
	sector: "core",
	model: "Haiku 5.5",
	cost: "$0.03",
	box: watch.box,
});
const vesper = member("vesper", "Vesper", "Reads the feeds", "working", "Reads the feed of pier 3", [
	{ by: "task", from: "Mira", at: "22:50", text: "Look at the live times of tonight, and say what is off." },
	{
		by: "agent",
		at: "22:52",
		text: "Pier 1 and 2 are as they should be. Pier 3 sends its times twice, and I look why.",
	},
]);
const anton = member("anton", "Anton", "Compares", "waiting", "Waiting on Vesper", [
	{ by: "task", from: "Vesper", at: "22:52", text: "When I have pier 3, hold it against the printed timetable." },
	{ by: "agent", at: "22:52", text: "I have the printed one ready. It is of 12 December." },
]);
const juno = member("juno", "Juno", "Writes it up", "idle", "No task yet", [
	{ by: "agent", at: "20:04", text: "Yesterday's report is in the note *Decisions*. Nothing was off." },
]);

const ROADMAP = `# Roadmap

## This week

- [x] Times after midnight
- [ ] Late boats, seen at a glance
- [ ] The help page for cancelled boats

## After that

- [ ] Tickets in the app
- [ ] The next boat on the lock screen

We go out on Thursdays, never before a weekend.`;
const DECISIONS = `# Decisions

**29 December.** The day is worked out in the harbour's time, in one place.

**22 December.** No accounts. Who needs a ticket gives a phone number.

**18 December.** The clock on the front page has no seconds. They make people nervous, and nobody needs them for a boat.

**11 December.** We say *cancelled*, not *annulled*, and *late*, not *delayed*.`;
const note = (id: string, name: string, box: Box, text: string, more: Partial<Note> = {}): Note => ({
	kind: "note",
	id,
	name,
	sector: "core",
	box,
	text,
	by: "Mira, 20 minutes ago",
	...more,
});
const research: Group = {
	kind: "group",
	id: "research",
	name: "Research",
	sector: "core",
	tint: "teal",
	box: { x: 1040, y: 1040, w: 340, h: 220 },
};
const inResearch = { group: "research", tint: "teal" } as const;

const CORE: readonly Item[] = [
	mira,
	tomas,
	okoro,
	lune,
	pia,
	rafa,
	watch,
	vesper,
	anton,
	juno,
	note("roadmap", "Roadmap", { x: 1560, y: 0, w: 440, h: 500 }, ROADMAP, { tint: "yellow", by: "you, today" }),
	note("decisions", "Decisions", { x: 1560, y: 620, w: 440, h: 480 }, DECISIONS),
	research,
	note(
		"ports",
		"How other ports do it",
		research.box,
		"# How other ports do it\n\nMost show a late boat in **amber**, with the minutes behind the time. Two strike the old time through.\n\nNone of them says why it is late, and people ask that at the counter.",
		inResearch,
	),
	note(
		"talks",
		"Five talks on the pier",
		research.box,
		"# Five talks on the pier\n\n1. *Is it coming?* is what they want to know, before *when*.\n2. Three of five hold the phone in one hand, a bag in the other.\n3. Nobody scrolls in the rain.",
		inResearch,
	),
	note(
		"tides",
		"Tides in January",
		research.box,
		"# Tides in January\n\nOn the 3rd and the 17th the last boat goes 20 minutes earlier.",
		inResearch,
	),
];

const quiet = (
	id: string,
	name: string,
	role: string,
	sector: string,
	box: Box,
	tone: Tone,
	now: string,
	said: string,
): Agent => ({
	kind: "agent",
	id,
	name,
	role,
	sector,
	box,
	tone,
	now,
	job: now,
	model: "Sonnet 5.5",
	cost: "$0.12",
	talk: [
		{ by: "you", at: "20:10", text: "Go on where you were." },
		{ by: "agent", at: "20:14", text: said },
	],
});
const NIGHT: readonly Item[] = [
	{
		...quiet(
			"sol",
			"Sol",
			"Builder",
			"night",
			{ x: 0, y: 0, ...CARD },
			"working",
			"Tries the timetable of the winter",
			"The last boats go at 01:10 and 02:40. I put them under a heading of their own, *After midnight*, so nobody takes them for tomorrow's.",
		),
		plan: {
			steps: ["Read the winter timetable", "A heading of its own", "Reminders at night", "Try it at 01:00"],
			done: 2,
		},
	},
	quiet(
		"wren",
		"Wren",
		"Reviewer",
		"night",
		{ x: 520, y: 0, ...CARD },
		"idle",
		"Looks at it when Sol is done",
		"I read the first two commits. One thing: at 02:59 on the night the clocks change there is a boat twice.",
	),
	note(
		"nightplan",
		"What nights need",
		{ x: 1040, y: 0, w: 380, h: 320 },
		"# What nights need\n\n- [x] A heading of its own\n- [ ] No sound before 7\n- [ ] Large letters: people are tired",
		{ sector: "night", tint: "violet" },
	),
];
const TICKETS: readonly Item[] = [
	quiet(
		"bea",
		"Bea",
		"Builder",
		"tickets",
		{ x: 0, y: 0, ...CARD },
		"idle",
		"Merged into main",
		"It is merged. Who buys a ticket gets it by a message, without an account.",
	),
];

/** Those of the three hundred who need one, where that is asked for (`?calls`): to see how they stand out. */
const CALLS: Readonly<Record<number, readonly [Tone, string]>> = {
	66: ["needs", "Which pier comes first?"],
	153: ["failed", "Usage limit reached until 06:00"],
	231: ["needs", "May I leave out Sundays?"],
};
/** Three hundred things, to feel how the map moves with them. */
function fleet(): readonly Item[] {
	const names =
		"Ada Bo Cleo Dov Edda Finn Gus Hana Ines Jon Kaia Leo Mads Nia Odo Pim Quin Rosa Sven Tara Uma Vito Wim Xenia Yara Zeno".split(
			" ",
		);
	const roles = ["Builder", "Tester", "Reviewer", "Researcher", "Writer"];
	const does: readonly (readonly [Tone, string])[] = [
		["working", "Runs the tests"],
		["idle", "Ready"],
		["idle", "Ready"],
		["idle", "Ready"],
		["waiting", "Waiting on two others"],
		["working", "Edits 3 files"],
		["idle", "Ready"],
	];
	const all: Item[] = [];
	const wide = 20;
	for (let n = 0; n < 300; n++) {
		const box = { x: (n % wide) * 520, y: Math.floor(n / wide) * 620, ...CARD };
		const name = `${names[n % names.length]} ${Math.floor(n / names.length) + 1}`;
		if (n % 5 === 4) {
			all.push({
				kind: "note",
				id: `fn${n}`,
				name: `Pier ${n}`,
				sector: "fleet",
				box: { ...box, h: 360 },
				tint: (["yellow", "teal", "pink", "blue"] as const)[n % 4] ?? "yellow",
				text: `# Pier ${n}\n\nBoats every ${10 + (n % 5) * 5} minutes. The last one goes at 23:${10 + (n % 40)}.`,
				by: "Mira, yesterday",
			});
			continue;
		}
		const [tone, now] = (asked.has("calls") ? CALLS[n] : undefined) ?? does[n % does.length] ?? ["idle", "Ready"];
		all.push({
			...quiet(
				`f${n}`,
				name,
				roles[n % roles.length] ?? "Builder",
				"fleet",
				box,
				tone,
				now,
				`Pier ${n} is done: 14 boats a day, two of them only on Sundays. I put the times into one file, and the next one can begin.`,
			),
			...(n % 3 === 0 ? { plan: { steps: ["Read", "Write", "Try", "Say so"], done: n % 4 } } : {}),
		});
	}
	return all;
}

export const ITEMS: readonly Item[] = [...CORE, ...NIGHT, ...TICKETS, ...fleet()];

const ROW = 200;
/** The grid's order: by rows, each from the left; an agent of a cell right after its cell. Agents first, then notes and groups. */
export function inOrder(items: readonly Item[], sector: string): readonly Item[] {
	const here = items.filter((item) => item.sector === sector);
	const byPlace = (a: Item, b: Item) => Math.floor(a.box.y / ROW) - Math.floor(b.box.y / ROW) || a.box.x - b.box.x;
	const cards = here
		.filter((item) => !(("cell" in item && item.cell) || (item.kind === "note" && item.group)))
		.toSorted(byPlace);
	const agents = cards.filter(({ kind }) => kind === "agent" || kind === "cell");
	const notes = cards.filter(({ kind }) => kind === "note" || kind === "group");
	return [
		...agents.flatMap((item) => [item, ...here.filter((each) => each.kind === "agent" && each.cell === item.id)]),
		...notes,
	];
}
const URGENT: readonly Tone[] = ["needs", "failed", "answered"];
/** Who has something for the person, as the grid counts them today: a question, a failure, an answer nobody saw. */
export const isForYou = (item: Item): item is Agent => item.kind === "agent" && URGENT.includes(item.tone);
/** Those of `items`, what is most urgent first, and those of `sector` before others. */
export const forYouIn = (items: readonly Item[], sector: string): readonly Agent[] =>
	items
		.filter(isForYou)
		.toSorted(
			(a, b) =>
				Number(b.sector === sector) - Number(a.sector === sector) ||
				URGENT.indexOf(a.tone) - URGENT.indexOf(b.tone),
		);

export const LINKS: readonly (readonly [string, string, boolean])[] = [
	["mira", "tomas", true],
	["mira", "lune", false],
	["tomas", "okoro", true],
	["mira", "pia", false],
	["okoro", "watch", false],
	["sol", "wren", false],
];

export const ROLES: readonly (readonly [string, string])[] = [
	["Builder", "Builds what is asked, small and tried"],
	["Reviewer", "Reads what others changed, and says what is wrong"],
	["Tester", "Drives the real thing, and tries to break it"],
	["Designer", "Draws it at the size it will have"],
	["Researcher", "Looks it up, and says where it stands"],
	["Writer", "Says it in fewer words"],
	["Operator", "Brings others, and puts their work together"],
];

export const PROTOCOLS: readonly (readonly [string, string])[] = [
	["Two minds", "A builder and a reviewer"],
	["Crew", "An operator with three of its own"],
	["Second look", "Three on one question"],
	["Morning report", "One that reads the day before"],
];
