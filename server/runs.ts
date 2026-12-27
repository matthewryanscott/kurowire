// What agents left running, as a person and the agents ask of it.

import { callerKeyOf, epochNow, forbidden, invalid, type SessionId, sleep } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { reached } from "../machine.ts";
import type { Site } from "../ops/site.ts";
import type { Root } from "../root.ts";
import type { Change, Kept } from "../runs/shape.ts";
import { RunStore, runsOf } from "../runs/store.ts";
import { lineOf, lookAt, readLast } from "../runs/watching.ts";
import { SECOND } from "../time.ts";
import { sessionOfAgent } from "./callers.ts";
import type { Calls, Members } from "./calls.ts";

/** Asks the groups that the processes `$@` are in to end; whatever hasn't after a moment is ended. */
const END = `all=; for p; do g=$(ps -o pgid= -p "$p" | tr -d ' '); [ -n "$g" ] && all="$all -$g"; done
[ -n "$all" ] || exit 0
kill -TERM -- $all 2>/dev/null
for i in 1 2 3 4 5 6 7 8 9 10; do kill -0 -- $all 2>/dev/null || exit 0; sleep 0.3; done
kill -KILL -- $all 2>/dev/null; exit 0`;

const known = async ({ grid, root }: Site, id: string): Promise<Kept> => {
	const kept = (await runsOf(grid, root)).find(({ run }) => run.id === id);
	if (kept === undefined) {
		throw invalid("args", "kurowire: nothing is known of that any more");
	}
	return kept;
};
const change = async ({ root }: Site, to: Change) => (await root.get(RunStore, {})).change(to, root);

/** How often it is looked for one that may have begun just now. */
const TRIES = 4;

/** What agent `session` left running, by its name or a part of its command; without `name` the one begun last. */
async function ownRun(site: Site, session: SessionId, name: string | undefined): Promise<Kept> {
	for (let tries = 1; tries <= TRIES; tries++) {
		// biome-ignore lint/performance/noAwaitInLoops: again only where it isn't there yet.
		const mine = (await runsOf(site.grid, site.root)).filter(({ run }) => run.session === session);
		const found = mine.find(({ words }) => name === undefined || words.name === name || words.command.includes(name));
		if (found !== undefined) {
			return found;
		}
		await sleep(SECOND, site.root);
		await lookAt(site, true);
	}
	throw invalid("args", "kurowire: you left nothing like that running");
}

export const runCalls = ({ caller, asked, onGrid }: Calls) => {
	/** Whether Pi lets the caller read what agent `session` did. */
	const reads = async (session: SessionId, root: Root) => {
		if (caller.kind === "agent") {
			return caller.session === session;
		}
		const things = await root.get(Things, {});
		return (
			(await things.answerOf({ workspace: session, thing: session, callerKey: callerKeyOf(caller) }, root)) !== null
		);
	};
	return {
		lookAtRuns: (_none, ctx) =>
			onGrid(ctx, async (site) => {
				const { grid, root } = site;
				// An agent's session says so as a command of its left something.
				await lookAt(site, caller.kind === "agent");
				const all = await runsOf(grid, root);
				const readable = new Map(
					await Promise.all(
						[...new Set(all.map(({ run }) => run.session))].map(
							async (session) => [session, await reads(session, root)] as const,
						),
					),
				);
				return all.flatMap(({ run, words }) =>
					readable.get(run.session) === true ? [{ ...words, line: lineOf(grid, run.id) || words.line }] : [],
				);
			}),
		readRun: ({ id }, ctx) =>
			onGrid(ctx, async (site) => {
				const { run, words } = await known(site, id);
				if (!(await reads(run.session, site.root))) {
					throw forbidden("kurowire: you may not read that agent's conversation");
				}
				return { text: await readLast(site, words) };
			}),
		hideRun: ({ id, hidden }, ctx) =>
			asked(ctx, async (site) => {
				await change(site, { id, hidden });
				return null;
			}),
		stopRuns: ({ ids }, ctx) =>
			asked(ctx, async (site, actor) => {
				const there = await reached(site, actor);
				// Its numbers are of now: one that is over may have left them to somebody else's.
				await lookAt(site, true);
				const those = (await runsOf(site.grid, site.root)).filter(
					({ run }) => ids.includes(run.id) && run.state === "running",
				);
				await Promise.all(
					those.map(({ pids }) =>
						there?.project.shell(["sh", "-c", END, "sh", ...pids.map(String)], there.project.folder),
					),
				);
				// A look that goes on doesn't know who ended it.
				await lookAt(site, true);
				await Promise.all(
					those.map(({ run: { id } }) =>
						change(site, { id, was: "ended", state: "stopped", endedAt: epochNow() }),
					),
				);
				return null;
			}),
		noteRun: ({ run: name, state, progress, wake, ...said }, ctx) =>
			onGrid(ctx, async (site) => {
				const { run, words } = await ownRun(site, sessionOfAgent(caller), name);
				const ended = state === undefined ? {} : { state, endedAt: run.endedAt ?? epochNow(), wake: false };
				await change(site, {
					id: run.id,
					...(progress === undefined ? {} : { progress }),
					...(wake === undefined ? {} : { wake }),
					...(said.name === undefined ? {} : { name: said.name }),
					...ended,
				});
				const called = said.name ?? words.name;
				return { run: called };
			}),
	} satisfies Partial<Members>;
};
