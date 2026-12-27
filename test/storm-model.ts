// A model that keeps to what it was asked, for `storm.ts`: it does the plan each of its tasks has in its details, and says
// `DONE:<id>` of a task once, when it is through with it, and `WAIT:<id>` as long as it isn't. So an answer tells which task
// it is for, and nothing a model said is said again. Copied into the test's model provider: it takes nothing from here.

interface Part {
	readonly type: string;
	readonly id?: string;
	readonly text?: string;
	readonly name?: string;
	readonly arguments?: {
		readonly command?: string;
		readonly tasks?: readonly { readonly title: string }[];
		readonly about?: string;
		readonly code?: string;
	};
}
interface Said {
	readonly role: string;
	readonly toolCallId?: string;
	readonly isError?: boolean;
	readonly content: string | readonly Part[];
}

/** What is to be done for a task: work for so many seconds, and what others are to do of it. */
export interface Plan {
	readonly seconds: number;
	readonly helpers: readonly (readonly [name: string, plan: Plan])[];
	readonly gather: boolean;
	/** Whether it asks the person, and whether it takes that back at once. */
	readonly asks?: "answer" | "takeBack";
}
interface Known {
	readonly id: string;
	readonly plan: Plan;
	/** The helpers whose answers are back. */
	readonly back: Set<string>;
	worked: boolean;
	asked: boolean;
	/** How its question to the person stands. */
	question: "none" | "open" | "over";
	over: boolean;
}

/** What it does next: it works, asks its helpers, or says how things stand. */
export type Next =
	| { readonly tool: "bash"; readonly args: { readonly command: string } }
	| { readonly tool: "assign_task"; readonly args: object }
	| { readonly tool: "ask_person" | "codemode"; readonly args: object }
	| { readonly words: string };

const TASK = /\[Task (?<id>\w+)\] [^\n]*\n\n(?<plan>\{.*\})/gu;
const BACK = /\[(?:Answer to|No answer to|Cancelled:) task \w+: Part (?<helper>\d+) of (?<id>\w+)\]/gu;
const OFF = /\[Cancelled: task (?<id>\w+): [^\n]*\]\n\nThis task was taken back/gu;
const SAID = /\[(?:Answer|No answer) to what you asked: Q (?<id>\w+)\]/gu;
const ASKS = /^Q (?<id>\w+)$/gu;
const TAKES = /about: "Q (?<id>\w+)"/gu;
const DONE = /DONE:(?<id>\w+)/gu;
const WORK = /# (?<id>\w+)/gu;
const PART = /Part \d+ of (?<id>\w+)/gu;

const found = (words: string, what: RegExp): readonly Readonly<Record<string, string>>[] =>
	[...words.matchAll(what)].map(({ groups }) => groups ?? {});
const partsOf = ({ content }: Said): readonly Part[] =>
	typeof content === "string" ? [{ type: "text", text: content }] : content;

/** The tasks of a conversation, and what was done of each. */
class Tasks {
	readonly #all = new Map<string, Known>();

	get open(): readonly Known[] {
		return [...this.#all.values()].filter(({ over }) => !over);
	}

	/** Takes in what the agent was told. */
	heard(words: string): void {
		for (const { id = "", plan = "" } of found(words, TASK)) {
			const fresh = { back: new Set<string>(), worked: false, asked: false, question: "none", over: false } as const;
			this.#all.set(id, { id, plan: JSON.parse(plan) as Plan, ...fresh, back: new Set<string>() });
		}
		this.#note(words, BACK, (task, helper) => task.back.add(helper));
		this.#note(words, SAID, (task) => {
			task.question = "over";
		});
		this.#note(words, OFF, (task) => {
			task.over = true;
		});
	}

	/** Takes in what it said, or did. */
	did({ text = "", arguments: { command = "", tasks = [], about = "", code = "" } = {} }: Part): void {
		this.#note(text, DONE, (task) => {
			task.over = true;
		});
		this.#note(about, ASKS, (task) => {
			task.question = "open";
		});
		this.#note(code, TAKES, (task) => {
			task.question = "over";
		});
		this.#note(command, WORK, (task) => {
			task.worked = true;
		});
		this.#note(tasks.map(({ title }) => title).join("\n"), PART, (task) => {
			task.asked = true;
		});
	}

	#note(words: string, what: RegExp, note: (task: Known, helper: string) => void): void {
		for (const { id = "", helper = "" } of found(words, what)) {
			const task = this.#all.get(id);
			if (task !== undefined) {
				note(task, helper);
			}
		}
	}
}

/** What is left to do for a task before it can say how that stands. */
function stepOf({ id, plan, worked, asked, question }: Known): Next | undefined {
	if (plan.seconds > 0 && !worked) {
		return { tool: "bash", args: { command: `sleep ${plan.seconds} # ${id}` } };
	}
	if (plan.asks !== undefined && question === "none") {
		return { tool: "ask_person", args: { about: `Q ${id}`, questions: [{ question: "Go on?" }] } };
	}
	if (plan.asks === "takeBack" && question === "open") {
		const args = `{ about: "Q ${id}", because: "It no longer matters." }`;
		return { tool: "codemode", args: { code: `return tools.pasevin__kurowire__grid__withdraw_question(${args});` } };
	}
	if (plan.helpers.length === 0 || asked) {
		return;
	}
	const parts = plan.helpers.map(([to, part], n) => ({
		to,
		title: `Part ${n} of ${id}`,
		details: JSON.stringify(part),
	}));
	return { tool: "assign_task", args: { gather: plan.gather, tasks: parts } };
}

export function nextOf(messages: readonly Said[]): Next {
	const tasks = new Tasks();
	// While the grid is frozen nobody can be asked: it tries again.
	const refused = new Set(messages.flatMap(({ isError, toolCallId }) => (isError === true ? [toolCallId] : [])));
	for (const message of messages) {
		for (const part of partsOf(message)) {
			if (message.role === "user") {
				tasks.heard(part.text ?? "");
			} else if (message.role === "assistant" && !refused.has(part.id ?? "")) {
				tasks.did(part);
			}
		}
	}
	const { open } = tasks;
	const stands = open.map(
		({ id, plan, back, question }) =>
			`${back.size < plan.helpers.length || question === "open" ? "WAIT" : "DONE"}:${id}`,
	);
	return (
		open.map(stepOf).find((step) => step !== undefined) ?? { words: stands.join(" ") || "Nothing is left to do." }
	);
}
