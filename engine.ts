// What goes on without anyone asking: a task's answer is brought back as soon as it is one, and daemons go off by the
// clock. The engine follows the sessions with an open task (their rows' run state, which their workers report) and looks
// again every few seconds, so nothing depends on one event; all it needs is in the store, so it goes on after a restart
// where it was.

import {
	type Context,
	contribute,
	type EpochMs,
	epochNow,
	reportError,
	type SessionId,
	sleep,
	type ThingId,
	untilAborted,
	Workspace,
	withCancel,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "./as-server.ts";
import { type Came, cameTo, endsWithStop, type Stand } from "./board/answers.ts";
import { nextTime } from "./board/daemons.ts";
import { agentOf } from "./board.ts";
import { Queue } from "./contract.ts";
import { bringBack, type End, ended, give, kurowireAuthor, requestsOf, say } from "./deliver.ts";
import { inTurn } from "./lists.ts";
import { settleAll, settleBack } from "./ops/settling.ts";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost, Root } from "./root.ts";
import type { Daemon, Task } from "./shapes.ts";
import { boardOf, edit, everyBoard, type Given, KurowireStore, whole } from "./store.ts";
import { sure } from "./sure.ts";
import { MINUTE } from "./time.ts";
import { runNow, runOf } from "./transcript.ts";

/** How often everything open is looked at again, and the clock read. */
const LOOK_MS = 5000;
/** How long after a task was written down its taker may not have it yet. */
const GRACE_MS = 6000;
/** How long an agent that nothing is new of isn't asked again: that would keep its worker awake. */
const QUIET_MS = MINUTE;
/** How many tasks are read at a time. */
const PAGE = 500;
/** The most open tasks looked after at once. */
const LIVE_MAX = 2000;
/** A turn missed by longer than this (the Pi was off) is left out. */
const LATE_MS = 10 * MINUTE;

interface Live {
	readonly grid: ThingId;
	readonly task: Task;
}

export function serveEngine(host: PluginHost): void {
	contribute(host, kurowirePlugin.id("engine"), (self) => {
		const runtime = self.registry(ServerRuntime);
		const live = self.liveQuery(self.get(KurowireStore, {}).tasks.live, {}, { first: LIVE_MAX });
		self.onLive(async (ctx) => {
			const engine = new Engine(
				ctx,
				(run, within) => runAsServer(runtime.value.host, run, within),
				() => live.value.rows,
			);
			const watch = await live.watch(ctx);
			engine.sync(watch.value.rows);
			watch.start(async (call) => {
				if (call.kind === "value") {
					engine.sync(call.value.rows);
				}
			});
			try {
				await engine.run();
			} finally {
				engine.stop();
				await watch.stop();
			}
		});
	});
}

type AsServer = <T>(run: (root: Root) => Promise<T>, within: Context) => Promise<T>;

/** Looks after open tasks and daemons while `ctx`, the server's life, goes on. */
class Engine {
	readonly #ctx: Context;
	readonly #asServer: AsServer;
	/** The open tasks now, and those ended and not brought back. */
	readonly #rows: () => readonly Live[];
	/** Sessions looked at now, one look at a time; one asked for meanwhile follows it. */
	readonly #looking = new Map<SessionId, "once" | "again">();
	/** Sessions followed, each with what ends that. */
	readonly #followed = new Map<SessionId, () => void>();
	/** Sessions whose tasks all go on, each with what was known of it then. */
	readonly #quiet = new Map<SessionId, { readonly news: string; readonly at: number }>();

	constructor(ctx: Context, asServer: AsServer, rows: () => readonly Live[]) {
		this.#ctx = ctx;
		this.#asServer = asServer;
		this.#rows = rows;
	}

