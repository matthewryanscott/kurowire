// What a grid's page and its agents read of it.

import { callerKeyOf, type JsonValue, type ThingId, type Watchable } from "@earendil-works/pi-roam/v1";
import { Gives } from "@earendil-works/pi-roam/v1/server";
import { deskOf, globalsOf, pinsOf } from "../board/desk.ts";
import type { Board } from "../board.ts";
import { GuestStore } from "../guests.ts";
import { OwnWordsStore } from "../own-words.ts";
import { OPEN_SETTINGS, type Task, type Traffic } from "../shapes.ts";
import { GLOBALS_MAX, KurowireStore, TASKS_SHOWN, TRAFFIC_SHOWN } from "../store.ts";
import type { Members, Served } from "./calls.ts";

/** The most letters of a task and of its answer that the page gets: the whole of both is in the transcripts. */
const TASK = { details: 600, result: 1200 };

/** The most agents whose former folder the page is told. */
const HOMES_MAX = 1000;

/** A task as a list shows it. */
export const shortTask = (task: Task): Task => ({
	...task,
	details: task.details.slice(0, TASK.details),
	result: task.result.slice(0, TASK.result),
});

export function gridState({ thing: grid, workspace, caller, self }: Served) {
	const store = self.get(KurowireStore, {});
	const row = self.liveQuery(store.boards.one, { grid }, { first: 1 });
	const globals = self.liveQuery(store.globals.all, {}, { first: GLOBALS_MAX });
	const texts = self.liveQuery(self.get(OwnWordsStore, {}).texts.of, { grid }, { first: 1 });
	/** What Pi lets the caller open here, with what each is called: a note's name is its document's. */
	const known = self.get(Gives, { workspace, callerKey: callerKeyOf(caller) }).answers;
	const things = (rows: readonly { readonly thing: ThingId }[]) => rows.map(({ thing }) => thing);
	const of = <T extends JsonValue>(pick: (board: Board) => T, none: T): Watchable<T> =>
		self.derive([row], ([{ rows }]) => (rows[0] === undefined ? none : pick(rows[0].board)));
	return {
		agents: () => of((board) => board.agents, []),
		pins: () =>
			self.derive([row, globals, known], ([{ rows }, { rows: all }, answers]) =>
				rows[0] === undefined ? [] : pinsOf(rows[0].board.pins, things(all), answers),
			),
		globals: () => self.derive([globals, known], ([{ rows }, answers]) => globalsOf(things(rows), answers)),
		cells: () => of((board) => board.cells, []),
		sectors: () => of((board) => board.sectors, []),
		links: () => of((board) => board.links, []),
		daemons: () => of((board) => board.daemons, []),
		ownWords: () => self.derive([texts], ([{ rows }]) => rows[0]?.text ?? ""),
		settings: () => of((board) => board.settings, OPEN_SETTINGS),
		tasks: () => {
			const rows = self.liveQuery(store.tasks.of, { grid }, { first: TASKS_SHOWN });
			return self.derive([rows], ([{ rows: found }]) => found.map(({ task }) => shortTask(task)));
		},
		traffic: () => {
			const rows = self.liveQuery(store.traffic.of, { grid }, { first: TRAFFIC_SHOWN });
			return self.derive([rows], ([{ rows: found }]): Traffic[] => found.toReversed());
		},
		homes: () => {
			const rows = self.liveQuery(self.get(GuestStore, {}).guests.on, { grid }, { first: HOMES_MAX });
			return self.derive([rows], ([{ rows: found }]) =>
				found.flatMap(({ session, stay: { home } }) =>
					home === null ? [] : [{ id: session, folder: home.folder as string }],
				),
			);
		},
		desk: () =>
			self.derive([row, globals, known, texts], ([{ rows }, { rows: all }, answers, { rows: said }]) => {
				const desk =
					rows[0] === undefined || caller.kind !== "agent"
						? null
						: deskOf(rows[0].board, caller.session, things(all), answers);
				return desk === null ? null : { ...desk, ownWords: said[0]?.text ?? "" };
			}),
	} satisfies Partial<Members>;
}
