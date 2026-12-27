// What runs on without its agent, as the grid knows it. Data only.

import {
	arr,
	bool,
	EpochMs,
	int,
	nullable,
	num,
	obj,
	oneOf,
	opt,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";

/** `ended`: it is over, and nobody can tell how. `done`, `failed`: its agent said so. `stopped`: a person did that. */
export const RunState = oneOf("running", "ended", "done", "failed", "stopped");
export type RunState = Static<typeof RunState>;

/** What everybody who sees the grid sees: that something runs, whose it is and since when. */
export const Run = obj({
	id: str(),
	session: SessionId,
	at: EpochMs,
	state: RunState,
	endedAt: nullable(EpochMs),
	/** How far it is, as its agent said. */
	progress: nullable(num({ min: 0, max: 1 })),
	/** Somebody said that it isn't to be counted: a server that stays. */
	hidden: bool(),
});
export type Run = Static<typeof Run>;

/** What it is, for those who may read its agent's conversation. */
export const RunWords = obj({
	id: str(),
	name: str(),
	command: str(),
	folder: str(),
	/** The file its output goes to; `""`: nowhere one can read. */
	log: str(),
	/** The terminal of Pi's that it runs in; `""`: none. */
	terminal: str(),
	/** The last line it wrote. */
	line: str(),
});
export type RunWords = Static<typeof RunWords>;

/** What an agent says of what it left running. */
export const RunNote = obj({
	/** Which one, by its name; left out: the one begun last. */
	run: opt(str({ max: 200 })),
	name: opt(str({ min: 1, max: 60 })),
	progress: opt(num({ min: 0, max: 1 })),
	/** How it ended. */
	state: opt(oneOf("done", "failed")),
	/** Whether it is told when that ends. */
	wake: opt(bool()),
});
export type RunNote = Static<typeof RunNote>;

/** As it is kept. */
export const Kept = obj({
	run: Run,
	words: RunWords,
	/** Its agent is told of its end. */
	wake: bool(),
	/** Its processes when it was looked at last. */
	pids: arr(int()),
});
export type Kept = Static<typeof Kept>;

/** What of one is another way from now on; the rest stays as somebody else may have written it meanwhile. */
export const Change = obj({
	id: str(),
	/** Only while it is so still. */
	was: opt(RunState),
	state: opt(RunState),
	endedAt: opt(nullable(EpochMs)),
	progress: opt(num({ min: 0, max: 1 })),
	hidden: opt(bool()),
	name: opt(str()),
	line: opt(str()),
	wake: opt(bool()),
	pids: opt(arr(int())),
});
export type Change = Static<typeof Change>;

export function changed({ run, words, ...kept }: Kept, to: Change): Kept {
	const { state = run.state, endedAt = run.endedAt, progress = run.progress, hidden = run.hidden } = to;
	const { name = words.name, line = words.line, wake = kept.wake, pids = kept.pids } = to;
	return { run: { ...run, state, endedAt, progress, hidden }, words: { ...words, name, line }, wake, pids };
}
