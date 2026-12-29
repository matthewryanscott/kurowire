// What a person does with groups of notes, each a step to take back: put together, taken out, ordered, named and tinted.
// The server says what came of it, and what it was before.

import type { Context } from "@earendil-works/pi-roam/v1";
import { groupWith } from "../board.ts";
import { readCell } from "../collapsed.ts";
import type { Point } from "../geometry.ts";
import type { Edit } from "../kurowire.ts";
import type { Grouping, SeenAnew, Tint } from "../shapes.ts";
import { sure } from "../sure.ts";
import { counted, firstOf, listed } from "../words.ts";
import type { Joining } from "./joining.ts";
import type { Scene } from "./scene.ts";
import { areGone, type Steps } from "./steps.ts";

type Came = Awaited<ReturnType<Edit["groupNotes"]>>;

/** Regroups notes `ids` by `first`; what came of it, `undefined` where it was refused. */
async function regroupBy(
	{ call, step, scene }: Steps & { readonly scene: Scene },
	{ label, ids }: { readonly label: string; readonly ids: readonly string[] },
	first: (edit: Edit, ctx: Context) => Promise<Came>,
	said?: (came: Came) => string,
): Promise<Came | undefined> {
	let came: Came | undefined;
	const put = (way: "back" | "forth") => () => call((edit, ctx) => edit.regroup(sure(came)[way], ctx));
	const done = await step(
		{
			label,
			on: () => [
				...ids,
				...(came === undefined ? [] : [came.back, came.forth]).flatMap(({ groups, gone }) => [
					...groups.map(({ id }) => id),
					...gone,
				]),
			],
			undo: put("back"),
			redo: put("forth"),
			isOver: areGone(scene, ids),
		},
		said === undefined ? undefined : () => said(sure(came)),
		() =>
			call(async (edit, ctx) => {
				came = await first(edit, ctx);
			}),
	);
	return done ? came : undefined;
}

export function groupStepsOf(scene: Scene, steps: Steps) {
	const { now, setSelected } = scene;
	const having = { ...steps, scene };
	const groupAt = (id: string) => now().data.groups.find((group) => group.id === id);
	const nameOf = (ids: readonly string[]): string => {
		const [only] = ids;
		return ids.length === 1
			? (now().data.pins.find(({ id }) => id === only)?.name ?? "It")
			: counted(ids.length, "note");
	};

	/** What is said of notes `ids` put in a group, with others or into `into`. */
	const puts = (ids: readonly string[], into: string | undefined): string => {
		if (into === undefined) {
			return `${nameOf(ids)} are a group now`;
		}
		const old = groupAt(into);
		return old === undefined
			? `${nameOf(ids)} grouped with ${nameOf([into])}`
			: `${nameOf(ids)} put into ${old.name}`;
	};

	/** Puts notes in one group: `into` one, with the note `into`, or all of them in a new one. */
	const groupNotes = async (ids: readonly string[], { into, before }: Partial<Joining> = {}): Promise<void> => {
		const old = into === undefined ? undefined : groupAt(into);
		const isOrder = old !== undefined && ids.every((id) => old.notes.includes(id));
		const came = await regroupBy(
			having,
			{ label: isOrder ? "Move in the list" : "Group notes", ids },
			(edit, ctx) =>
				edit.groupNotes(
					{
						notes: [...ids],
						...(into === undefined ? {} : { into }),
						...(before === undefined ? {} : { before }),
					},
					ctx,
				),
			isOrder ? undefined : ({ seen }) => saidOf(puts(ids, into), seen),
		);
		if (came === undefined || isOrder) {
			return;
		}
		// What was just put there is what one sees of it.
		readCell(came.id, old === undefined ? undefined : ids[0]);
		setSelected(new Set([came.id]));
	};

	/** Gives notes `ids` cards of their own: the first at `at`, else beside their group. */
	const takeOutNotes = async (ids: readonly string[], at?: Point): Promise<void> => {
		const { data } = now();
		const from = groupWith(data, ids[0] ?? "")?.name ?? "the group";
		const came = await regroupBy(
			having,
			{ label: "Take out of the group", ids },
			(edit, ctx) => edit.takeOutNotes({ notes: [...ids], ...at }, ctx),
			({ seen }) => saidOf(`${nameOf(ids)} taken out of ${from}`, seen),
		);
		if (came !== undefined) {
			setSelected(new Set(ids));
		}
	};

	const ungroupNotes = async (id: string): Promise<void> => {
		const group = groupAt(id);
		if (group === undefined) {
			return;
		}
		const came = await regroupBy(
			having,
			{ label: "Ungroup", ids: group.notes },
			(edit, ctx) => edit.ungroupNotes({ id }, ctx),
			({ seen }) => saidOf(`${group.name} is ungrouped`, seen),
		);
		if (came !== undefined) {
			setSelected(new Set(group.notes));
		}
	};

	/** Moves note `id` up or down in its group. */
	const orderNote = (id: string, by: 1 | -1): void => {
		const group = groupWith(now().data, id);
		const at = group?.notes.indexOf(id) ?? -1;
		if (group === undefined || at + by < 0 || at + by >= group.notes.length) {
			return;
		}
		const before = group.notes[by === 1 ? at + 2 : at - 1];
		void groupNotes([id], { into: group.id, ...(before === undefined ? {} : { before }) });
	};

	return { groupNotes, takeOutNotes, ungroupNotes, orderNote, ...changingOf(scene, steps) };
}

