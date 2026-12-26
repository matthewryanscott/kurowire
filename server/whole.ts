// What an operator sees of its whole grid, whomever it is about, and does with the notes there.

import { callerKeyOf, type EpochMs, invalid, type Static, type ThingId } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { waitsOn } from "../board/answers.ts";
import { deskOf, type Known } from "../board/desk.ts";
import { agentOf, type Board, cellOf, membersOf, sectorOf } from "../board.ts";
import { renameNote, showThing } from "../ops/shown.ts";
import type { Site } from "../ops/site.ts";
import type { Root } from "../root.ts";
import type { Overview, SeenTask } from "../seen.ts";
import { CORE, type Desk, type Task } from "../shapes.ts";
import { GLOBALS_MAX, KurowireStore, openTasks, TASKS_SHOWN } from "../store.ts";
import { sure } from "../sure.ts";
import { actorOf, sessionOfAgent } from "./callers.ts";
import type { Calls, Members } from "./calls.ts";
import { shortTask } from "./state.ts";

export const wholeCalls = ({ grid, caller, workspace, onGrid, asked }: Calls) => {
	/** Looks at the grid for an operator. A look is allowed while the grid is frozen, too. */
	const looks = <T>(ctx: Root, fn: (site: Site, board: Board) => Promise<T>) =>
		onGrid(ctx, (site, board) => {
			actorOf({ ...board, settings: { ...board.settings, frozen: false } }, caller, workspace);
			return fn(site, board);
		});
	/** What the calling operator may open of `things`: the names of others aren't told. */
	const knownOf = async (things: readonly ThingId[], root: Root): Promise<Known> => {
		const pi = await root.get(Things, {});
		const callerKey = callerKeyOf(caller);
		const answers = await Promise.all(
			[...new Set(things)].map(
				async (thing) => [thing, await pi.answerOf({ workspace, thing, callerKey }, root)] as const,
			),
		);
		return Object.fromEntries(answers.flatMap(([thing, answer]) => (answer ? [[thing, answer]] : [])));
	};
	return {
		seeTasks: ({ id }, ctx) =>
			looks(ctx, async ({ root }, board) => {
				const store = await root.get(KurowireStore, {});
				const open = await openTasks(root);
				if (id === undefined) {
					const { items } = await store.tasks.of.page({ grid }, TASKS_SHOWN, root);
					return items.map(({ task }) => seenTask(board, open, shortTask(task)));
				}
				const found = await store.task({ id }, root);
				if (found?.grid !== grid) {
					throw invalid("args", `kurowire: there is no task ${id} on this grid`);
				}
				return [seenTask(board, open, found.task)];
			}),
		overview: (_args, ctx) =>
			looks(ctx, async ({ root }, board) => {
				const { globals } = await root.get(KurowireStore, {});
				const all = (await globals.all.page({}, GLOBALS_MAX, root)).items.map(({ thing }) => thing);
				const known = await knownOf([...board.pins.map(({ thing }) => thing), ...all], root);
				return overviewOf(board, sure(deskOf(board, sessionOfAgent(caller), all, known)).notes);
			}),
		showThing: ({ thing, sector, scope }, ctx) =>
			asked(ctx, async (site, actor) => {
				const where = sector ?? actor.operator?.sector ?? CORE;
				return { id: (await showThing(site, actor, { thing, sector: where, scope: scope ?? "grid" })).id };
			}),
		renameNote: ({ id, name }, ctx) =>
			asked(ctx, async (site, actor) => {
				await renameNote(site, actor, id, name);
				return null;
			}),
	} satisfies Partial<Members>;
};

const GONE = "an agent no longer here";
const nameOf = (board: Board, id: string) => agentOf(board, id)?.name ?? GONE;
const timeOf = (at: EpochMs | null) => (at === null ? "" : new Date(at).toISOString());

function seenTask(board: Board, open: readonly Task[], task: Task): Static<typeof SeenTask> {
	const { id, title, details, state, at, endedAt } = task;
	return {
		id,
		title,
		from: nameOf(board, task.from),
		to: nameOf(board, task.to),
		state: state === "open" && waitsOn(open, task.to).length > 0 ? "waiting" : state,
		since: timeOf(at),
		ended: timeOf(endedAt),
		details,
		answer: task.result,
	};
}

/** What is on `board` besides its agents and sectors, which are told apart; `notes`: those the operator may open. */
function overviewOf(board: Board, notes: Desk["notes"]): Static<typeof Overview> {
	const sectorName = (id: string) => sectorOf(board, id)?.name ?? "";
	const endOf = (id: string) => {
		const agent = agentOf(board, id);
		if (agent !== undefined) {
			return { name: agent.name, kind: "agent" } as const;
		}
		const cell = cellOf(board, id);
		if (cell !== undefined) {
			return { name: cell.name, kind: "cell" } as const;
		}
		const note = notes.find((each) => each.id === id);
		return note === undefined ? undefined : ({ name: note.name, kind: "note" } as const);
	};
	return {
		uplinks: board.links.flatMap((link) => {
			const [a, b] = [endOf(link.a), endOf(link.b)];
			return a === undefined || b === undefined ? [] : [{ a, b }];
		}),
		cells: board.cells.map(({ id, name, hue, goal, spawner, sector }) => ({
			name,
			hue,
			goal,
			lead: agentOf(board, spawner ?? "")?.name ?? "",
			sector: sectorName(sector),
			agents: membersOf(board, id).map((agent) => agent.name),
		})),
		notes: notes.map(({ id, name, thing, kind, scope }) => ({
			name,
			document: thing,
			kind,
			scope,
			sector: sectorName(board.pins.find((pin) => pin.id === id)?.sector ?? ""),
		})),
		daemons: board.daemons.map(({ id, name, to, prompt, rule, on, skipBusy, next, last, outcome }) => ({
			id,
			name,
			agent: nameOf(board, to),
			prompt,
			rule,
			on,
			skipBusy,
			next: timeOf(next),
			last: timeOf(last),
			outcome,
		})),
	};
}
