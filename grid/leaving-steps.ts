// Cards taken off the grid, and agents moved to another sector. Where that would end or change a run under way, which no
// undo brings back in full, it asks first.

import {
	BACKGROUND_CONTEXT,
	type Context,
	type SessionId,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { Data, Edit, Question } from "../kurowire.ts";
import { inTurn } from "../lists.ts";
import { CORE } from "../shapes.ts";
import { agentsIn, endsWith, movedAtWork } from "../stake.ts";
import { sure } from "../sure.ts";
import { listed } from "../words.ts";
import { NONE, type Scene } from "./scene.ts";
import type { Steps } from "./steps.ts";
import type { View } from "./view.ts";

export function leavingStepsOf(
	{ now, say, setSelected, statuses }: Scene,
	{ show }: View,
	{ call, step, undoable, whenSure }: Steps,
) {
	/** Takes agents, cells and notes off the grid; `archive`: the agents' sessions are put away too. */
	const remove = (ids: readonly string[], archive = true): void => {
		const { gone, name, back } = removal(now().data, ids);
		if (gone.length === 0) {
			return;
		}
		const asks = (): Question | undefined =>
			endsWith({ data: now().data, statuses }, gone, archive)
				? { kind: "remove", ids: gone, name, archive }
				: undefined;
		let works: Works = [];
		/** Back in its sector's folder, one that works by now would change it in the middle of that. */
		const asksBack = async (): Promise<Question | undefined> => {
			const working = await atWork(
				now().host,
				back.agents.filter(({ id }) => works.some((each) => each.id === id)),
			);
			return working.length > 0 ? { kind: "back", agents: working, name } : undefined;
		};
		const putBack = async (): Promise<boolean | string> => {
			let refused: readonly { readonly name: string; readonly why: string }[] = [];
			const done = await call(async (edit, ctx) => {
				({ refused } = await edit.putBack(back, ctx));
			});
			return done && refused.length > 0 ? refusedWords(refused) : done;
		};
		whenSure(asks(), async () => {
			const done = await step(
				`Remove ${name}`,
				() =>
					call(async (edit, ctx) => {
						({ works } = await edit.remove({ ids: [...gone], archive }, ctx));
						await inTurn(back.cells, ({ cell }) => edit.dissolveCell({ id: cell.id }, ctx));
					}),
				putBack,
				archive ? { redo: asks } : { undo: asksBack, redo: asks },
			);
			if (done) {
				setSelected(NONE);
				say(archive ? `${name} removed` : `${name} taken off the grid${folderWords(works)}`, undoable);
			}
		});
	};

	/** Moves agents to sector `to`. */
	const move = (ids: readonly SessionId[], to: string): void => {
		const { data } = now();
		const from = data.agents.find((agent) => agent.id === ids[0])?.sector ?? CORE;
		const name = data.sectors.find((each) => each.id === to)?.name ?? "the sector";
		const put = (edit: Edit, ctx: Context, sector: string) => edit.moveAgents({ ids: [...ids], sector }, ctx);
		const asks = (sector: string) => (): Question | undefined =>
			movedAtWork({ data: now().data, statuses }, ids, sector).length > 0
				? { kind: "move", ids, to: sector }
				: undefined;
		whenSure(asks(to)(), async () => {
			const done = await step(
				"Move to sector",
				() => call((edit, ctx) => put(edit, ctx, to)),
				() =>
					call(async (edit, ctx) => {
						await put(edit, ctx, from);
						await settle(edit, ctx, data, ids);
					}),
				{ undo: asks(from), redo: asks(to) },
			);
			if (done) {
				say(`${ids.length === 1 ? "Moved" : `${ids.length} agents moved`} to ${name}`, {
					undo: () => show(to, ids[0]),
					act: "Show",
				});
			}
		});
	};

	return { remove, move };
}

/** What is said where some come back, and `refused` don't. */
function refusedWords(refused: readonly { readonly name: string; readonly why: string }[]): string {
	const why = [...new Set(refused.map((each) => each.why))].join(". ");
	return `Undone, but not for ${listed(refused.map(({ name }) => name))}. ${why}`;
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
function removal(data: Data, ids: readonly string[]) {
	const { cells, links, pins } = data;
	const goes = ({ id }: { readonly id: string }) => ids.includes(id);
	const goneCells = cells.filter(goes);
	const inCell = ({ cell }: Data["agents"][number]) => goneCells.some(({ id }) => id === cell);
	const goneAgents = agentsIn(data, ids);
	const gonePins = pins.filter(goes);
	const gone = [...goneAgents, ...gonePins, ...goneCells].map(({ id }): string => id);
	const cards = [...goneCells, ...goneAgents.filter((agent) => !inCell(agent)), ...gonePins];
	return {
		gone,
		name: cards.length === 1 ? sure(cards[0]).name : `${cards.length} cards`,
		back: {
			agents: goneAgents,
			pins: gonePins,
			links: links.filter(({ a, b }) => gone.includes(a) || gone.includes(b)),
			cells: goneCells.map((cell) => ({ cell, members: [] })),
		},
	};
}