	get #over(): boolean {
		return this.#ctx.abortSignal?.aborted === true;
	}

	/** Goes on until the server ends: every few seconds everything is looked at again, and the clock is read. */
	async run(): Promise<void> {
		try {
			await this.#guarded("settling who left while the server was off", () => this.#asServer(settleAll, this.#ctx));
			while (!this.#over) {
				// biome-ignore lint/performance/noAwaitInLoops: it is a clock.
				await sleep(LOOK_MS, this.#ctx);
				this.sync(this.#rows());
				await this.#guarded("settling who is back from the archive", () => this.#asServer(settleBack, this.#ctx));
				await this.#guarded("running daemons", () => this.#asServer(runDaemons, this.#ctx));
			}
		} catch (error) {
			if (!this.#over) {
				throw error;
			}
		}
	}

	/** Follows whoever has an open task of `rows`, looks at each of them, and brings back what ended. */
	sync(rows: readonly Live[]): void {
		const sessions = new Set(rows.filter(isOpen).map(({ task }) => task.to));
		for (const [session, stop] of this.#followed) {
			if (!sessions.has(session)) {
				stop();
				this.#followed.delete(session);
				this.#quiet.delete(session);
			}
		}
		for (const session of sessions) {
			if (!this.#followed.has(session)) {
				this.#follow(session);
			}
		}
		// A change of the open ones may let another go on: a taker waits for its own helpers.
		for (const { task } of rows) {
			void this.#look(task.state === "open" ? task.to : task.from);
		}
		void this.#guarded("bringing answers back", () => this.#asServer((root) => deliverEnded(rows, root), this.#ctx));
	}

	stop(): void {
		for (const stop of this.#followed.values()) {
			stop();
		}
	}

	async #look(session: SessionId): Promise<void> {
		if (this.#looking.has(session)) {
			this.#looking.set(session, "again");
			return;
		}
		let again = true;
		while (again && !this.#over) {
			this.#looking.set(session, "once");
			// biome-ignore lint/performance/noAwaitInLoops: the next look is at what came of this one.
			await this.#guarded("looking after tasks", () =>
				this.#asServer((root) => this.#settle(session, root), this.#ctx),
			);
			again = this.#looking.get(session) === "again";
		}
		this.#looking.delete(session);
	}

	/** Ends the open tasks `session` has answered, or won't. */
	async #settle(session: SessionId, root: Root): Promise<void> {
		const rows = this.#rows();
		const mine = rows.filter((row) => isOpen(row) && row.task.to === session);
		if (mine.length === 0) {
			return;
		}
		const run = await runNow(session, root).catch(() => undefined);
		const there = await stillThere(mine, run !== undefined, root);
		const parts = rows.filter(({ task }) => task.from === session).map(({ task }) => [task.id, task.state]);
		const news = JSON.stringify([run, there.map(({ task }) => task.id), parts]);
		const quiet = this.#quiet.get(session);
		if (there.length === 0 || (quiet?.news === news && epochNow() - quiet.at < QUIET_MS)) {
			return;
		}
		this.#quiet.delete(session);
		if (await allGoOn(there, root)) {
			this.#quiet.set(session, { news, at: epochNow() });
		}
	}

	/** Looks at `session` each time it answers or stops working, until nobody waits for it. */
	#follow(session: SessionId): void {
		const { context, cancel } = withCancel(this.#ctx);
		this.#followed.set(session, () => cancel("no task is open there"));
		void this.#guarded("following a session", async () => {
			try {
				await this.#asServer((root) => this.#eachAnswer(session, root), context);
			} catch (error) {
				if (context.abortSignal?.aborted !== true) {
					throw error;
				}
			}
		});
	}

	async #eachAnswer(session: SessionId, root: Root): Promise<void> {
		const place = withTicks(await root.get(Workspace, { workspace: session }), "present");
		if (place === undefined) {
			return;
		}
		const watch = await place.activity.watch(root);
		let last = "";
		watch.start(async (call) => {
			if (call.kind !== "value") {
				return;
			}
			// One that goes on with its next task never stops: that it answered says so.
			const { state, answeredAt } = runOf(call.value);
			const now = `${state} ${answeredAt}`;
			if (now !== last) {
				void this.#look(session);
			}
			last = now;
		});
		await untilAborted(root);
	}

	/** Does `run`; what goes wrong is reported, unless it is that the server ends. */
	async #guarded(what: string, run: () => Promise<unknown>): Promise<void> {
		try {
			await run();
		} catch (error) {
			if (!this.#over) {
				reportError(`kurowire: ${what}`, error, this.#ctx);
			}
		}
	}
}

const isOpen = ({ task }: Live) => task.state === "open";

interface Ending {
	readonly state: End;
	readonly result: string;
}
/**
 * What becomes of an open task for now: it is over, is given once more, is looked at again soon, or goes on until there is
 * news of its taker.
 */
type Outcome = Ending | "again" | "soon" | "goesOn";

/** Those of `tasks`, all of one taker, that is on their grid, unless that is frozen; the others are over. */
async function stillThere(tasks: readonly Live[], hasSession: boolean, root: Root): Promise<Live[]> {
	const there: Live[] = [];
	const left: Live[] = [];
	await inTurn(tasks, async (one) => {
		const { board } = await boardOf(one.grid, root);
		if (!hasSession || agentOf(board, one.task.to) === undefined) {
			left.push(one);
		} else if (!board.settings.frozen) {
			there.push(one);
		}
	});
	const came = hasSession && left.length > 0 ? await allCome(left, root) : undefined;
	await inTurn(left, async (one) => {
		const last = came?.get(one.task.id);
		await end(one, last?.kind === "answered" ? answerOf(last.words) : LEFT, root);
	});
	return there;
}
const LEFT: Ending = { state: "failed", result: "The agent is no longer on the grid." };

