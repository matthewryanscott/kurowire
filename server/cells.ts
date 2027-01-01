// Cells and notes on a grid.

import { invalid, type SessionId } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { ledBy, withCell, withoutCells } from "../board/changes.ts";
import { groupThere } from "../board/groups.ts";
import { checkName, freeCell } from "../board/names.ts";
import { noteSize } from "../board/note-size.ts";
import { freeSpot } from "../board/spots.ts";
import { agentOf, type Board, cellOf, sectorOf } from "../board.ts";
import { newId } from "../deliver.ts";
import { deleteNotes, endsOf } from "../ops/note-ends.ts";
import { addNote, setScope } from "../ops/notes.ts";
import { showThing } from "../ops/shown.ts";
import { actorKind } from "../ops/site.ts";
import { CORE, type Pin } from "../shapes.ts";
import { edit } from "../store.ts";
import { sure } from "../sure.ts";
import { VIEW_KIND } from "../view-card.ts";
import { type Calls, type Members, placeOf, spotOf } from "./calls.ts";

export const cellCalls = ({ grid, asked, changed, looks }: Calls) =>
	({
		makeCell: ({ name, hue, members, goal, spawner, notes, sector, ...at }, ctx) =>
			asked(ctx, async ({ root }, actor) => {
				const { operator } = actor;
				const id = `cell-${newId()}`;
				const cell = {
					id,
					hue: hue ?? "violet",
					goal: goal?.trim() ?? "",
					// Who makes it leads it: they reach each other both ways.
					spawner: spawner ?? operator?.id ?? null,
					members,
					notes: notes ?? [],
					at: placeOf(at),
				};
				const otherwise = sector ?? operator?.sector ?? CORE;
				await edit(
					grid,
					(board) => {
						if (name !== undefined) {
							checkName(board, name);
						}
						const as = { name: name ?? freeCell(board), sector: sectorFor(board, members, otherwise) };
						return withCell(board, { ...cell, ...as }, actorKind(actor));
					},
					root,
				);
				return { id };
			}),
		updateCell: ({ id, spawner, ...change }, ctx) =>
			changed(ctx, (board, by) => {
				checkCell(board, id);
				if (change.name !== undefined) {
					checkName(board, change.name, id);
				}
				const cells = board.cells.map((cell) => (cell.id === id ? { ...cell, ...change } : cell));
				const now = { ...board, cells };
				return spawner === undefined ? now : ledBy(now, id, spawner, by);
			}),
		dissolveCell: ({ id }, ctx) =>
			changed(ctx, (board) => {
				checkCell(board, id);
				return withoutCells(board, [id]);
			}),
		addNote: (args, ctx) =>
			asked(ctx, async (site, actor, board) => {
				// In a group it is where that is; refused before there is a document.
				const group = args.group === undefined ? undefined : groupThere(board, args.group);
				const { id, thing } = await addNote(site, actor, {
					name: args.name,
					text: args.text ?? "",
					sector: group?.sector ?? args.sector ?? actor.operator?.sector ?? CORE,
					scope: args.scope ?? "grid",
					at: placeOf(args),
					...sizeOf(args),
					tint: args.tint,
					group: args.group,
				});
				return { id, thing };
			}),
		noteEnds: ({ ids }, ctx) => looks(ctx, (site, actor) => endsOf(site, actor, ids)),
		deleteNotes: (args, ctx) => asked(ctx, (site, actor) => deleteNotes(site, actor, args)),
		setScope: ({ id, scope, leave }, ctx) =>
			asked(ctx, async (site, actor) => ({
				others: await setScope(site, actor, { id, scope, leave: leave ?? false }, ctx),
			})),
		pin: ({ scope, x, y, ...args }, ctx) =>
			asked(ctx, async (site, actor) => {
				const { root } = site;
				const kind = await (await root.get(Things, {})).kindOf({ thing: args.thing }, root);
				if (kind !== null && kind !== args.kind) {
					throw invalid("args", "kurowire: that thing does not match the card");
				}
				if (args.kind === VIEW_KIND) {
					if (scope === "global") {
						throw invalid("args", "kurowire: keep the View in its project");
					}
					const pin = await showThing(site, actor, { ...args, scope: scope ?? "grid", at: spotOf({ x, y }) });
					return { id: pin.id };
				}
				const id = `pin-${newId()}`;
				const isIt = (pin: Pin) => pin.thing === args.thing && pin.sector === args.sector;
				const { pins } = await edit(
					grid,
					(board) => {
						if (board.pins.some(isIt)) {
							return board;
						}
						const spot = spotOf({ x, y }) ?? freeSpot(board, args.sector, args);
						return {
							...board,
							pins: [...board.pins, { ...args, ...spot, scope: scope ?? "grid", grows: false, id }],
						};
					},
					root,
				);
				return { id: sure(pins.find(isIt)).id };
			}),
	}) satisfies Partial<Members>;

/** How large a new note is: as it is said, else as its text needs, and then it grows with that. */
function sizeOf({ text = "", w, h }: Parameters<Members["addNote"]>[0]) {
	const fits = noteSize(text, w);
	return { size: { w: fits.w, h: h ?? fits.h }, grows: w === undefined && h === undefined };
}

function checkCell(board: Board, id: string): void {
	if (cellOf(board, id) === undefined) {
		throw invalid("args", "kurowire: that cell is not on the grid any more");
	}
}

/** The sector a new cell goes in: that of who joins it, else `otherwise`. */
function sectorFor(board: Board, members: readonly SessionId[], otherwise: string): string {
	const first = members.map((id) => agentOf(board, id)).find((agent) => agent !== undefined);
	if (members.length > 0 && first === undefined) {
		throw invalid("args", "kurowire: those agents are not on the grid any more");
	}
	const sector = first?.sector ?? otherwise;
	if (sectorOf(board, sector) === undefined) {
		throw invalid("args", "kurowire: that sector is closed");
	}
	return sector;
}
