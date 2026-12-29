// Notes grouped on one card, and tinted.

import {
	grouped,
	groupingTo,
	groupThere,
	notesMoved,
	regrouped,
	seenAnew,
	takenOut,
	tinted,
	ungrouped,
} from "../board/groups.ts";
import { checkName } from "../board/names.ts";
import { groupWith } from "../board.ts";
import { newId } from "../deliver.ts";
import { actorKind, readySector } from "../ops/site.ts";
import type { Root } from "../root.ts";
import type { Group } from "../shapes.ts";
import { edit, GLOBALS_MAX, KurowireStore } from "../store.ts";
import { type Calls, type Members, placeOf } from "./calls.ts";

type By = Parameters<typeof grouped>[2];

export const groupCalls = ({ grid, asked, changed }: Calls) => {
	/** Regroups by `change`; what came of it, and of the group that `about` names then. */
	const regroups = (
		ctx: Root,
		change: (board: Parameters<typeof grouped>[0], by: By) => Parameters<typeof grouped>[0],
		about: (board: Parameters<typeof grouped>[0]) => Group | undefined,
	) =>
		asked(ctx, async ({ root }, actor, board) => {
			const { items } = await (await root.get(KurowireStore, {})).globals.all.page({}, GLOBALS_MAX, root);
			const globals = items.map(({ thing }) => thing);
			let before = board;
			const now = await edit(
				grid,
				(next) => {
					before = next;
					return change(next, actorKind(actor));
				},
				root,
			);
			return {
				id: about(now)?.id ?? "",
				name: about(now)?.name ?? "",
				seen: seenAnew(before, now, globals),
				back: groupingTo(now, before),
				forth: groupingTo(before, now),
			};
		});
	return {
		groupNotes: async ({ notes, into, before, name, ...at }, ctx) => {
			const id = `group-${newId()}`;
			return regroups(
				ctx,
				(board, by) => {
					if (name !== undefined) {
						checkName(board, name);
					}
					return grouped(board, { id, notes, into, before, name, at: placeOf(at) }, by);
				},
				(board) => groupWith(board, notes[0] ?? ""),
			);
		},
		takeOutNotes: ({ notes, ...at }, ctx) =>
			regroups(
				ctx,
				(board) => takenOut(board, notes, placeOf(at)),
				() => undefined,
			),
		ungroupNotes: ({ id }, ctx) =>
			regroups(
				ctx,
				(board) => ungrouped(board, id),
				() => undefined,
			),
		renameGroup: ({ id, name }, ctx) =>
			changed(ctx, (board) => {
				groupThere(board, id);
				checkName(board, name, id);
				return { ...board, groups: board.groups.map((group) => (group.id === id ? { ...group, name } : group)) };
			}),
		moveNotes: ({ ids, sector }, ctx) =>
			changed(ctx, (board) => {
				readySector(board, sector);
				return notesMoved(board, ids, sector);
			}),
		tint: ({ of }, ctx) => changed(ctx, (board) => tinted(board, of)),
		regroup: (grouping, ctx) => changed(ctx, (board) => regrouped(board, grouping)),
	} satisfies Partial<Members>;
};
