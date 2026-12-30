// A model that talks as agents at work do, for `speed.ts`: some steps with tools, then a long answer with code, lists and
// tables. What it says follows from what it was told alone, so a grid measured twice says the same. Copied into the test's
// model provider: it takes nothing from here.

interface Said {
	readonly role: string;
	readonly content: string | readonly { readonly type: string; readonly text?: string }[];
}
interface Call {
	readonly tool: "bash" | "read" | "ask_person" | "report_status";
	readonly args: Readonly<Record<string, unknown>>;
}
export type Next = { readonly calls: readonly Call[] } | { readonly words: string };

/** How many files the project has to read (`filesFor`). */
export const FILES = 12;

const NOUNS = ["parser", "queue", "ledger", "router", "cache", "session", "index", "scheduler", "renderer", "store"];
const VERBS = ["counts", "keeps", "drops", "sorts", "merges", "reads", "writes", "checks", "repeats", "settles"];
const THINGS = ["rows", "tokens", "answers", "retries", "frames", "entries", "ports", "leases", "headers", "tasks"];
const HOWS = [
	"twice where one retry overlaps the next",
	"only after the first answer has come",
	"in the order they were asked for, not in the order they came",
	"without looking at the ones that failed before",
	"once per frame instead of once per change",
	"even where nobody reads them any more",
];
const pick = (from: readonly string[], at: number): string => from[at % from.length] ?? "";

const sentence = (n: number): string =>
	`The ${pick(NOUNS, n)} ${pick(VERBS, n * 3 + 1)} ${pick(THINGS, n * 7 + 2)} ${pick(HOWS, n * 5 + 3)}.`;
const paragraph = (n: number, sentences: number): string =>
	Array.from({ length: sentences }, (_, at) => sentence(n + at * 11)).join(" ");

const code = (n: number, lines: number): string =>
	[
		"```ts",
		`/** ${sentence(n)} */`,
		`export function ${pick(NOUNS, n)}${n}(all: readonly Row[], now: number): Outcome {`,
		...Array.from({ length: lines }, (_, at) => {
			const name = `${pick(THINGS, n + at)}${at}`;
			return at % 5 === 4
				? `\tif (${name} > ${at * 10}) { return { kind: "late", since: now - ${name} }; }`
				: `\tconst ${name} = all.filter((row) => row.at > now - ${at * 60}).length; // ${pick(HOWS, n + at).slice(0, 24)}`;
		}),
		'\treturn { kind: "fine" };',
		"}",
		"```",
	].join("\n");

const table = (n: number, rows: number): string =>
	[
		"| Part | Before | After | What changed |",
		"| --- | ---: | ---: | --- |",
		...Array.from(
			{ length: rows },
			(_, at) =>
				`| \`${pick(NOUNS, n + at)}\` | ${(n * 37 + at * 91) % 900} ms | ${(n * 13 + at * 17) % 90} ms | ${pick(VERBS, n + at)} ${pick(THINGS, at)} ${pick(HOWS, at)} |`,
		),
	].join("\n");

const list = (n: number, items: number): string =>
	Array.from(
		{ length: items },
		(_, at) => `- **${pick(NOUNS, n + at)}**: ${sentence(n + at * 3)} See \`src/part-${(n + at) % FILES}.ts\`.`,
	).join("\n");

/** An answer, a long one each third time. */
export function answer(n: number): string {
	const parts = [
		`## ${pick(NOUNS, n)}: what I found\n\n${paragraph(n, 4)}`,
		list(n, 3 + (n % 4)),
		code(n, 8 + (n % 3) * 9),
		paragraph(n + 5, 3),
	];
	return (
		n % 3 === 0
			? [...parts, `### Numbers\n\n${table(n, 6)}`, paragraph(n + 9, 5), code(n + 1, 12), list(n + 2, 5)]
			: parts
	).join("\n\n");
}