/** What else is changed of notes and groups: a name, a sector, a tint. */
function changingOf(scene: Scene, { call, step }: Steps) {
	const { now } = scene;
	const renameGroup = async (id: string, name: string): Promise<void> => {
		const was = now().data.groups.find((group) => group.id === id)?.name;
		if (was === undefined || was === name) {
			return;
		}
		const put = (to: string) => () => call((edit, ctx) => edit.renameGroup({ id, name: to }, ctx));
		await step({
			label: "Rename the group",
			on: () => [id],
			undo: put(was),
			redo: put(name),
			isOver: areGone(scene, [id]),
		});
	};

	/** Moves notes and groups to sector `to`; taken back, each is where and in what it was. */
	const moveNotes = async (ids: readonly string[], to: string): Promise<void> => {
		const { groups, links, pins } = now().data;
		const all = [...groups, ...pins].filter(({ id, sector }) => ids.includes(id) && sector !== to);
		const [first] = all;
		if (first === undefined) {
			return;
		}
		const touched = groups.filter(({ id, notes }) => ids.includes(id) || notes.some((note) => ids.includes(note)));
		const isOf = (end: string) => touched.some(({ id }) => id === end);
		const go = (sector: string) => call((edit, ctx) => edit.moveNotes({ ids: [...ids], sector }, ctx));
		const back: Grouping = {
			groups: touched.map((group) => ({ ...group, notes: [...group.notes] })),
			gone: [],
			spots: all.flatMap(({ id, x, y }) => (isOf(id) ? [] : [{ id, x, y }])),
			links: links.filter(({ a, b }) => isOf(a) || isOf(b)).map(({ a, b }) => ({ a, b })),
			cut: [],
		};
		await step(
			{
				label: "Move to sector",
				on: () => all.flatMap(({ id }) => [id, `at ${id}`]),
				redo: () => go(to),
				undo: async () => (await go(first.sector)) && call((edit, ctx) => edit.regroup(back, ctx)),
				isOver: areGone(scene, ids),
			},
			() => {
				const name = now().data.sectors.find(({ id }) => id === to)?.name ?? "the sector";
				return `${all.length === 1 ? first.name : `${all.length} cards`} moved to ${name}`;
			},
		);
	};

	/** Tints notes and groups `ids`; `undefined`: takes that off. */
	const tint = async (ids: readonly string[], to: Tint | undefined): Promise<void> => {
		const { groups, pins } = now().data;
		const were = [...pins, ...groups]
			.filter(({ id }) => ids.includes(id))
			.map((one) => ({ id: one.id, tint: one.tint ?? null }));
		const put = (of: typeof were) => () => call((edit, ctx) => edit.tint({ of }, ctx));
		await step({
			label: "Tint",
			on: () => ids.map((id) => `tint of ${id}`),
			undo: put(were),
			redo: put(were.map(({ id }) => ({ id, tint: to ?? null }))),
			isOver: areGone(scene, ids),
		});
	};

	return { renameGroup, moveNotes, tint };
}

/** `what` was done, and whose sight of which notes changed by it. */
export function saidOf(what: string, seen: readonly SeenAnew[]): string {
	const said = new Map<string, string[]>();
	const say = (whose: string, note: string) => said.set(whose, [...(said.get(whose) ?? []), note]);
	for (const { note, everyone, more, fewer } of seen) {
		if (everyone) {
			say("Every agent on this grid now sees", note);
		} else if (more.length > 0) {
			say(`${firstOf(more)} now ${more.length === 1 ? "sees" : "see"}`, note);
		}
		if (fewer.length > 0) {
			say(`${firstOf(fewer)} no longer ${fewer.length === 1 ? "sees" : "see"}`, note);
		}
	}
	return [what, ...[...said].map(([whose, notes]) => `${whose} ${listed(notes)}`)].join(". ");
}
