// The end of an agent's conversation: its last rows, as Pi's transcript has them, and what the work came to. The agent's own
// process says it as a run of its ends (`telling.ts`), the server keeps it (`store.ts`), and a card shows it without
// starting anybody (`still.tsx`).

import { arr, bool, EpochMs, epochOf, int, lit, obj, oneOf, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { ConversationKey, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import type { AssistantMessage, ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { answerIn, glimpseOf, PAST, toldIn } from "../glimpses.ts";

/** The most letters that are kept of one text that was asked, from its beginning; and of all texts, from the end. */
const ASKED = 1500;
const ALL = 8000;
/** Less than this of a text is no use. */
const LEAST = 400;
/** The most rows. */
const ROWS = 40;

/** Who asked: `id` is the person's, or the session's of an agent; "" for anybody else. */
const By = obj({ kind: oneOf("person", "agent", "subagent", "conversation", "plugin"), id: str(), name: str() });
export type By = Static<typeof By>;

/** A tool, and how often it was used. */
const Deed = obj({ tool: str(), times: int() });
export type Deed = Static<typeof Deed>;

/** `more`: there was more of it than is kept. */
const KEPT = { text: str(), more: bool() };
const Row = union([
	obj({ kind: lit("asked"), at: EpochMs, by: By, ...KEPT }),
	/**
	 * What it did between two texts: its tools in the order it came to them, those its scripts used, `inside`, and how many
	 * steps it were, its thoughts among them.
	 */
	obj({
		kind: lit("did"),
		tools: arr(Deed),
		inside: arr(Deed),
		steps: int(),
		failed: int(),
		from: EpochMs,
		to: EpochMs,
	}),
	/** `final`: its answer; else what it said on the way. */
	obj({ kind: lit("said"), at: EpochMs, final: bool(), ...KEPT }),
	/** It ended without an answer: its answer failed, its run did, or somebody stopped it; `why`: in the words of whoever says so. */
	obj({ kind: lit("ended"), how: oneOf("answer", "run", "stopped"), why: str() }),
]);
export type Row = Static<typeof Row>;

export const End = obj({
	/** Which of the session's conversations it is the end of: the main one, which may be another later. */
	conversation: ConversationKey,
	/** When that run was over: what is said to the agent after that isn't in here. */
	at: EpochMs,
	past: obj(PAST),
	rows: arr(Row),
	/** Whether there is something before these. */
	before: bool(),
});
export type End = Static<typeof End>;

/** Where a line that opens or closes a piece of code begins. */
const FENCE = /^\s*(?:`{3,}|~{3,})/u;

/** The lines of `text`: where each begins, whether a paragraph, a list or code does there, and what opened the code it is in. */
function linesOf(text: string) {
	let at = 0;
	let open = "";
	let isAfterGap = true;
	return text.split("\n").map((line) => {
		const one = { at, open, isStart: isAfterGap && open === "" && line.trim() !== "" };
		if (FENCE.test(line)) {
			open = open === "" ? `${line}\n` : "";
		}
		isAfterGap = line.trim() === "";
		at += line.length + 1;
		return one;
	});
}

/** The end of `text`, of about `most` letters at most, from where a paragraph, a list or a piece of code of it begins. */
export function endOfText(text: string, most: number): { readonly text: string; readonly more: boolean } {
	if (text.length <= most) {
		return { text, more: false };
	}
	const late = linesOf(text).filter(({ at }) => at >= text.length - most);
	// Where none begins so late it is cut in the middle of one, and code is opened anew.
	const from = late.find(({ isStart }) => isStart) ?? late[0] ?? { at: text.length - most, open: "" };
	return { text: from.open + text.slice(from.at), more: true };
}

/** Who said what entry `entry` says to the agent; `undefined`: it says nothing to it. */
function byOf(entry: EntryRecord): By | undefined {
	const by = inputAuthor(entry as never);
	if (by === undefined) {
		return undefined;
	}
	const { kind, name } = by;
	const other = kind === "agent" ? by.session : "";
	return { kind, name, id: kind === "person" ? by.person : other };
}

/** What makes the agent forget what was before: Pi marks it, and what follows stands by itself. */
const ANEW = /^pi\.(?:compaction|reset)$/u;

/** How often each of `tools` comes, in the order they come first. */
function deedsOf(tools: readonly string[]): Deed[] {
	const times = new Map<string, number>();
	for (const tool of tools) {
		times.set(tool, (times.get(tool) ?? 0) + 1);
	}
	return [...times].map(([tool, often]) => ({ tool, times: often }));
}

/** Whether the call whose result `entry` is was cut off as somebody stopped the agent: it didn't fail then. */
function isCut({ data }: EntryRecord): boolean {
	const { diagnostics } = (data ?? {}) as { readonly diagnostics?: readonly { readonly code: string }[] };
	const last = diagnostics?.at(-1)?.code;
	return last === "aborted" || last === "abandoned";
}

type Without = Extract<Row, { kind: "ended" }>["how"];

/** The rows a conversation makes, in order. */
class Rows {
	readonly all: Row[] = [];
	/** Whether there was something before the first of them. */
	before = false;
	#tools: string[] = [];
	#inside: string[] = [];
	#steps = 0;
	#failed = 0;
	#from = 0;
	#to = 0;

	add(entry: EntryRecord): void {
		const by = byOf(entry);
		const told = by === undefined ? undefined : toldIn(entry);
		if (by !== undefined && told !== undefined) {
			this.#flush();
			const { text, at } = told;
			this.all.push({ kind: "asked", at: epochOf(at), by, text: text.slice(0, ASKED), more: text.length > ASKED });
		} else if (ANEW.test(entry.kind)) {
			this.#flush();
			this.all.length = 0;
			this.before = true;
		} else {
			this.#answer(answerIn(entry));
			const result = entry.model?.find((message) => message.role === "toolResult");
			// A script's result lists what it used.
			const used = (result?.details as { readonly calls?: readonly { readonly name: string }[] } | undefined)?.calls;
			this.#inside.push(...(used ?? []).map(({ name }) => name));
			this.#failed += result?.isError === true && !isCut(entry) ? 1 : 0;
			this.#to = Math.max(this.#to, result?.timestamp ?? 0);
		}
	}

	#answer(message: AssistantMessage | undefined): void {
		if (message === undefined) {
			return;
		}
		const { content, stopReason, timestamp } = message;
		const calls = content.flatMap((part) => (part.type === "toolCall" ? part.name : []));
		// Pi has its thoughts first, then its words, then what it does.
		this.#steps += content.some((part) => part.type === "thinking" && part.thinking.trim() !== "") ? 1 : 0;
		const text = content.flatMap((part) => (part.type === "text" ? part.text : [])).join("\n\n");
		if (text.trim() !== "") {
			this.#flush();
			this.all.push({ kind: "said", at: epochOf(timestamp), final: calls.length === 0, text, more: false });
		}
		this.#steps += calls.length;
		this.#tools.push(...calls);
		if (this.#steps > 0) {
			this.#from ||= timestamp;
			this.#to = Math.max(this.#to, timestamp);
		}
		if (stopReason === "aborted" || stopReason === "error") {
			this.ended(stopReason === "aborted" ? "stopped" : "answer", message.errorMessage ?? "");
		}
	}

	#flush(): void {
		if (this.#steps > 0) {
			this.all.push({
				kind: "did",
				tools: deedsOf(this.#tools),
				inside: deedsOf(this.#inside),
				steps: this.#steps,
				failed: this.#failed,
				from: epochOf(this.#from),
				to: epochOf(this.#to),
			});
		}
		[this.#tools, this.#inside] = [[], []];
		[this.#steps, this.#failed, this.#from, this.#to] = [0, 0, 0, 0];
	}

	/** It was over without an answer; once, however often it is said. */
	ended(how: Without, why: string): void {
		this.#flush();
		if (this.all.at(-1)?.kind !== "ended") {
			this.all.push({ kind: "ended", how, why: how === "stopped" ? "" : why });
		}
	}

	/** The last of them, as much as is kept; the first one may be the end of a longer one. */
	end(): Pick<End, "rows" | "before"> {
		this.#flush();
		let left = ALL;
		const rows: Row[] = [];
		for (const row of this.all.toReversed()) {
			const long = "text" in row ? row.text.length : 0;
			if ((long > left && left < LEAST) || rows.length === ROWS) {
				return { rows, before: true };
			}
			rows.unshift(row.kind === "said" ? { ...row, ...endOfText(row.text, left) } : row);
			left = Math.max(0, left - long);
		}
		return { rows, before: this.before };
	}
}

interface Ending {
	readonly conversation: ConversationKey;
	/** Why the run failed, where it did without an answer. */
	readonly failed?: string | undefined;
	/** When, where that is known for sure. */
	readonly at?: number;
	/** Whether `entries` begin where the conversation does. */
	readonly isWhole: boolean;
}

/** The end of a conversation in which nothing runs. */
export function endOf(
	{ docs, entries }: Pick<ConversationView, "docs" | "entries">,
	{ conversation, failed, at, isWhole }: Ending,
): End {
	const { job, startedAt, endedAt, using, tokens, cost } = glimpseOf({ docs, entries });
	const all = new Rows();
	all.before = !isWhole;
	for (const entry of entries) {
		all.add(entry);
	}
	if (failed !== undefined) {
		all.ended("run", failed);
	}
	const last = all.all.findLast((row) => row.kind === "said" || row.kind === "asked");
	const isOver = at ?? (last !== undefined && "at" in last ? last.at : 0);
	return {
		conversation,
		at: epochOf(isOver),
		past: { job, startedAt, endedAt: endedAt || isOver, using: [...using], tokens, cost },
		...all.end(),
	};
}
