// What an agent is at work on, read from its session: which of its conversations run, what waits there, and with whose
// words or task it all began (`board/matters.ts`).

import { idOf, type SessionId, ThingsList, until, withTicks } from "@earendil-works/pi-roam/v1";
import { inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, AgentKind, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { PERSON, STOPPED, type Talk, Tracing, tasksNamed, UNKNOWN, type Word } from "../board/matters.ts";
import { inTurn } from "../lists.ts";
import type { Root } from "../root.ts";
import { KurowireStore } from "../store.ts";
import { sure } from "../sure.ts";
import { mainOf } from "../transcript.ts";
import { stateOf } from "./settling.ts";

type Key = SessionSummary["main"];

/** A conversation at work. */
export interface Going {
	readonly key: Key;
	/** Its run's first entry; `undefined`: Pi didn't write it down. */
	readonly first: number | undefined;
}

/** What an agent does as it is looked at. */
export interface Work {
	/** Its main conversation, if that runs: the one that is given tasks, and that a stop ends. */
	readonly main: Going | undefined;
	/** Its subagents that run. */
	readonly helpers: readonly Going[];
	/** What waits to be read: whether a person wrote some of it, and what others gave. */
	readonly personWaits: boolean;
	readonly unread: readonly string[];
	/**
	 * What the conversations `going` are on, and what the main one was on at each of the moments `at`: tasks by their
	 * ids, `PERSON`, `UNKNOWN`.
	 */
	readonly matters: (going: readonly Going[], at?: readonly number[]) => Promise<ReadonlySet<string>>;
}

/** What of a conversation's view says how it goes: Pi keeps its run in `pi.live`, and what waits in `pi.inbox`. */
interface View {
	readonly docs: {
		readonly "pi.live"?: { readonly run?: { readonly first?: number } };
		readonly "pi.inbox"?: { readonly items: readonly Waiting[] };
	};
}
interface Waiting {
	readonly entry?: { readonly kind: string; readonly data?: unknown };
	readonly content?: string | readonly Part[];
}
interface Part {
	readonly type: string;
	readonly text?: string;
}
interface Entry {
	readonly id: number;
	readonly conversationId: number;
	readonly kind: string;
	readonly data?: unknown;
	readonly model?: readonly {
		readonly role: string;
		readonly content: string | readonly Part[];
		readonly timestamp: number;
		readonly stopReason?: string;
	}[];
}

/** What session `session` does; `undefined`: it can't be asked, and does nothing, as one in Pi's archive. */
export async function workOf(session: SessionId, root: Root): Promise<Work | undefined> {
	if ((await stateOf(session, root)) !== "there") {
		return;
	}
	const main = await mainOf(session, root);
	const busy = await busyIn(session, root);
	const looked = await Promise.all(
		[...new Set([main, ...busy])].map(async (key) => {
			const view = (await until((await feedOf(session, key, root)).view, (now) => now !== null, root)) as View;
			const run = view.docs["pi.live"]?.run;
			const waiting = view.docs["pi.inbox"]?.items ?? [];
			return { key, waiting, going: run === undefined ? undefined : { key, first: run.first } };
		}),
	);
	const [own] = looked;
	return {
		main: sure(own).going,
		helpers: looked.slice(1).flatMap(({ going }) => going ?? []),
		personWaits: looked.some(({ waiting }) => waiting.some(({ entry }) => inputAuthor(entry)?.kind === "person")),
		unread: sure(own).waiting.map(({ content = "", entry }) => saidText(content, entry)),
		matters: (going, at = []) => new Talks(session, main, root).matters(going, at),
	};
}

/** The conversations of session `session` that run, as its worker says it. */
async function busyIn(session: SessionId, root: Root): Promise<Key[]> {
	const { list } = await root.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const { rows } = await until(list, (now) => now.rows.length > 0, root);
	const own = rows.find((row) => row.from === null);
	const thing = sure(own === undefined ? undefined : idOf(AgentKind, own));
	const agent = await root.get(AgentKind.contract, { workspace: session, thing });
	const all = await until(agent.conversations, () => true, root);
	return all.rows.flatMap(({ conversation, run }) => (run.kind === "busy" ? [conversation] : []));
}

const feedOf = async (session: SessionId, conversation: Key, root: Root) =>
	sure(withTicks(await root.get(AgentConversation, { session, conversation }), "read"));

/** What was said in an input, without the block before it that says who did. */
function saidText(content: string | readonly Part[], entry: Waiting["entry"]): string {
	const parts = typeof content === "string" ? [{ type: "text", text: content }] : content;
	const said = inputAuthor(entry) === undefined ? parts : saidParts(parts, entry);
	return said.map(({ text = "" }) => text).join("");
}

const PAGE = 100;
/** How many pages of a session are read to tell, some seconds of them: further back, nobody can. */
const PAGES = 1000;

/** A session's conversations, read as far back as it takes to tell what its work began with. */
class Talks {
	readonly #session: SessionId;
	readonly #main: Key;
	readonly #root: Root;
	readonly #talks = new Map<string, Talk>();
	/** The oldest entry read of each. */
	readonly #oldest = new Map<string, number>();
	/** Those that go on with an input where they were read to: a run that was broken off right before it is over. */
	readonly #startsWithInput = new Set<string>();
	readonly #named = new Map<string, { readonly at: number; readonly mine: boolean }>();
	#pages = 0;

	constructor(session: SessionId, main: Key, root: Root) {
		this.#session = session;
		this.#main = main;
		this.#root = root;
	}

	async matters(going: readonly Going[], at: readonly number[]): Promise<ReadonlySet<string>> {
		while (true) {
			const unread = going.filter(({ key, first }) => !this.#reaches(key, first));
			const tracing = unread.length === 0 ? this.#traced(going, at) : undefined;
			const short = tracing?.short ?? new Set(unread.map(({ key }) => key as string));
			if (tracing !== undefined && (short.size === 0 || tracing.found.has(PERSON))) {
				return tracing.found;
			}
			if (this.#pages >= PAGES) {
				return new Set([UNKNOWN]);
			}
			// biome-ignore lint/performance/noAwaitInLoops: how far it has to go shows once this is read.
			await inTurn(short, (key) => this.#further(key as Key));
		}
	}

	#traced(going: readonly Going[], at: readonly number[]): Tracing {
		const tracing = new Tracing(this.#main, this.#talks, this.#named);
		for (const { key, first } of going) {
			tracing.run(key, first ?? 0);
		}
		for (const each of at) {
			tracing.moment(each);
		}
		return tracing;
	}

	/** Whether conversation `key` was read back to entry `first`; where a run doesn't say its first, to the beginning. */
	#reaches(key: Key, first = 0): boolean {
		return this.#talks.get(key)?.whole === true || (this.#oldest.get(key) ?? Number.POSITIVE_INFINITY) <= first;
	}

	/** Reads one page further back in conversation `key`. */
	async #further(key: Key): Promise<void> {
		this.#pages += 1;
		const before = this.#oldest.get(key);
		const feed = await feedOf(this.#session, key, this.#root);
		const { items, more } = await feed.entries(
			{ order: "descending", limit: PAGE, ...(before === undefined ? {} : { maxEntry: (before - 1) as never }) },
			this.#root,
		);
		const entries = items as readonly Entry[];
		// What a subagent took over from the one it was forked from isn't its own.
		const own = entries.filter(({ conversationId }) => String(conversationId) === key);
		const { words, startsWithInput } = wordsOf(own, this.#startsWithInput.has(key));
		this.#startsWithInput[startsWithInput ? "add" : "delete"](key);
		this.#oldest.set(key, entries[0]?.id ?? 0);
		this.#talks.set(key, {
			words: [...words, ...(this.#talks.get(key)?.words ?? [])],
			whole: !more || own.length < entries.length,
		});
		const { task } = await this.#root.get(KurowireStore, {});
		await inTurn(tasksNamed(words), async (id) => {
			const row = await task({ id }, this.#root);
			if (row !== null) {
				this.#named.set(id, { at: row.task.at, mine: row.task.from === this.#session });
			}
		});
	}
}

/**
 * What counts of a page of a conversation: what it was given, and where its runs ended. Pi writes no end for one that was
 * stopped or failed: it is over where an input follows something broken off. `inputNext`: one follows this page.
 */
function wordsOf(entries: readonly Entry[], inputNext: boolean) {
	const words: Word[] = [];
	let broken: Word | undefined;
	let startsWithInput: boolean | undefined;
	const over = () => {
		if (broken !== undefined) {
			words.push(broken);
			broken = undefined;
		}
	};
	for (const entry of entries) {
		const word = wordOf(entry);
		if (word === "goes on") {
			broken = undefined;
			startsWithInput ??= false;
		} else if (word?.from === null && word.text === BROKEN) {
			broken = word;
			startsWithInput ??= false;
		} else if (word !== undefined) {
			over();
			words.push(word);
			startsWithInput ??= word.from !== null;
		}
	}
	if (inputNext) {
		over();
	}
	return { words, startsWithInput: startsWithInput ?? inputNext };
}

/** The text of an end that may be none: a step that was broken off is tried again, unless its run is over. */
const BROKEN = "";

/** What an entry says that counts, or that its run goes on; `undefined`: nothing. */
function wordOf(entry: Entry): Word | "goes on" | undefined {
	const message = entry.model?.[0];
	if (message === undefined) {
		return undefined;
	}
	const { role, content, stopReason, timestamp: at } = message;
	const { id } = entry;
	const text = saidText(content, entry);
	if (role === "assistant") {
		if (typeof content !== "string" && content.some(({ type }) => type === "toolCall")) {
			return "goes on";
		}
		const isBroken = stopReason === "aborted" || stopReason === "error";
		return { id, at, from: null, text: isBroken ? BROKEN : text || "Nothing." };
	}
	if (role === "toolResult") {
		return isAborted(entry.data) ? { id, at, from: null, text: BROKEN } : "goes on";
	}
	const author = inputAuthor(entry);
	switch (author?.kind) {
		case undefined:
			return undefined;
		case "person":
		case "agent":
			return { id, at, from: author.kind, text };
		case "plugin":
			return { id, at, from: text.startsWith(STOPPED) ? null : "other", text };
		case "subagent":
			return { id, at, from: { answers: author.conversation }, text };
		case "conversation":
			return { id, at, from: { by: author.conversation }, text };
	}
}

/** Whether a tool's result says that a stop ended it. */
const isAborted = (data: unknown): boolean =>
	((data as { readonly diagnostics?: readonly { readonly code?: string }[] } | null)?.diagnostics ?? []).some(
		({ code }) => code === "aborted",
	);