/** The steps before an answer: what it reads and runs, in rounds. */
const roundsOf = (n: number): number => 2 + (n % 4);
function round(n: number, at: number): readonly Call[] {
	const file = `src/part-${(n + at) % FILES}.ts`;
	const all: readonly Call[] = [
		{ tool: "read", args: { path: file, offset: 1 + ((n * 13) % 60), limit: 80 } },
		{ tool: "bash", args: { command: `grep -n "${pick(THINGS, n + at)}" src/*.ts | head -40` } },
		{ tool: "bash", args: { command: `wc -l ${file} && sed -n '${1 + at * 10},${40 + at * 10}p' ${file}` } },
	];
	return all.slice(0, 1 + ((n + at) % 3));
}

/** What the agent is told: which one it is, and its how manieth job this is. */
export const job = (agent: number, turn: number): string =>
	`Job ${turn} of agent ${agent}: ${paragraph(agent + turn * 3, 2)} Find out why, and fix it.`;
const JOB = /Job (?<turn>\d+) of agent (?<agent>\d+)/u;
/** What has it write for as long as one looks. */
export const ON = "Go on, and say all of it.";
/** What has it ask the person two things. */
export const ASK = "Ask me what you need to know.";
const ASKED: Call = {
	tool: "ask_person",
	args: {
		about: "The late boats",
		questions: [
			{
				question: "The last ferry leaves at 23:40, and the last train comes in at 23:36. Shall it wait?",
				because: "On most days twenty people miss it by two minutes.",
				choices: ["Wait until 23:50", "Leave as it is", "Ask the harbour first"],
				suggested: ["Wait until 23:50"],
			},
			{
				question: "Which piers get a new sign?",
				choices: ["North pier", "South pier", "The old quay"],
				suggested: ["North pier", "South pier"],
				several: true,
			},
		],
	},
};
/** What has it go by a plan. */
export const PLAN = "Make a plan, and go by it.";
const STEPS = [
	"Read the old timetable",
	"Find what runs late",
	"Write the new one",
	"Try it for a night",
	"Say what changed",
];
const status = (args: Record<string, unknown>): Call => ({ tool: "report_status", args });

/** What it does by a plan: a round of work, then one step more is done; before the last two it writes for a while. */
function planned(said: number): Next {
	const done = Math.floor(said / 2);
	if (said === 0) {
		return { calls: [status({ steps: STEPS })] };
	}
	if (done > 2) {
		return { words: Array.from({ length: 4 }, (_, at) => answer(at * 3)).join("\n\n") };
	}
	return { calls: said % 2 === 1 ? round(done, done) : [status({ done })] };
}

const textOf = ({ content }: Said): string =>
	typeof content === "string" ? content : content.map(({ text = "" }) => text).join("");

export function nextOf(messages: readonly Said[]): Next {
	const from = messages.findLastIndex(({ role }) => role === "user");
	const told = messages[from];
	const text = told === undefined ? "" : textOf(told);
	const said = messages.slice(from + 1).filter(({ role }) => role === "assistant").length;
	if (text.includes(ON)) {
		return { words: Array.from({ length: 4 }, (_, at) => answer(messages.length + at * 3)).join("\n\n") };
	}
	if (text.includes(ASK)) {
		return said === 0 ? { calls: [ASKED] } : { words: "I asked you two things, and go on as soon as I know." };
	}
	if (text.includes(PLAN)) {
		return planned(said);
	}
	const { turn = "0", agent = "0" } = JOB.exec(text)?.groups ?? {};
	const n = Number(agent) * 7 + Number(turn);
	return said < roundsOf(n) ? { calls: round(n, said) } : { words: answer(n) };
}

/** The project's files, for its agents to read. */
export const filesFor = (): Readonly<Record<string, string>> =>
	Object.fromEntries(
		Array.from({ length: FILES }, (_, n) => [
			`src/part-${n}.ts`,
			Array.from({ length: 10 }, (_none, at) =>
				code(n * 10 + at, 14)
					.split("\n")
					.slice(1, -1)
					.join("\n"),
			).join("\n\n"),
		]),
	);
