// Looks what runs without its agent, and keeps what it sees: as a worker says that a command left something, while a page
// shows the grid, and every few seconds while something runs. Only here is a machine asked.

import {
	contribute,
	type EpochMs,
	epochNow,
	reportError,
	type SessionId,
	sleep,
	type ThingId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { runAsServer } from "../as-server.ts";
import { agentOf, type Board } from "../board.ts";
import { kurowireAuthor, say } from "../deliver.ts";
import { inTurn } from "../lists.ts";
import { type Project, reached } from "../machine.ts";
import { placeOfPi, type Site } from "../ops/site.ts";
import { kurowirePlugin } from "../plugin.ts";
import type { PluginHost, Root } from "../root.ts";
import { boardOf } from "../store.ts";
import { DAY, HOUR, lasted } from "../time.ts";
import { type Found, LOOK, linesOf, type Process, seenIn, TAILS, tailsIn, WHERE, type Window } from "./look.ts";
import { commandOf, nameOf } from "./naming.ts";
import type { Kept, RunWords } from "./shape.ts";
import { RUNS_LIVE, RunStore, runsOf, serveRunStore } from "./store.ts";

/** How often it is looked while something runs, and how old a look may be that answers for another one. */
const EVERY = 5000;
const FRESH = 2000;
/** How often the environment of all processes is read, for what left its command's group. */
const WIDE = 30_000;
/** The most time a machine has to answer. */
const PATIENCE = 20_000;
/** How long something runs on before it is one: a command's last breath isn't. */
const YOUNG = 1500;
const COMMAND = 4000;
/** How many of its processes are asked where they work and write to. */
const ASKED = 5;
const LINE = 300;
/** How much of what one wrote last is read, for its last line and for a person. */
const TAIL = { line: 600, page: 6000 };

interface Seen {
	/** The look that goes on. */
	going: Promise<void> | undefined;
	at: number;
	wideAt: number;
	readonly lines: Map<string, string>;
}
/** What was seen of each grid's last; nothing of it is lost with a restart but the next look finds it again. */
const seen = new Map<ThingId, Seen>();
const seenOf = (grid: ThingId): Seen => {
	const known = seen.get(grid) ?? { going: undefined, at: 0, wideAt: 0, lines: new Map<string, string>() };
	seen.set(grid, known);
	return known;
};
export const lineOf = (grid: ThingId, id: string): string => seenOf(grid).lines.get(id) ?? "";

/** Brings what is kept of the grid up to what runs now; `anew`: whatever was seen a moment ago. */
export async function lookAt(site: Site, anew = false): Promise<void> {
	const of = seenOf(site.grid);
	if (of.going !== undefined) {
		await of.going;
		if (!anew) {
			return;
		}
	}
	if (!anew && Date.now() - of.at < FRESH) {
		return;
	}
	of.going ??= look(site, of, anew).finally(() => {
		of.going = undefined;
	});
	await of.going;
}

const ran = (shell: Project["shell"], folder: string, script: string, ...args: readonly string[]) =>
	shell(["sh", "-c", script, "sh", ...args], folder, { timeoutMs: PATIENCE });

/** The terminals Pi keeps for `sessions`, by the name their plugin keeps them under; none where it is another one. */
async function windowsOf(
	host: NonNullable<Awaited<ReturnType<typeof reached>>>["host"],
	sessions: ReadonlySet<string>,
	root: Root,
): Promise<readonly Window[]> {
	const kept = await host.terminals?.list(`pi.terminals.kept:${await placeOfPi(root)}`).catch(() => []);
	return (kept ?? []).flatMap(({ id, pid, exitCode, tag }) => {
		const of = tag as { owner?: { session?: SessionId }; name?: string; number?: number } | null;
		const session = of?.owner?.session;
		return exitCode !== null || session === undefined || !sessions.has(session)
			? []
			: [{ id, session, pid, name: of?.name || `Terminal ${of?.number ?? ""}`.trim() }];
	});
}

/** A shell that waits for somebody: it runs nothing. */
const IDLE = /^-?(?:\S*\/)?(?:ba|z|da|fi)?sh(?: -\w+)*$/u;

async function look(site: Site, of: Seen, anew: boolean): Promise<void> {
	const { grid, root } = site;
	const [{ board }, before, there] = await Promise.all([boardOf(grid, root), runsOf(grid, root), reached(site)]);
	if (there === undefined || there.host.platform !== "posix") {
		return;
	}
	const { host, project } = there;
	const { shell, folder } = project;
	const running = before.filter(({ run }) => run.state === "running");
	const sessions = new Set<string>([...board.agents.map(({ id }) => id), ...running.map(({ run }) => run.session)]);
	if (sessions.size === 0) {
		return;
	}
	const windows = await windowsOf(host, sessions, root);
	const now = Date.now();
	const isWide = anew || now - of.wideAt > WIDE;
	const known = new Map(of.at === 0 ? [] : running.map(({ run, pids }) => [run.id, pids] as const));
	const said = await ran(
		shell,
		folder,
		LOOK,
		isWide ? "all" : "",
		windows.map(({ pid }) => pid).join(" "),
		[...known.values()].flat().join(" "),
	);
	// It couldn't be asked: what was known stays.
	if (said.code !== 0 || !said.out.startsWith("T ")) {
		return;
	}
	const { found, under } = seenIn(said.out, now, windows, { known, before: of.at });
	of.at = now;
	const isYoung = ({ processes: [first] }: Found) => now - first.at < YOUNG;
	// One that began just now is to be found the next time too.
	of.wideAt = isWide && !found.some(isYoung) ? now : of.wideAt;
	const store = await root.get(RunStore, {});
	const here = found.filter(({ session, processes: [first] }) => sessions.has(session) && !IDLE.test(first.args));
	const goOn = await Promise.all(
		here.map(async (one) => {
			const old = before.find(({ run }) => run.id === one.id);
			if (old === undefined && isYoung(one)) {
				return;
			}
			if (old === undefined) {
				const kept = await newOne(one, project);
				await store.put({ grid, kept }, root);
				return kept;
			}
			const pids = one.processes.map(({ pid }) => pid);
			if (old.run.state !== "running" || old.pids.join() !== pids.join()) {
				await store.change({ id: one.id, state: "running", endedAt: null, pids }, root);
			}
			return old;
		}),
	);
	const live = goOn.filter((each) => each !== undefined);
	const over = running.filter(({ run }) => live.every((each) => each.run.id !== run.id) && !under.has(run.id));
	await tailInto(of, [...live, ...over], project);
	await inTurn(over, ({ run: { id } }) =>
		store.change({ id, was: "running", state: "ended", endedAt: epochNow(), line: lineOf(grid, id) }, root),
	);
	if (!board.settings.frozen) {
		const told = (await runsOf(grid, root)).filter((kept) => kept.wake && kept.run.state !== "running");
		await inTurn(told, async (kept) => {
			await wakeFor(kept, board, root);
			await store.change({ id: kept.run.id, wake: false }, root);
		});
	}
}

/** What was started first of all, and beside it: what none of the others started. */
const begun = (processes: readonly Process[]) =>
	processes.filter(({ parent }) => processes.every(({ pid }) => pid !== parent));

async function newOne({ id, session, processes, terminal }: Found, { shell, folder }: Project): Promise<Kept> {
	const [first] = processes;
	const command = [...new Set(begun(processes).map(({ args }) => commandOf(args)))].join("\n").slice(0, COMMAND);
	const { out } = await ran(shell, folder, WHERE, ...processes.slice(0, ASKED).map(({ pid }) => String(pid)));
	const where = out.split("\n").map((line) => line.split("\t"));
	return {
		run: {
			id,
			session,
			at: first.at as EpochMs,
			state: "running",
			endedAt: null,
			progress: null,
			hidden: false,
		},
		words: {
			id,
			name: nameOf(command),
			command,
			folder: where[0]?.[1] ?? "",
			log: where.find(([, , file = ""]) => file !== "")?.[2] ?? "",
			terminal,
			line: "",
		},
		wake: false,
		pids: processes.map(({ pid }) => pid),
	};
}

/** Reads the last line of each of `live` that writes to a file. */
async function tailInto({ lines }: Seen, live: readonly Kept[], { shell, folder }: Project): Promise<void> {
	const logs = live.filter(({ words }) => words.log !== "");
	if (logs.length === 0) {
		return;
	}
	const { out } = await ran(shell, folder, TAILS, String(TAIL.line), ...logs.map(({ words }) => words.log));
	for (const [at, text] of tailsIn(out).entries()) {
		lines.set(logs[at]?.run.id ?? "", linesOf(text).at(-1)?.trim().slice(0, LINE) ?? "");
	}
}

/** What `words`' run wrote last, for a person who asks. */
export async function readLast(site: Site, { log }: RunWords): Promise<string> {
	const there = log === "" ? undefined : await reached(site);
	if (there === undefined) {
		return "";
	}
	const { out } = await ran(there.project.shell, there.project.folder, TAILS, String(TAIL.page), log);
	return linesOf(tailsIn(out)[0] ?? "").join("\n");
}

/** Tells its agent that `kept` is over. */
async function wakeFor({ run, words }: Kept, board: Board, root: Root): Promise<void> {
	if (agentOf(board, run.session) === undefined) {
		return;
	}
	const how =
		run.state === "ended"
			? "Nobody but its output can tell how."
			: `It ${run.state === "stopped" ? "was stopped by a person" : `is ${run.state}`}.`;
	const parts = [
		`[Over: ${words.name}] What you left running ended after ${lasted((run.endedAt ?? run.at) - run.at)}. ${how}`,
		words.line === "" ? "" : `Its last line: ${words.line}`,
		words.log === "" ? "" : `All it wrote: ${words.log}`,
	];
	await say(
		{
			to: run.session,
			text: parts.filter((part) => part !== "").join("\n"),
			author: kurowireAuthor(),
			requestId: `kurowire:run:${run.id}`,
			whenBusy: "followUp",
		},
		root,
	);
}

/** Looks every few seconds while something runs, whoever has the grid open. */
export function serveRuns(host: PluginHost): void {
	serveRunStore(host);
	contribute(host, kurowirePlugin.id("runs-look"), (self) => {
		const runtime = self.registry(ServerRuntime);
		const connections = self.registry(MachineConnections);
		const live = self.liveQuery(self.get(RunStore, {}).runs.live, {}, { first: RUNS_LIVE });
		self.onLive(async (ctx) => {
			const wrong = new Set<ThingId>();
			const isOver = () => ctx.abortSignal?.aborted === true;
			try {
				while (!isOver()) {
					const grids = [...new Set(live.value.rows.map(({ grid }) => grid))];
					// biome-ignore lint/performance/noAwaitInLoops: it is a clock.
					await inTurn(grids, async (grid) => {
						try {
							await runAsServer(
								runtime.value.host,
								async (root) => {
									const { place } = await boardOf(grid, root);
									await lookAt({ grid, place, keep: connections.value, root });
								},
								ctx,
							);
							wrong.delete(grid);
						} catch (error) {
							// Said once, not each time it is tried again.
							if (!(isOver() || wrong.has(grid))) {
								wrong.add(grid);
								reportError("kurowire: looking what runs", error, ctx);
							}
						}
					});
					await sleep(EVERY, ctx);
				}
			} catch (error) {
				if (!isOver()) {
					throw error;
				}
			}
		});
	});
	contribute(host, kurowirePlugin.id("runs-over"), (self) => {
		const store = self.get(RunStore, {});
		self.onLive(async (ctx) => {
			try {
				while (ctx.abortSignal?.aborted !== true) {
					// biome-ignore lint/performance/noAwaitInLoops: it is a clock.
					await store.forget({ before: (epochNow() - DAY) as EpochMs }, ctx);
					await sleep(HOUR, ctx);
				}
			} catch (error) {
				if (ctx.abortSignal?.aborted !== true) {
					throw error;
				}
			}
		});
	});
}
