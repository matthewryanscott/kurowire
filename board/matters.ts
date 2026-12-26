// For whom an agent is at work. What it is on began with something it was given: a person's words, or a task. An answer
// to work it passed on goes back to what it was on when it did, and so does what a subagent of its brings back. Read from
// what was said, so it is tested without a session.

/** What stands for a person's work, and for work nobody can tell the beginning of. Everything else is a task, by its id. */
export const PERSON = "a person";
export const UNKNOWN = "unknown";

/** Something said in a session: given to one of its agents, or that one's last words on it. */
export interface Word {
	/** Higher than of all that was said before, in any conversation of the session. */
	readonly id: number;
	readonly at: number;
	/**
	 * Who gave it: a person, another session's agent, another conversation of this session with a message (`by`) or with
	 * what came of what it was given (`answers`), or something else. `null`: the last words.
	 */
	readonly from: "person" | "agent" | "other" | { readonly by: string } | { readonly answers: string } | null;
	readonly text: string;
}

/** What is known of a conversation, oldest first; `whole`: from its beginning. */
export interface Talk {
	readonly words: readonly Word[];
	readonly whole: boolean;
}

/** Tasks between agents that are named in what was said. `mine`: whether the session gave it; else it was given it. */
export type Named = ReadonlyMap<string, { readonly at: number; readonly mine: boolean }>;

const TASK = /^\[Task (?<id>\w+)\]/u;
const BACK = /^\[(?:Answer to|No answer to|Cancelled:) task (?<id>\w+):/u;
/** What an agent is told once an operator has stopped it: what follows is something else. */
export const STOPPED = "[Stopped]";
/** Each answer of a batch, which comes as one input. */
const BACK_TOGETHER = /^## \[(?:Answer to|No answer to|Cancelled:) task (?<id>\w+):/gmu;

/** The tasks an input names, and whether as answers. */
function namedIn(text: string): { readonly given: readonly string[]; readonly back: readonly string[] } {
	const [task, answer] = [TASK.exec(text)?.groups?.id, BACK.exec(text)?.groups?.id];
	const together = text.startsWith("All ") ? [...text.matchAll(BACK_TOGETHER)] : [];
	return {
		given: task === undefined ? [] : [task],
		back: [...(answer === undefined ? [] : [answer]), ...together.flatMap(({ groups }) => groups?.id ?? [])],
	};
}

/** The tasks that are named in `words`. */
export const tasksNamed = (words: readonly Word[]): string[] =>
	words.flatMap(({ from, text }) => {
		const { given, back } = from === "agent" || from === "other" ? namedIn(text) : { given: [], back: [] };
		return [...given, ...back];
	});

/** Follows what was said back to where it began. */
export class Tracing {
	readonly #main: string;
	readonly #talks: ReadonlyMap<string, Talk>;
	readonly #named: Named;
	readonly #seen = new Set<number>();
	/** What it began with. */
	readonly found = new Set<string>();
	/** The conversations that would have to be known further back to tell. */
	readonly short = new Set<string>();

	constructor(main: string, talks: ReadonlyMap<string, Talk>, named: Named) {
		this.#main = main;
		this.#talks = talks;
		this.#named = named;
	}

	/** Follows what conversation `key` was given from word `first` on: its run. */
	run(key: string, first: number): void {
		const words = this.#talks.get(key)?.words ?? [];
		this.#all(
			words.filter(({ id }) => id >= first),
			key,
		);
	}

	/** Follows what the main conversation was on at `at`. */
	moment(at: number): void {
		const { words, whole } = this.#talks.get(this.#main) ?? { words: [], whole: false };
		const last = words.findLast((word) => word.at <= at);
		// Before anybody said anything to it, it was on nothing.
		if (last !== undefined || !whole) {
			this.#stretch(this.#main, last?.id ?? 0);
		}
	}

	#all(words: readonly Word[], key: string): void {
		const given = words.filter(({ from }) => from !== null);
		if (given.length === 0) {
			this.found.add(UNKNOWN);
		}
		for (const word of given) {
			if (!this.#seen.has(word.id)) {
				this.#seen.add(word.id);
				this.#word(word, key);
			}
		}
	}

	#word({ id, from, text }: Word, key: string): void {
		if (from === "person") {
			this.found.add(PERSON);
		} else if (typeof from === "string") {
			this.#tasks(text);
		} else if (from !== null && "answers" in from) {
			// What it was given before its last words, those that come back here.
			this.#stretch(from.answers, id, 1);
		} else if (from !== null) {
			// It may have waited until this conversation was free: sent at any time since the one before it was read.
			const before = this.#talks.get(key)?.words.findLast((word) => word.id < id && word.from !== null);
			this.#stretch(from.by, id, 0, before?.id);
		}
	}

	#tasks(text: string): void {
		const { given, back } = namedIn(text);
		for (const id of given) {
			this.found.add(id);
		}
		for (const id of back) {
			const task = this.#named.get(id);
			if (task === undefined) {
				this.found.add(UNKNOWN);
			} else if (task.mine) {
				this.moment(task.at);
			} else {
				// It is told that a task of its own is over.
				this.found.add(id);
			}
		}
	}

	/**
	 * Follows what conversation `key` was given up to word `to` since its last words before `since`, `skipped` of those
	 * left out.
	 */
	#stretch(key: string, to: number, skipped = 0, since = to): void {
		const { words, whole } = this.#talks.get(key) ?? { words: [], whole: false };
		const ends = words.flatMap(({ id, from }, at) => (from === null && id <= since ? [at] : []));
		const start = ends.at(-1 - skipped);
		if (start === undefined && !whole) {
			this.short.add(key);
			return;
		}
		this.#all(
			words.slice((start ?? -1) + 1).filter(({ id }) => id <= to),
			key,
		);
	}
}
