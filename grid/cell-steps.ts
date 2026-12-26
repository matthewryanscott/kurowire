// What a person does with cells, and can take back: agents grouped into one, let in and out, notes and operators given to it.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { cellHue } from "../board/hues.ts";
import { membersOf, sameLink } from "../board.ts";
import type { Point } from "../geometry.ts";
import type { Data } from "../kurowire.ts";
import { inTurn } from "../lists.ts";
import { pairOf } from "../stores/undo.ts";
import { sure } from "../sure.ts";
import { type leavingStepsOf, settle } from "./leaving-steps.ts";
import type { Scene } from "./scene.ts";
import type { Steps } from "./steps.ts";

type Agents = readonly Data["agents"][number][];
const nameOf = (agents: Agents) => (agents.length === 1 ? sure(agents[0]).name : `${agents.length} agents`);

/** The cells `agents` are in. */
const cellsOf = (agents: Agents) => agents.flatMap(({ cell }) => (cell === null ? [] : [cell]));

export type AllSteps = Steps & ReturnType<typeof cellStepsOf> & ReturnType<typeof leavingStepsOf>;

export function cellStepsOf({ now, say, setSelected }: Scene, { call, link, step }: Steps) {
	/** Groups agents into a new cell. */
	const group = async (ids: readonly SessionId[]): Promise<void> => {
		if (ids.length === 0) {
			return;
		}
		const { data } = now();
		const { cells, links } = data;
		// A cell all of whose agents go into this one is gone with that.
		const olds = cells.filter(({ id }) => membersOf(data, id).some((agent) => ids.includes(agent.id)));
		let made: string | undefined;
		const done = await step({
			label: "Group into a cell",
			on: () => [...ids, ...olds.map(({ id }) => id), ...(made === undefined ? [] : [made])],
			redo: () =>
				call(async (edit, ctx) => {
					({ id: made } = await edit.makeCell(
						{ name: freeCell(cells), members: [...ids], hue: cellHue(cells.length + 1) },
						ctx,
					));
				}),
			undo: () =>
				call(async (edit, ctx) => {
					await edit.dissolveCell({ id: sure(made) }, ctx);
					await edit.putBack(
						{
							agents: [],
							pins: [],
							links: links.filter(({ a, b }) => olds.some(({ id }) => id === a || id === b)),
							cells: olds.map((cell) => ({ cell, members: membersOf(data, cell.id).map(({ id }) => id) })),
						},
						ctx,
					);
					await settle(edit, ctx, data, ids);
				}),
		});
		if (done && made !== undefined) {
			setSelected(new Set([made]));
		}
	};

	/** Dissolves cell `id`; its agents stay. */
	const ungroup = async (id: string): Promise<void> => {
		const { data } = now();
		const cell = data.cells.find((each) => each.id === id);
		if (cell === undefined) {
			return;
		}
		const members = membersOf(data, id).map((agent) => agent.id);
		const links = data.links.filter(({ a, b }) => a === id || b === id);
		await step(
			{
				label: "Dissolve the cell",
				on: () => [id, ...members, ...links.map(({ a, b }) => pairOf(a, b))],
				needs: links.flatMap(({ a, b }) => [a, b]),
				redo: () => call((edit, ctx) => edit.dissolveCell({ id }, ctx)),
				undo: () =>
					call((edit, ctx) => edit.putBack({ agents: [], pins: [], links, cells: [{ cell, members }] }, ctx)),
			},
			() => `${cell.name} dissolved`,
		);
	};

	/** `agents` join cell `into`; taken back, each is where it was. */
	const join = async (agents: Agents, into: string): Promise<void> => {
		const cell = now().data.cells.find(({ id }) => id === into);
		await step(
			{
				label: "Join the cell",
				on: () => agents.map(({ id }) => id),
				needs: cellsOf(agents),
				redo: () => call((edit, ctx) => inTurn(agents, ({ id }) => edit.updateAgent({ id, cell: into }, ctx))),
				undo: () =>
					call((edit, ctx) =>
						inTurn(agents, ({ id, cell: was, x, y }) =>
							edit.updateAgent({ id, cell: was, ...(was === null ? { x, y } : {}) }, ctx),
						),
					),
			},
			() => `${nameOf(agents)} joined ${cell?.name ?? "the cell"}`,
		);
	};
	/** `agents` leave their cell, for `at` when given, else beside it. */
	const leave = async (agents: Agents, at?: Point): Promise<void> => {
		const cell = now().data.cells.find(({ id }) => id === agents[0]?.cell);
		await step(
			{
				label: "Leave the cell",
				on: () => agents.map(({ id }) => id),
				needs: cellsOf(agents),
				redo: () =>
					call((edit, ctx) => inTurn(agents, ({ id }) => edit.updateAgent({ id, cell: null, ...at }, ctx))),
				undo: () =>
					call((edit, ctx) => inTurn(agents, ({ id, cell: was }) => edit.updateAgent({ id, cell: was }, ctx))),
			},
			() => `${nameOf(agents)} left ${cell?.name ?? "the cell"}`,
		);
	};
	/** Uplinks an operator or a note dropped on cell `into` to it. */
	const give = (id: string, into: string): void => {
		const { agents, cells, links, pins } = now().data;
		const cell = cells.find((each) => each.id === into)?.name ?? "the cell";
		const agent = agents.find((each) => each.id === id);
		if (!links.some((each) => sameLink(each, id, into))) {
			void link(id, into);
		}
		const note = pins.find((pin) => pin.id === id)?.name ?? "";
		say(
			agent === undefined
				? `All of ${cell} reads and edits ${note} now`
				: `${agent.name} is an operator: it leads ${cell}`,
		);
	};

	return { group, ungroup, join, leave, give };
}

/** The first of `Cell 1`, `Cell 2`… after as many as there are that none has. */
function freeCell(cells: Data["cells"]): string {
	const names = new Set(cells.map((cell) => cell.name));
	let n = cells.length + 1;
	while (names.has(`Cell ${n}`)) {
		n += 1;
	}
	return `Cell ${n}`;
}
