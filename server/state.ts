// What a grid's page and its agents read of it.

import { callerKeyOf, type JsonValue, type ThingId, type Watchable } from "@earendil-works/pi-roam/v1";
import { Gives } from "@earendil-works/pi-roam/v1/server";
import { deskOf, globalsOf, pinsOf } from "../board/desk.ts";
import type { Board } from "../board.ts";
import { DELETED_SHOWN, DeletedNotes } from "../deleted-notes.ts";
import { GuestStore } from "../guests.ts";
import { OwnWordsStore } from "../own-words.ts";
import type { Asked } from "../questions/kept.ts";
import { ASKED_MAX, AskedStore } from "../questions/store.ts";
import { counting } from "../roles/here.ts";
import { RUNS_SHOWN, RunStore } from "../runs/store.ts";
import type { DeletedNote } from "../seen.ts";
import { type Desk, OPEN_SETTINGS, type Task, type Traffic } from "../shapes.ts";
import { GLOBALS_MAX, KurowireStore, TASKS_SHOWN, TRAFFIC_SHOWN } from "../store.ts";
import type { Members, Served } from "./calls.ts";
import { Eyes } from "./eyes.ts";
import { rolesLive } from "./roles.ts";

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

/** What of what an agent asked is open, as it is told. */
const openOf = (asked: readonly Asked[]): Desk["asks"] =>
	asked.flatMap(({ about, all, left }) => (left.length === 0 ? [] : [{ about, all, left: left.length }]));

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
		groups: () => of((board) => board.groups, []),
		globals: () => self.derive([globals, known], ([{ rows }, answers]) => globalsOf(things(rows), answers)),
		cells: () => of((board) => board.cells, []),
		sectors: () => of((board) => board.sectors, []),
		links: () => of((board) => board.links, []),
		daemons: () => of((board) => board.daemons, []),
		arranged: () => of((board) => board.arranged, []),
		asked: () => self.get(Eyes, { grid }).asked,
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
		runs: () => {
			const rows = self.liveQuery(self.get(RunStore, {}).runs.of, { grid }, { first: RUNS_SHOWN });
			return self.derive([rows], ([{ rows: found }]) => found.map(({ kept }) => kept.run));
		},
		questions: () => {
			const rows = self.liveQuery(self.get(AskedStore, {}).asked.on, { grid, live: true }, { first: ASKED_MAX });
			return self.derive([rows], ([{ rows: found }]) =>
				found.flatMap(({ id, session, at, about, left, waits, closed }) =>
					left.length === 0 && closed?.seen !== false
						? []
						: [{ id, session, at, about, waits: waits && closed === null, closed: closed !== null }],
				),
			);
		},
		deletedNotes: () => {
			const rows = self.liveQuery(self.get(DeletedNotes, {}).notes.of, { grid }, { first: DELETED_SHOWN });
			return self.derive([rows], ([{ rows: found }]): DeletedNote[] => [...found]);
		},
		homes: () => {
			const rows = self.liveQuery(self.get(GuestStore, {}).guests.on, { grid }, { first: HOMES_MAX });
			return self.derive([rows], ([{ rows: found }]) =>
				found.flatMap(({ session, stay: { home } }) =>
					home === null ? [] : [{ id: session, folder: home.folder as string }],
				),
			);
		},
		desk: () => {
			// Asked from its session, which is right in the project.
			const roles = self.derive([rolesLive({ self, caller, workspace })], ([{ roles: there }]) =>
				counting(there).map(({ name, at }) => ({ name, at })),
			);
			const asked =
				caller.kind === "agent"
					? self.liveQuery(
							self.get(AskedStore, {}).asked.of,
							{ session: caller.session, live: true },
							{ first: ASKED_MAX },
						)
					: undefined;
			const open =
				asked === undefined ? self.derive([row], () => []) : self.derive([asked], ([{ rows }]) => openOf(rows));
			return self.derive(
				[row, globals, known, roles, texts, open],
				([{ rows }, { rows: all }, answers, named, { rows: said }, asks]) => {
					if (rows[0] === undefined || caller.kind !== "agent") {
						return null;
					}
					const desk = deskOf(rows[0].board, caller.session, things(all), answers);
					return (
						desk && {
							...desk,
							roles: desk.me.operator === true ? named : [],
							ownWords: said[0]?.text ?? "",
							asks,
						}
					);
				},
			);
		},
	} satisfies Partial<Members>;
}
