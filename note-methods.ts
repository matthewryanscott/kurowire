// What a grid's contract (`contract.ts`) has for what is done with notes: made, deleted, seen by others, on one card, tinted. Data only: every facet imports it.

import { arr, bool, int, method, obj, oneOf, opt, str, ThingId } from "@earendil-works/pi-roam/v1";
import { NoteEnd } from "./seen.ts";
import { Beside, Coordinate, Grouping, Height, Id, Name, NoteScope, orNull, Regrouped, Tint, Width } from "./shapes.ts";

/** What is changed of a note, or of a group of them; the rest stays. `tint`: `null` takes it off. */
export const NoteChange = obj({
	id: Id,
	name: opt(Name),
	scope: opt(oneOf("linked", "grid")),
	tint: opt(orNull(Tint)),
	sector: opt(Id),
});

/** What a person does, and an operator. */
export const NOTE_METHODS = {
	addNote: method(
		obj({
			name: Name,
			text: opt(str({ max: 200_000 })),
			sector: opt(Id),
			/** Left out: the whole grid. */
			scope: opt(NoteScope),
			x: opt(Coordinate),
			y: opt(Coordinate),
			beside: opt(Beside),
			/** Left out: as large as its text needs, and larger as agents write more in it. */
			w: opt(Width),
			h: opt(Height),
			tint: opt(Tint),
			/** The group it comes into: that says where it is, and who sees it. */
			group: opt(Id),
		}),
		obj({ id: Id, thing: ThingId }),
	),
	/** What goes with notes that are deleted, and which may not be: asked before `deleteNotes`. */
	noteEnds: method(obj({ ids: arr(str(), { min: 1, max: 1000 }) }), arr(NoteEnd)),
	/**
	 * Deletes what notes show, for everyone and for good, and takes it off every grid. `everywhere`: also where more
	 * than this grid's agents lose it; without that nothing is done then but to say so (`ends`).
	 */
	deleteNotes: method(
		obj({ ids: arr(str(), { min: 1, max: 1000 }), everywhere: bool() }),
		obj({ deleted: bool(), ends: arr(NoteEnd) }),
	),
	/**
	 * Says who sees a note. Making one global, or no longer, is a person's: its document moves to Pi's Global
	 * place, or back to this project, and with that leaves the grids of others. While there are such and `leave` isn't
	 * given nothing is done, and `others` says how many.
	 */
	setScope: method(obj({ id: Id, scope: NoteScope, leave: opt(bool()) }), obj({ others: int({ min: 0 }) })),
	/**
	 * Puts notes of one sector on one card: a new group, or `into` one, or with the note `into`. They take on who sees
	 * that, or the first of them, and bring their uplinks along. Answers who sees which of them now that didn't, or no
	 * longer does, as each of these three does.
	 */
	groupNotes: method(
		obj({
			notes: arr(Id, { min: 1, max: 500 }),
			into: opt(Id),
			/** Before which of those in it; left out: after all. */
			before: opt(Id),
			/** Left out: after its first note. */
			name: opt(Name),
			x: opt(Coordinate),
			y: opt(Coordinate),
			beside: opt(Beside),
		}),
		Regrouped,
	),
	/** Puts notes on cards of their own again, at a spot or beside their group. A single one left in it is out too. */
	takeOutNotes: method(
		obj({ notes: arr(Id, { min: 1, max: 500 }), x: opt(Coordinate), y: opt(Coordinate), beside: opt(Beside) }),
		Regrouped,
	),
	/** All its notes stay, each on a card of its own. */
	ungroupNotes: method(obj({ id: Id }), Regrouped),
	/** Moves notes, and groups with all in them, to another sector. */
	moveNotes: method(obj({ ids: arr(Id, { min: 1, max: 500 }), sector: Id })),
	renameGroup: method(obj({ id: Id, name: Name })),
	/** Tints notes and groups, or takes that off (`null`). */
	tint: method(obj({ of: arr(obj({ id: Id, tint: orNull(Tint) }), { min: 1, max: 1000 }) })),
};

/** A person's alone. */
export const GROUP_BACK = {
	/** Puts groups back to what they were, or to what became of them. */
	regroup: method(Grouping),
};
