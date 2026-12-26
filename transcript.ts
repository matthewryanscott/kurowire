// What the engine reads of a session: whether it works, and what was said in it, as the server.

import { type SessionId, until, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import type { Said } from "./board/answers.ts";
import type { Root } from "./root.ts";
import { sure } from "./sure.ts";

/** A session's run as its row says it. */
export interface Run {
	readonly state: "working" | "failed" | "stopped" | "idle" | "new";
	readonly reason: string;
	readonly touchedAt: number;
}

export function runOf(activity: { attention: string; touchedAt: number; summary: unknown } | undefined): Run {
	const summary = (activity?.summary ?? null) as SessionSummary | null;
	const touchedAt = activity?.touchedAt ?? 0;
	if (summary === null) {
		return { state: "new", reason: "", touchedAt };
	}
	const state = summary.run === "busy" || activity?.attention === "working" ? "working" : summary.run;
	return { state, reason: summary.reason ?? "", touchedAt };
}

export async function runNow(session: SessionId, root: Root): Promise<Run> {
	const place = await root.get(Workspace, { workspace: session });
	const present = withTicks(place, "present");
	if (present === undefined) {
		return runOf(undefined);
	}
	return runOf(await until(present.activity, () => true, root));
}

const PAGE = 100;
/** How far back a task's input is looked for. */
const PAGES = 6;

interface Entry {
	readonly id: number;
	readonly kind: string;
	readonly model?: readonly {
		readonly role: string;
		readonly content: string | readonly { readonly type: string; readonly text?: string }[];
		readonly timestamp: number;
	}[];
}

/** What is read of a conversation; `undefined`: it may not be. */
const feedOf = async (session: SessionId, conversation: SessionSummary["main"], root: Root) =>
	withTicks(await root.get(AgentConversation, { session, conversation }), "read");

/** What session `session`'s main conversation said, oldest first, back to an input `found` takes (or a bound). */
export async function saidIn(
	session: SessionId,
	conversation: SessionSummary["main"],
	found: (text: string) => boolean,
	root: Root,
): Promise<Said[]> {
	const feed = await feedOf(session, conversation, root);
	if (feed === undefined) {
		return [];
	}
	let said: Said[] = [];
	let before: number | undefined;
	for (let page = 0; page < PAGES; page++) {
		// biome-ignore lint/performance/noAwaitInLoops: where a page starts is known from the one before it.
		const { items, more } = await feed.entries(
			{ order: "descending", limit: PAGE, ...(before === undefined ? {} : { maxEntry: (before - 1) as never }) },
			root,
		);
		// By their ids, whichever way round a page comes.
		const entries = [...(items as Entry[])].sort((a, b) => a.id - b.id);
		const earlier = entries.map(saidBy).filter((one) => one !== undefined);
		said = [...earlier, ...said];
		before = entries[0]?.id;
		if (!more || before === undefined || before <= 1) {
			break;
		}
		if (earlier.some((one) => one.kind === "input" && found(one.text))) {
			break;
		}
	}
	return said;
}

function saidBy(entry: Entry): Said | undefined {
	const message = entry.model?.[0];
	if (message === undefined) {
		return undefined;
	}
	const parts = typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content;
	const text = parts.map((part) => (part.type === "text" ? (part.text ?? "") : "")).join("");
	if (message.role === "user") {
		return { kind: "input", from: senderOf(entry), text, at: message.timestamp };
	}
	// A final answer: words, and no tool still to run.
	const steps = parts.some((part) => part.type === "toolCall");
	return message.role === "assistant" && !steps && text.trim() !== "" ? { kind: "answer", text } : undefined;
}

/** Which agent or plugin gave an agent an input, by its id or name; `null`: a person did. */
function senderOf(entry: Entry): string | null {
	const author = inputAuthor(entry as never);
	if (author?.kind === "agent") {
		return author.session;
	}
	return author?.kind === "plugin" ? author.plugin : null;
}

/** The conversation of session `session` that a person sees first, and that its tasks are given in. */
export async function mainOf(session: SessionId, root: Root): Promise<SessionSummary["main"]> {
	const place = withTicks(await root.get(Workspace, { workspace: session }), "present");
	if (place === undefined) {
		return ROOT_MAIN;
	}
	// Sent only while followed: one look.
	const { summary } = await until(place.activity, () => true, root);
	return (summary as SessionSummary | null)?.main ?? ROOT_MAIN;
}

/** What an agent at work is on. */
export interface Work {
	/** Whether a person's message started this run, was read in it, or waits to be. */
	readonly withPerson: boolean;
	/** What others gave it that it hasn't read. */
	readonly unread: readonly string[];
}

/** What of a conversation's view says how its run goes: Pi keeps the run in `pi.live`, and what waits in `pi.inbox`. */
interface Going {
	readonly docs: {
		readonly "pi.live"?: { readonly run?: { readonly first?: number } };
		readonly "pi.inbox"?: { readonly items: readonly Waiting[] };
	};
}
interface Waiting {
	readonly entry?: { readonly kind: string; readonly data?: unknown };
	readonly content?: unknown;
}

/** What session `session` works on now; `undefined`: nothing runs there. */
export async function workOf(session: SessionId, root: Root): Promise<Work | undefined> {
	const conversation = await mainOf(session, root);
	const feed = sure(await feedOf(session, conversation, root));
	const { docs } = (await until(feed.view, (view) => view !== null, root)) as Going;
	const run = docs["pi.live"]?.run;
	if (run === undefined) {
		return undefined;
	}
	const waiting = docs["pi.inbox"]?.items ?? [];
	return {
		withPerson: waiting.some(({ entry }) => isPersons(entry)) || (await heardPerson(feed, run.first, root)),
		unread: waiting.map(({ content }) => JSON.stringify(content ?? "")),
	};
}

const isPersons = (entry: Waiting["entry"]) => inputAuthor(entry)?.kind === "person";

/** Whether a person wrote in a conversation from entry `first` on; where a run doesn't say its first, ever. */
async function heardPerson(
	feed: NonNullable<Awaited<ReturnType<typeof feedOf>>>,
	first: number | undefined,
	root: Root,
): Promise<boolean> {
	let from = first;
	while (true) {
		// biome-ignore lint/performance/noAwaitInLoops: where a page starts is known from the one before it.
		const { items, more } = await feed.entries(
			{ order: "ascending", limit: PAGE, ...(from === undefined ? {} : { minEntry: from as never }) },
			root,
		);
		const entries = items as (Entry & { readonly data?: unknown })[];
		if (entries.some(isPersons)) {
			return true;
		}
		const last = entries.at(-1);
		if (!more || last === undefined) {
			return false;
		}
		from = last.id + 1;
	}
}
