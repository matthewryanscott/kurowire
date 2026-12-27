// What came of what an agent was told, read on its session's worker. Pi alone knows for sure which of an agent's words
// answer what: it keeps that with each input.

import { AssistantEntry } from "@earendil-works/pi-roam/v1";
import { conversationKey, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { type ConversationId, LiveDoc, type Tx } from "@earendil-works/pi-roam/v1/worker";
import { runMarked, type Span, type Stand } from "./board/answers.ts";

export type Entry = Awaited<ReturnType<Tx["scanEntries"]>>["items"][number];
type EntryId = Entry["id"];

/** How many entries are read at a time. */
const PAGE = 100;

export const timeOf = (entry: Pick<Entry, "model"> | undefined): number | undefined => entry?.model?.[0]?.timestamp;

/** The words of an answer. */
function wordsOf(entry: Pick<Entry, "model"> | undefined): string {
	const message = entry?.model?.[0];
	return message?.role === "assistant"
		? message.content.map((part) => (part.type === "text" ? part.text : "")).join("")
		: "";
}

/** The first entry of conversation `id` after `entry` that `is` one looked for. */
async function firstAfter(
	tx: Tx,
	id: ConversationId,
	entry: EntryId,
	is: (one: Entry) => boolean,
): Promise<Entry | undefined> {
	let from = entry;
	while (true) {
		const query = { conversationId: id, order: "ascending", minEntryId: (from + 1) as EntryId } as const;
		// biome-ignore lint/performance/noAwaitInLoops: where a page starts is known from the one before it.
		const { items } = await tx.scanEntries(query, PAGE);
		const found = items.find(is);
		const last = items.at(-1);
		if (found !== undefined || last === undefined || items.length < PAGE) {
			return found;
		}
		from = last.id;
	}
}

const isInput = (entry: Entry) => inputAuthor(entry) !== undefined;

/** Whether a run ended with `entry`: words, and no tool still to run. */
function isLast(entry: Entry): boolean {
	const message = entry.model?.[0];
	return (
		message?.role === "assistant" &&
		message.stopReason !== "error" &&
		message.stopReason !== "aborted" &&
		message.content.every(({ type }) => type !== "toolCall")
	);
}

/** What carries work to a subagent and its answer back, while either is on its way (Pi's subagents plugin). */
const CARRIER = "pi.subagents.reporter";
const GOING = ["pending", "running", "waiting", "sleeping"] as const;

/** Whether a subagent has yet to report. */
export async function awaitsSubagent(tx: Tx): Promise<boolean> {
	for (const status of GOING) {
		// biome-ignore lint/performance/noAwaitInLoops: a commit reads one thing at a time.
		if ((await tx.scanTasks({ kind: CARRIER, status }, 1)).items.length > 0) {
			return true;
		}
	}
	return false;
}

/** The subagents of conversation `id` that did something from entry `from` to entry `to`, as their reports name them. */
async function subagentsIn(tx: Tx, id: ConversationId, from: EntryId, to: EntryId): Promise<ReadonlySet<string>> {
	const found = new Set<string>();
	const { items } = await tx.scanConversations({ ownerConversationId: id }, PAGE);
	for (const each of items) {
		const query = { conversationId: each.id, order: "ascending", minEntryId: from, maxEntryId: to } as const;
		// biome-ignore lint/performance/noAwaitInLoops: a commit reads one thing at a time.
		if ((await tx.scanEntries(query, 1)).items.length > 0) {
			found.add(conversationKey(each.id));
		}
	}
	return found;
}

/** How the input `request` of conversation `id` stands; `undefined`: there is none. */
export async function standOf(tx: Tx, id: ConversationId, request: string): Promise<Stand | undefined> {
	const first = runMarked(request);
	if (first !== undefined) {
		const last = await firstAfter(tx, id, first as EntryId, isLast);
		return last === undefined ? unanswered(tx, id) : answered(tx, id, first as EntryId, last.id);
	}
	const input = await tx.submissionByRequest(id, request);
	if (input?.type !== "input") {
		return undefined;
	}
	if (input.status === "unanswered") {
		return { kind: "ended", reason: input.reason, read: input.entry !== undefined };
	}
	if (input.status === "done") {
		return answered(tx, id, input.entry, input.answer);
	}
	const live = await tx.doc(LiveDoc, id);
	return input.status === "queued" && live.run === undefined
		? { kind: "left", reason: live.runFailure?.reason ?? "" }
		: { kind: "waits" };
}

/** The first report after entry `after` of conversation `id` by one of `subagents`. */
function reportOf(tx: Tx, id: ConversationId, after: EntryId, subagents: ReadonlySet<string>) {
	return firstAfter(tx, id, after, (one) => {
		const author = inputAuthor(one);
		return author?.kind === "subagent" && subagents.has(author.conversation);
	});
}

/**
 * What came of input `entry` of conversation `id`, whose run ended with `first`. One that had a subagent at work isn't
 * through with it before that has reported, and then its words on the report are what counts.
 */
async function answered(tx: Tx, id: ConversationId, entry: EntryId, first: EntryId): Promise<Stand> {
	const spans: Span[] = [];
	let [from, answer] = [entry, first];
	while (true) {
		// biome-ignore-start lint/performance/noAwaitInLoops: each step starts where the one before it ended.
		const next = await firstAfter(tx, id, answer, isInput);
		spans.push({ from: timeOf(await tx.entry(from)) ?? 0, to: timeOf(next) ?? null });
		const subagents = await subagentsIn(tx, id, from, answer);
		if (subagents.size > 0 && (await awaitsSubagent(tx))) {
			return { kind: "waits" };
		}
		const report = subagents.size === 0 ? undefined : await reportOf(tx, id, answer, subagents);
		if (report === undefined) {
			return { kind: "answered", spans, words: wordsOf(await tx.entry(AssistantEntry, answer)), entry: answer };
		}
		const last = await firstAfter(tx, id, report.id, isLast);
		// biome-ignore-end lint/performance/noAwaitInLoops: each step starts where the one before it ended.
		if (last === undefined) {
			return unanswered(tx, id);
		}
		[from, answer] = [report.id, last.id];
	}
}

/** How a run stands that has no last words: it goes on, or ended without. */
async function unanswered(tx: Tx, id: ConversationId): Promise<Stand> {
	const { run, runFailure } = await tx.doc(LiveDoc, id);
	return run === undefined ? { kind: "ended", reason: runFailure?.reason ?? "", read: true } : { kind: "waits" };
}
