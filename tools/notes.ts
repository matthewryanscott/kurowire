// What an operator does with notes the project has already: puts one on the grid, and takes one off.

import { described, obj, opt, ThingId } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { NoteName, noteOf, Scope, SectorName, sectorNamed } from "./names.ts";
import { done, gridTool, type Held, NOTHING, scripted } from "./on-grid.ts";

export const noteTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("show_note"),
		description:
			"Shows a document, a board or a widget that is in the project already as a note on the grid, with an uplink to you. A new one is " +
			"made with `add_note`.",
		parameters: obj({
			thing: described(ThingId, "Its id, as Pi's own tools for it and for the project list it."),
			sector: opt(SectorName),
			scope: opt(Scope),
		}),
		answers: NOTHING,
		run: ({ sector, ...note }, { use, desk, ctx }) =>
			done(use.showThing({ ...note, ...(sector === undefined ? {} : { sector: sectorNamed(desk, sector) }) }, ctx)),
	}),
	gridTool(held, {
		...scripted("take_off_note"),
		description:
			"Takes a note off the grid. Its document stays in the project with all that is in it, and `show_note` puts it on again.",
		parameters: obj({ note: NoteName }),
		answers: NOTHING,
		run: ({ note }, { use, desk, ctx }) => done(use.remove({ ids: [noteOf(desk, note)], archive: false }, ctx)),
	}),
];