/**
 * Ends the open tasks of `session`, which was taken off its grid. Done before it is archived: what one in Pi's Archive
 * answered can't be read.
 */
export async function endTasksOf(session: SessionId, root: Root): Promise<void> {
	const { tasks } = await root.get(KurowireStore, {});
	const { items } = await tasks.live.page({}, LIVE_MAX, root);
	await stillThere(
		items.filter((row) => isOpen(row) && row.task.to === session),
		(await runNow(session, root).catch(() => undefined)) !== undefined,
		root,
	);
}

/** Ends those of `tasks`, all of one taker, that it has answered, or won't; whether all of them just go on. */
async function allGoOn(tasks: readonly Live[], root: Root): Promise<boolean> {
	const came = await allCome(tasks, root);
	let goOn = true;
	await inTurn(tasks, async (one) => {
		const outcome = await outcomeOf(one.task, sure(came.get(one.task.id)), root);
		goOn &&= outcome === "goesOn";
		if (outcome === "again") {
			await giveAgain(one, root);
		} else if (typeof outcome === "object") {
			await end(one, outcome, root);
		}
	});
	return goOn;
}

/** Whether `one` is open now: it may have been taken back while it was looked at. */
const isStillOpen = async ({ task }: Live, root: Root) =>
	(await (await root.get(KurowireStore, {})).task({ id: task.id }, root))?.task.state === "open";

async function end({ task }: Live, { state, result }: Ending, root: Root): Promise<void> {
	await (await root.get(KurowireStore, {})).endTask({ task: ended(task, state, result) }, root);
}

async function giveAgain(one: Live, root: Root): Promise<void> {
	const { grid, task } = one;
	const from = agentOf((await boardOf(grid, root)).board, task.from);
	if (from !== undefined && (await isStillOpen(one, root))) {
		await give(grid, from, [task], root);
	}
}

/** What each of `tasks`, all of one taker, came to so far, by its id. */
async function allCome(tasks: readonly Live[], root: Root): Promise<ReadonlyMap<string, Came>> {
	const { parts, standOf } = await standsOf(tasks, root);
	return new Map(tasks.map(({ task }) => [task.id, cameTo(standOf(task), parts, standOf)]));
}

/** Which of the open tasks of `sessions` end as a person stops them now. */
export async function endedByStop(sessions: readonly SessionId[], root: Root): Promise<string[]> {
	const { tasks } = await root.get(KurowireStore, {});
	const { items } = await tasks.live.page({}, LIVE_MAX, root);
	const own = Map.groupBy(items.filter(isOpen), ({ task }) => task.to);
	const all = await Promise.all(
		sessions.map(async (session) => {
			const its = own.get(session) ?? [];
			if (its.length === 0) {
				return [];
			}
			const { parts, standOf } = await standsOf(its, root);
			return its.filter(({ task }) => endsWithStop(standOf(task), parts, standOf)).map(({ task }) => task.id);
		}),
	);
	return all.flat();
}

/** How each of `tasks`, all of one taker, stands with it, and the tasks it gave on since, with their answers. */
async function standsOf(tasks: readonly Live[], root: Root) {
	const { to } = sure(tasks[0]).task;
	const store = await root.get(KurowireStore, {});
	/** What the taker gave on itself since it was given the first of them. */
	const givenOn = async () => {
		const grids = Map.groupBy(tasks, ({ grid }) => grid);
		const all = await Promise.all(
			[...grids].map(([grid, [first]]) =>
				whole((after) => store.given.since.page({ grid, at: sure(first).task.at }, PAGE, root, after)),
			),
		);
		return all.flat().filter(({ from }) => from === to);
	};
	const asked = new Map<string, readonly string[]>();
	for (const { task } of tasks) {
		asked.set(task.id, [requestsOf(task).task]);
	}
	for (const part of await givenOn()) {
		asked.set(part.id, requestsOf(part).back);
	}
	const answers = await (await root.get(Queue, { session: to })).stands(
		{ requests: [...asked.values()].flat() },
		root,
	);
	const stands = new Map<string, Stand>(answers.map(({ request, stand }) => [request, stand]));
	const standOf = ({ id }: Pick<Given, "id">) =>
		asked
			.get(id)
			?.map((request) => stands.get(request))
			.find((stand) => stand !== undefined);
	// Read once more: what it gave on before it answered is there now. Its answers weren't asked for, so it is waited for.
	return { parts: await givenOn(), standOf };
}

