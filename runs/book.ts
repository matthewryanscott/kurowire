// What the page knows of each run beyond that it runs: what it is, and what it wrote last. Asked for every few seconds
// while the page is looked at; the grid itself says at once that something runs, or doesn't any more.

import { BACKGROUND_CONTEXT, type SessionId } from "@earendil-works/pi-roam/v1";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { type Data, type Read, useKurowire, useStill } from "../kurowire.ts";
import { CORE } from "../shapes.ts";
import { useNow } from "../stores/now.ts";
import { Signal } from "../stores/signal.ts";
import { useStatus } from "../stores/statuses.ts";
import type { Run, RunWords } from "./shape.ts";

export class RunBook extends Signal {
	#words: ReadonlyMap<string, RunWords> = new Map();
	/** Changes with every change. */
	version = 0;

	#read: Read | undefined;
	#isLooking = false;

	/** By what it is read from now on. */
	use(read: Read | undefined): void {
		this.#read = read;
	}

	/** What run `id` wrote last; `undefined`: it couldn't be read. */
	async lastOf(id: string): Promise<string | undefined> {
		const said = await this.#read?.readRun({ id }, BACKGROUND_CONTEXT).catch(() => undefined);
		return said?.text;
	}
	/** Reads what each is; it stays as it was where that can't be read just now. */
	async look(): Promise<void> {
		if (this.#read === undefined || this.#isLooking) {
			return;
		}
		this.#isLooking = true;
		const all = await this.#read.lookAtRuns({}, BACKGROUND_CONTEXT).catch(() => undefined);
		this.#isLooking = false;
		if (all !== undefined) {
			this.set(all);
		}
	}
	of(id: string): RunWords | undefined {
		return this.#words.get(id);
	}
	set(all: readonly RunWords[]): void {
		const next = new Map(all.map((each) => [each.id, each] as const));
		if (JSON.stringify([...next.values()]) !== JSON.stringify([...this.#words.values()])) {
			this.#words = next;
			this.version += 1;
			this.tell();
		}
	}
}

const EVERY = 5000;

/** The page's book of runs, kept up while the page is there. */
export function useRunBook(read: Read | undefined, runs: Data["runs"]): RunBook {
	const [book] = useState(() => new RunBook());
	const changed = runs.map(({ id, state }) => `${id} ${state}`).join();
	// biome-ignore lint/correctness/useExhaustiveDependencies: another one is looked up at once.
	useEffect(() => {
		book.use(read);
		const look = async () => {
			if (document.visibilityState === "visible") {
				await book.look();
			}
		};
		void look();
		const timer = setInterval(() => void look(), EVERY);
		return () => clearInterval(timer);
	}, [read, book, changed]);
	return book;
}

/** What run `id` is called; for whom may not know, that there is something. */
export const nameIn = (book: RunBook, id: string): string => book.of(id)?.name || "Something";

export const isRunning = ({ state, hidden }: Run): boolean => state === "running" && !hidden;

/**
 * What of `runs` agent `id` has to show for itself: what runs, and what ended since anybody asked it for something. Those
 * that run come first.
 */
export function runsOfAgent(runs: readonly Run[], touchedAt: number, id: string): readonly Run[] {
	return runs
		.filter((run) => run.session === id && (isRunning(run) || (!run.hidden && (run.endedAt ?? 0) > touchedAt)))
		.toSorted((a, b) => Number(isRunning(b)) - Number(isRunning(a)));
}

const NONE: readonly Run[] = [];
/** The same for its card, rendered for that alone. */
export function useRunsOf(id: SessionId): readonly Run[] {
	const { now, statuses } = useStill();
	const all = useNow(now, ({ data }) => data.runs);
	const { touchedAt } = useStatus(statuses, id);
	return useMemo(() => {
		const own = runsOfAgent(all, touchedAt, id);
		return own.length === 0 ? NONE : own;
	}, [all, touchedAt, id]);
}

/** What run `id` is, rendered again as that changes. */
export const useWords = (book: RunBook, id: string): RunWords | undefined =>
	useSyncExternalStore(book.subscribe, () => book.of(id));

/** The sector a run is counted in: its agent's, or the project's own once that is off the grid. */
export const sectorOfRun = ({ agents }: Pick<Data, "agents">, { session }: Run): string =>
	agents.find(({ id }) => id === session)?.sector ?? CORE;

/** All that runs of agents `ids`, those left out of the count too, with what each is called. */
export function useRunning(ids: readonly string[]): readonly { readonly run: Run; readonly name: string }[] {
	const { data, book } = useKurowire();
	useSyncExternalStore(book.subscribe, () => book.version);
	return data.runs
		.filter(({ session, state }) => state === "running" && ids.includes(session))
		.map((run) => ({ run, name: nameIn(book, run.id) }));
}
