// What an operator changes of notes and groups of them: what they are called, look like and who sees them, and which stand
// on one card.

import { arr, described, invalid, obj, oneOf, opt, str } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { Name, SeenAnew, TINTS } from "../shapes.ts";
import { At, placeOf } from "./arranging.ts";
import { groupNamed, NoteName, NoteOrGroup, noteOf, noteOrGroup, SectorName, sectorNamed } from "./names.ts";
import { done, gridTool, type Held, NOTHING, scripted } from "./on-grid.ts";

export const groupTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("change_note"),
		description:
			"Changes a note, or a group of notes: its name (a note's is its document's everywhere), its tint, its sector, or which agents see it, from their next step. Only " +
			"what you give. A note in a group is seen by whom the group is.",
		parameters: obj({
			note: NoteOrGroup,
			name: opt(Name),
			scope: opt(
				described(
					oneOf("linked", "grid"),
					"Who sees it from now on: all on the grid (`grid`), or those an uplink joins to it, and operators (`linked`); left out: as " +
						"now. A person can make a note global.",
				),
			),
			tint: opt(described(oneOf(...TINTS, "none"), "What it looks like is the theme's.")),
			sector: opt(described(SectorName, "The sector it moves to: a group with all in it, a note out of its group.")),
		}),
		answers: NOTHING,
		run: ({ note, tint, sector, ...change }, { use, desk, ctx }) =>
			done(
				use.changeNote(
					{
						id: noteOrGroup(desk, note),
						...change,
						...(tint === undefined ? {} : { tint: tint === "none" ? null : tint }),
						...(sector === undefined ? {} : { sector: sectorNamed(desk, sector) }),
					},
					ctx,
				),
			),
	}),
	gridTool(held, {
		...scripted("group_notes"),
		description:
			"Puts notes of one sector on one card, a group: it is linked and seen as one. `into`: a group they join, or a note they make a new one with; that decides who sees them, " +
			"or else the first of `notes`. Their uplinks come along. In a group already, they are put last: so you order it. `seen`: which of them agents see now that didn't (`more`, or `everyone` on the grid), or no longer do (`fewer`). Tell the person if that " +
			"matters.",
		parameters: obj({
			notes: arr(NoteName, { min: 1, max: 100 }),
			into: opt(NoteOrGroup),
			name: opt(described(Name, "What a new group is called; left out: after its first note.")),
			at: At,
		}),
		answers: obj({ group: str(), seen: arr(SeenAnew) }),
		run: async ({ notes, into, name, at }, { use, desk, ctx }) => {
			const { name: group, seen } = await use.groupNotes(
				{
					notes: notes.map((each) => noteOf(desk, each)),
					...(into === undefined ? {} : { into: noteOrGroup(desk, into) }),
					...(name === undefined ? {} : { name }),
					...placeOf(desk, at),
				},
				ctx,
			);
			return { group, seen };
		},
	}),
	gridTool(held, {
		...scripted("ungroup_notes"),
		description:
			"Takes notes out of their group, each on a card of its own again, with who saw it and its uplinks as they were; or, for a group's name, all of it. The last one left in a " +
			"group is out too. `seen` as in `group_notes`.",
		parameters: obj({
			notes: arr(NoteOrGroup, { min: 1, max: 100 }),
			at: At,
		}),
		answers: obj({ seen: arr(SeenAnew) }),
		run: async ({ notes, at }, { use, desk, ctx }) => {
			const [first = ""] = notes;
			const group = groupNamed(desk, first);
			if (group !== undefined && notes.length > 1) {
				throw invalid("args", "kurowire: one group at a time, or notes by their names");
			}
			const { seen } =
				group === undefined
					? await use.takeOutNotes({ notes: notes.map((each) => noteOf(desk, each)), ...placeOf(desk, at) }, ctx)
					: await use.ungroupNotes({ id: group.id }, ctx);
			return { seen };
		},
	}),
];