/** What an agent's answer is when it ended without words. */
const WORDLESS = "It ended without a word.";
const answerOf = (words: string): Ending => ({ state: "done", result: words.trim() === "" ? WORDLESS : words });

/** What becomes of open task `task`, which came to `came`. */
async function outcomeOf(task: Task, came: Came, root: Root): Promise<Outcome> {
	switch (came.kind) {
		case "answered":
			return answerOf(came.words);
		case "ended":
			return endOf(came.reason, came.read);
		case "left": {
			// Nobody would have it read. Taken out first: whoever gave it may give it again.
			const request = requestsOf(task).task;
			const isOut = await (await root.get(Queue, { session: task.to })).withdraw({ request }, root);
			return isOut ? endOf(came.reason, false) : "soon";
		}
		case "unplaced":
			// The Pi went down between writing it and giving it. Given again under its own request id, it is placed once at
			// most.
			return epochNow() - task.at < GRACE_MS ? "soon" : "again";
		default:
			return "goesOn";
	}
}

/** How a task ends whose taker's run ended for `reason` and without an answer; `read`: whether it had begun on it. */
function endOf(reason: string, read: boolean): Outcome {
	const when = read ? "while it worked on it" : "before it started on it";
	return reason === STOPPED
		? { state: "cancelled", result: `The agent was stopped ${when}.` }
		: { state: "failed", result: `The agent's run failed${reason === "" ? "" : ` (${reason})`} ${when}.` };
}
/** What Pi says of a run or an input that was stopped. */
const STOPPED = "aborted";

/** Brings back what ended: each alone, a batch once all of it has. */
async function deliverEnded(rows: readonly Live[], root: Root): Promise<void> {
	const batches = Map.groupBy(rows, ({ task }) => task.batch ?? task.id);
	await inTurn(batches.values(), async (batch) => {
		if (!batch.some(isOpen)) {
			await deliver(batch, root);
		}
	});
}

async function deliver(batch: readonly Live[], root: Root): Promise<void> {
	const { grid } = sure(batch[0]);
	const store = await root.get(KurowireStore, {});
	// Read again: another look may have brought it back meanwhile.
	const now = await Promise.all(batch.map(({ task }) => store.task({ id: task.id }, root)));
	const tasks = now.flatMap((row) => (row === null || row.delivered ? [] : [row.task]));
	if (tasks.length < batch.length) {
		return;
	}
	const { board } = await boardOf(grid, root);
	if (!board.settings.frozen) {
		await bringBack(grid, board, tasks, root);
	}
}

/** Sends every daemon whose time has come. */
async function runDaemons(root: Root): Promise<void> {
	const now = epochNow();
	const due = (await everyBoard(root)).flatMap(({ grid, board }) =>
		board.settings.frozen
			? []
			: board.daemons.flatMap((daemon) =>
					daemon.on && daemon.next !== null && daemon.next <= now
						? [{ grid, daemon, late: now - daemon.next > LATE_MS }]
						: [],
				),
	);
	await inTurn(due, ({ grid, daemon, late }) => fire(grid, daemon, { late }, root));
}

/** Sends `daemon` now and sets its next time; left out while its agent works, or when its time is long past. */
export async function fire(
	grid: ThingId,
	daemon: Daemon,
	{ late, asked = false }: { readonly late: boolean; readonly asked?: boolean },
	root: Root,
): Promise<void> {
	const now = epochNow();
	const write = (change: Partial<Daemon>) =>
		edit(
			grid,
			(board) => ({
				...board,
				daemons: board.daemons.map((each) => (each.id === daemon.id ? { ...each, ...change } : each)),
			}),
			root,
		);
	// Its next time is written first, so a failure on the way never sends it twice.
	const next = asked ? daemon.next : (nextTime(daemon.rule, now) as EpochMs | null);
	await write({ next, last: now, ...(next === null && !asked ? { on: false } : {}) });
	let outcome: Daemon["outcome"] = "sent";
	try {
		if (late || (daemon.skipBusy && !asked && (await runNow(daemon.to, root)).state === "working")) {
			outcome = "skipped";
		} else {
			await say(
				{
					to: daemon.to,
					text: daemon.prompt,
					author: kurowireAuthor(`Daemon: ${daemon.name}`),
					requestId: `kurowire:daemon:${daemon.id}:${now}`,
					whenBusy: "followUp",
				},
				root,
			);
		}
	} catch (error) {
		outcome = "failed";
		reportError(`kurowire: daemon ${daemon.name}`, error, root);
	}
	await write({ outcome });
}
