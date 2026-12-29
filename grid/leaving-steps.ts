// Cards taken off the grid, which always asks first, and agents moved to another sector, which does where that would
// change a run under way.

import {
	BACKGROUND_CONTEXT,
	type Context,
	type SessionId,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { Acts, Data, Edit, Question } from "../kurowire.ts";
import { inTurn } from "../lists.ts";
import { CORE, type Protocol } from "../shapes.ts";
import { agentsIn, movedAtWork } from "../stake.ts";
import { pairOf } from "../stores/undo.ts";
import { sure } from "../sure.ts";
import { counted, listed } from "../words.ts";
import { NONE, type Scene } from "./scene.ts";
import type { Steps } from "./steps.ts";
import type { View } from "./view.ts";

export type LeavingSteps = ReturnType<typeof leavingStepsOf>;

export function leavingStepsOf(
	{ now, say, setSelected, statuses }: Scene,
	{ show }: View,
	{ call, step, whenSure }: Steps,
) {
	/** Whether cards `ids` may go; nothing, once none of them is there. */
	const asksOff = (ids: readonly string[], archive: boolean, back?: "Redo"): Question | undefined =>
		removal(now().data, ids).gone.length === 0
			? undefined
			: { kind: "remove", ids, archive, ...(back === undefined ? {} : { back }) };
	/** The step that takes the cards `ids` off the grid, as they are now, and what it is on. */
	const removing = (ids: readonly string[], archive: boolean) => {
		const { gone, name, back, notesOnly } = removal(now().data, ids);
		let works: Works = [];
		/** Back in its sector's folder, one that works by now would change it in the middle of that. */
		const asksBack = async (): Promise<Question | undefined> => {
			const working = await atWork(
				now().host,
				back.agents.filter(({ id }) => works.some((each) => each.id === id)),
			);
			return working.length > 0 ? { kind: "back", agents: working, name } : undefined;
		};
		const ends = back.links.flatMap(({ a, b }) => [a, b]);
		return {
			gone,
			name,
			isKept: notesOnly || !archive,
			works: () => works,
			/** What its undo and what it does are to a step. */
			on: () => [...gone, ...back.links.map(({ a, b }) => pairOf(a, b))],
			needs: ends.filter((id) => !gone.includes(id)),
			takeOff: () =>
				call(async (edit, ctx) => {
					if (gone.length === 0) {
						return;
					}
					({ works } = await edit.remove({ ids: [...gone], archive }, ctx));
					await inTurn(back.cells, ({ cell }) => edit.dissolveCell({ id: cell.id }, ctx));
				}),
			/** As `undo` of a step: not all may come back. */
			putBack: async (): Promise<boolean | string> => {
				let refused: readonly { readonly name: string; readonly why: string }[] = [];
				const done = await call(async (edit, ctx) => {
					({ refused } = await edit.putBack(back, ctx));
				});
				return done && refused.length > 0 ? refusedWords(refused) : done;
			},
			asks: () => asksOff(gone, archive),
			asksBack: archive ? undefined : asksBack,
		};
	};

	/** Takes agents, cells and notes off the grid; `archive`: the agents' sessions are put away too. */
	const remove = (ids: readonly string[], archive = true): void => {
		const question = asksOff(ids, archive);
		if (question === undefined) {
			return;
		}
		whenSure(question, async () => {
			// As they are now: somebody may have joined a cell of them while it was asked.
			const { gone, name, isKept, works, on, needs, takeOff, putBack, asks, asksBack } = removing(ids, archive);
			if (gone.length === 0) {
				return;
			}
			const done = await step(
				{
					label: isKept ? `Take ${name} off` : `Remove ${name}`,
					on,
					needs,
					redo: takeOff,
					undo: putBack,
					asks: { redo: asks, ...(asksBack === undefined ? {} : { undo: asksBack }) },
				},
				() => (isKept ? `${name} taken off the grid${folderWords(works())}` : `${name} removed`),
			);
			if (done) {
				setSelected(NONE);
			}
		});
	};

	/**
	 * Puts protocol `plan` in sector `sector`; its first agent, `undefined` where it was refused. `run` does the call for
	 * where it is asked for, which says a refusal.
	 */
	const putOn = async (plan: Protocol, sector: string, run: Acts["run"]): Promise<SessionId | undefined> => {
		let made: Awaited<ReturnType<Edit["applyProtocol"]>> | undefined;
		const ids = (): readonly string[] =>
			made === undefined ? [] : [...made.agents.map(({ id }) => id), ...made.cells, ...made.notes];
		let taken: ReturnType<typeof removing> | undefined;
		await step(
			{
				label: `Put ${plan.name} on`,
				on: ids,
				undo: () => {
					taken = removing(ids(), true);
					return taken.takeOff();
				},
				redo: () => sure(taken).putBack(),
				asks: { undo: () => asksOff(ids(), true, "Redo") },
			},
			() => `${plan.name} is on the grid`,
			() =>
				run(async (edit, ctx) => {
					made = await edit.applyProtocol({ protocol: plan.id, sector }, ctx);
				}),
		);
		return made?.agents[0]?.id;
	};

	/** Moves agents to sector `to`. */
	const move = (ids: readonly SessionId[], to: string): void => {
		const { data } = now();
		const from = data.agents.find((agent) => agent.id === ids[0])?.sector ?? CORE;
		const put = (edit: Edit, ctx: Context, sector: string) => edit.moveAgents({ ids: [...ids], sector }, ctx);
		const asks = (sector: string) => (): Question | undefined =>
			movedAtWork({ data: now().data, statuses }, ids, sector).length > 0
				? { kind: "move", ids, to: sector }
				: undefined;
		const cells = data.agents.flatMap(({ id, cell }) => (cell !== null && ids.includes(id) ? [cell] : []));
		whenSure(asks(to)(), async () => {
			const done = await step({
				label: "Move to sector",
				on: () => [...ids, ...cells, ...ids.map((id) => `at ${id}`)],
				redo: () => call((edit, ctx) => put(edit, ctx, to)),
				undo: () =>
					call(async (edit, ctx) => {
						await put(edit, ctx, from);
						await settle(edit, ctx, data, ids);
					}),
				asks: { undo: asks(from), redo: asks(to) },
			});
			if (done) {
				const name = now().data.sectors.find((each) => each.id === to)?.name ?? "the sector";
				say(`${ids.length === 1 ? "Moved" : `${ids.length} agents moved`} to ${name}`, {
					undo: () => show(to, ids[0]),
					act: "Show",
				});
			}
		});
	};

	return { remove, putOn, move, asksOff, removing };
}

/** What is said where some come back, and `refused` don't. */
export function refusedWords(refused: readonly { readonly name: string; readonly why: string }[]): string {
	const why = [...new Set(refused.map((each) => each.why))].join(". ");
	return `not for ${listed(refused.map(({ name }) => name))}. ${why}`;
}

/** Who of `agents`, off the grid, is in the middle of a run: the grid follows only those on it. */
async function atWork(host: ReturnType<Scene["now"]>["host"], agents: Data["agents"]): Promise<Data["agents"]> {
	const works = await Promise.all(
		agents.map(({ id }) =>
			host
				.root(async (ctx) => {
					const place = withTicks(await ctx.get(Workspace, { workspace: id }), "present");
					const { attention } = await until(sure(place).activity, () => true, ctx);
					return attention === "working" || attention === "needs-you";
				}, BACKGROUND_CONTEXT)
				.catch(() => false),
		),
	);
	return agents.filter((_agent, at) => works[at]);
}

type Works = Awaited<ReturnType<Edit["remove"]>>["works"];
/** Where those work that were taken off and kept, if that is another folder than before. */
function folderWords(works: Works): string {
	const folders = [...new Set(works.map(({ folder }) => folder))];
	if (folders.length === 0) {
		return "";
	}
	return folders.length === 1 ? `. Now working in ${folders[0]}` : ". Each works where it did before";
}

/** Puts agents `ids` where they were on the grid `was`: in their cells, those still there, else at their places. */
export async function settle(edit: Edit, ctx: Context, was: Data, ids: readonly string[]): Promise<void> {
	const agents = was.agents.filter(({ id }) => ids.includes(id));
	await inTurn(
		agents.filter(({ cell }) => cell !== null),
		({ id, cell }) => edit.updateAgent({ id, cell }, ctx),
	);
	const cells = was.cells.filter(({ id }) => agents.some(({ cell }) => cell === id));
	const boxes = [...agents.filter(({ cell }) => cell === null), ...cells].map(({ id, x, y }) => ({ id, x, y }));
	await edit.place({ boxes }, ctx);
}

/** What goes off the grid with the cards `ids`, what it is called, and how it is put back. */
export function removal(data: Data, ids: readonly string[]) {
	const { cells, groups, links, pins } = data;
	const goes = ({ id }: { readonly id: string }) => ids.includes(id);
	const goneCells = cells.filter(goes);
	const inCell = ({ cell }: Data["agents"][number]) => goneCells.some(({ id }) => id === cell);
	const goneAgents = agentsIn(data, ids);
	const goneGroups = groups.filter(goes);
	const gonePins = pins.filter((pin) => goes(pin) || goneGroups.some(({ notes }) => notes.includes(pin.id)));
	const single = gonePins.filter((pin) => !goneGroups.some(({ notes }) => notes.includes(pin.id)));
	/** Those that lose a note, too: with a single one left they are none. */
	const touched = groups.filter(({ notes }) => gonePins.some(({ id }) => notes.includes(id)));
	const gone = [...goneAgents, ...gonePins, ...goneCells].map(({ id }): string => id);
	const cards = [...goneCells, ...goneAgents.filter((agent) => !inCell(agent)), ...goneGroups, ...single];
	const [only] = cards;
	return {
		gone,
		name:
			only === undefined || cards.length > 1
				? manyOf(goneAgents, gonePins, goneCells)
				: aloneOf(only, goneAgents, goneGroups),
		cards: cards.length,
		/** Whether only notes go: they have no session that would be put away. */
		notesOnly: gonePins.length === gone.length,
		back: {
			agents: goneAgents,
			pins: gonePins,
			groups: touched,
			links: links.filter((link) =>
				[link.a, link.b].some((end) => gone.includes(end) || touched.some(({ id }) => id === end)),
			),
			cells: goneCells.map((cell) => ({ cell, members: [] })),
		},
	};
}

/** One card that goes, by its name; a cell goes with who is in it, a group with its notes. */
function aloneOf(
	{ id, name }: { readonly id: string; readonly name: string },
	agents: Data["agents"],
	groups: Data["groups"],
): string {
	const group = groups.find((each) => each.id === id);
	if (group !== undefined) {
		return `${name} and its ${counted(group.notes.length, "note")}`;
	}
	const inside = agents.filter(({ cell }) => cell === id).length;
	return inside === 0 ? name : `${name} and its ${inside === 1 ? "agent" : counted(inside, "agent")}`;
}

/** `5 agents, 2 notes and 1 cell`. */
function manyOf(agents: Data["agents"], pins: Data["pins"], cells: Data["cells"]): string {
	const thing = pins.every(isDocument) ? "note" : "thing";
	const all = [
		[agents.length, "agent"],
		[pins.length, thing],
		[cells.length, "cell"],
	] as const;
	return listed(all.flatMap(([count, one]) => (count === 0 ? [] : [counted(count, one)])));
}

export const isDocument = ({ kind }: Data["pins"][number]): boolean => kind === "pi.markdown-documents.document";
