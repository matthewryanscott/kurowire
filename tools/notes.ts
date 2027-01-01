// What an operator does with notes: makes one, shows what the project has already, takes it off and deletes it.

import { arr, bool, described, int, invalid, obj, opt, str, ThingId } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Desk, Height, Name, Tint, Width } from "../shapes.ts";
import { At, placeOf, sizeOf } from "./arranging.ts";
import { groupIn, NoteName, NoteOrGroup, noteOf, noteOrGroup, Scope, SectorName, sectorNamed } from "./names.ts";
import { done, gridTool, type Held, NOTHING, scripted } from "./on-grid.ts";

/** The sector a new note goes in: that of its group, where it comes into one. */
function whereOf(desk: Desk, sector: string | undefined, group: string | undefined) {
	const wanted = sector === undefined ? undefined : sectorNamed(desk, sector);
	if (group === undefined) {
		return wanted === undefined ? {} : { sector: wanted };
	}
	const id = groupIn(desk, group);
	const at = sectorNamed(desk, desk.groups.find((each) => each.id === id)?.sector ?? "");
	return { group: id, sector: at };
}

export const noteTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("add_note"),
		description:
			"Makes a note, a Markdown document on the grid with an uplink to you, as large as its text needs: shared memory for what the project should remember, such as context, a roadmap, tasks or ideas. " +
			"Answers its `document` id, for the document tools.",
		parameters: obj({
			name: Name,
			text: opt(str({ max: 200_000 })),
			scope: opt(Scope),
			sector: opt(SectorName),
			at: At,
			width: opt(described(Width, "Left out: as its text needs.")),
			height: opt(described(Height, "The same; more scrolls. With neither, it grows as agents write more.")),
			tint: opt(Tint),
			group: opt(described(Name, "A group of notes it comes into. That says where it stands, and who sees it.")),
		}),
		answers: obj({ document: str() }),
		run: async ({ name, text, scope, sector, at, width, height, tint, group }, { use, desk, ctx }) => {
			const { thing } = await use.addNote(
				{
					name,
					...(text === undefined ? {} : { text }),
					...(scope === undefined ? {} : { scope }),
					...whereOf(desk, sector, group),
					...placeOf(desk, at),
					...sizeOf({ width, height }),
					...(tint === undefined ? {} : { tint }),
				},
				ctx,
			);
			return { document: thing as string };
		},
	}),
	gridTool(held, {
		...scripted("show_note"),
		description:
			"Shows a document, board or widget from this project on the grid, with an uplink to you. Only people can pin or read database Views. One that sector shows already stays as it is: `place` moves it. A new one is " +
			"made with `add_note`.",
		parameters: obj({
			thing: described(ThingId, "Its id, as Pi's own tools for it and for the project list it."),
			sector: opt(SectorName),
			scope: opt(Scope),
			at: At,
			width: opt(described(Width, "420 when left out.")),
			height: opt(described(Height, "360 when left out; more scrolls.")),
		}),
		answers: NOTHING,
		run: ({ sector, at, width, height, ...note }, { use, desk, ctx }) =>
			done(
				use.showThing(
					{
						...note,
						...(sector === undefined ? {} : { sector: sectorNamed(desk, sector) }),
						...placeOf(desk, at),
						...sizeOf({ width, height }),
					},
					ctx,
				),
			),
	}),
	gridTool(held, {
		...scripted("take_off_note"),
		description:
			"Takes a note off the grid, or a group with all in it. The documents stay in the project with all that is in them, and `show_note` puts one on again.",
		parameters: obj({ note: NoteOrGroup }),
		answers: NOTHING,
		run: ({ note }, { use, desk, ctx }) => done(use.remove({ ids: [noteOrGroup(desk, note)], archive: false }, ctx)),
	}),
	gridTool(held, {
		...scripted("delete_note"),
		description:
			"Deletes a note of this grid with the document, board or widget it shows, for everyone and for good: nothing brings it back. Only when the person asks for that; else " +
			"`take_off_note`. Where more than this grid loses it, it does nothing and answers `deleted: false`, with the other grids that show it (`alsoOn`, and how many `others` the person may not see) " +
			"and whether it is `global`: tell the person, and call it again with `everywhere` if they want that.",
		parameters: obj({
			note: NoteName,
			everywhere: opt(
				described(bool(), "Whether it is to go from everywhere, as the person said knowing where it is."),
			),
		}),
		answers: obj({ deleted: bool(), alsoOn: arr(str()), others: int(), global: bool() }),
		run: async ({ note, everywhere = false }, { use, desk, ctx }) => {
			const id = noteOf(desk, note);
			if (id === "") {
				throw invalid("args", `kurowire: ${note} isn't on this grid, so it isn't yours to delete`);
			}
			const { deleted, ends } = await use.deleteNotes({ ids: [id], everywhere }, ctx);
			const [end] = ends;
			return {
				deleted,
				alsoOn: end?.alsoOn ?? [],
				others: end?.others ?? 0,
				global: end?.isGlobal === true,
			};
		},
	}),
];
