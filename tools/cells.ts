// What an operator does with cells and notes.

import { arr, described, obj, oneOf, opt, str } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { Goal, Hue, Name } from "../shapes.ts";
import {
	AgentName,
	agentNamed,
	CellName,
	cellIn,
	endNamed,
	NoteName,
	noteOf,
	peerNamed,
	Scope,
	SectorName,
	sectorNamed,
} from "./names.ts";
import { done, gridTool, type Held, NOTHING, scripted } from "./on-grid.ts";

/** All of it in scripts. */
export const cellTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("make_cell"),
		description:
			"Makes a cell: agents of one sector who all reach each other by themselves, and you them. A task assigned to its name is answered by " +
			"one of them for all. `goal` is told to all of it; `notes`, names of notes on the grid, are given to it to read and edit. Leave " +
			"`members` out to spawn agents into it with `cell`. Operators can't be in one.",
		parameters: obj({
			name: Name,
			members: opt(arr(AgentName, { max: 100 })),
			goal: opt(described(Goal, "What it is for, in a sentence or two.")),
			notes: opt(arr(described(Name, "A note's name."), { max: 100 })),
			sector: opt(SectorName),
			hue: opt(Hue),
		}),
		answers: NOTHING,
		run: ({ name, members, goal, notes, sector, hue }, { use, desk, ctx }) =>
			done(
				use.makeCell(
					{
						name,
						members: (members ?? []).map((each) => peerNamed(desk, each)),
						...(goal === undefined ? {} : { goal }),
						...(notes === undefined ? {} : { notes: notes.map((each) => endNamed(desk, each)) }),
						...(sector === undefined ? {} : { sector: sectorNamed(desk, sector) }),
						...(hue === undefined ? {} : { hue }),
					},
					ctx,
				),
			),
	}),
	gridTool(held, {
		...scripted("change_cell"),
		description:
			"Changes a cell's name, goal, colour (`hue`) or who leads it: only what you give. Its agents are told from their next step.",
		parameters: obj({
			cell: CellName,
			name: opt(Name),
			goal: opt(Goal),
			hue: opt(Hue),
			lead: opt(
				described(str({ max: 60 }), "The operator that leads it from now on, you or another; empty: nobody."),
			),
		}),
		answers: NOTHING,
		run: ({ cell, lead, ...change }, { use, desk, ctx }) =>
			done(
				use.updateCell(
					{
						id: cellIn(desk, cell),
						...change,
						...(lead === undefined ? {} : { spawner: lead.trim() === "" ? null : agentNamed(desk, lead) }),
					},
					ctx,
				),
			),
	}),
	gridTool(held, {
		...scripted("dissolve_cell"),
		description:
			"Dissolves a cell: its agents stay on the grid, each on a card of its own, and go on with what they do. What they reached as a cell, " +
			"each other among it, they reach no more.",
		parameters: obj({ cell: CellName }),
		answers: NOTHING,
		run: ({ cell }, { use, desk, ctx }) => done(use.dissolveCell({ id: cellIn(desk, cell) }, ctx)),
	}),
	gridTool(held, {
		...scripted("add_note"),
		description:
			"Makes a note, a Markdown document on the grid with an uplink to you: shared memory for what the project should remember, such as context, a roadmap, tasks or ideas. " +
			"Answers its `document` id, for the document tools.",
		parameters: obj({
			name: Name,
			text: opt(str({ max: 200_000 })),
			scope: opt(Scope),
			sector: opt(SectorName),
		}),
		answers: obj({ document: str() }),
		run: async ({ name, text, scope, sector }, { use, desk, ctx }) => {
			const { thing } = await use.addNote(
				{
					name,
					...(text === undefined ? {} : { text }),
					...(scope === undefined ? {} : { scope }),
					...(sector === undefined ? {} : { sector: sectorNamed(desk, sector) }),
				},
				ctx,
			);
			return { document: thing as string };
		},
	}),
	gridTool(held, {
		...scripted("change_note"),
		description:
			"Changes a note's name, which is its document's everywhere, or which agents see it, from their next step: only what you give.",
		parameters: obj({
			note: NoteName,
			name: opt(Name),
			scope: opt(
				described(
					oneOf("linked", "grid"),
					"Who sees it from now on: all on the grid (`grid`), or those an uplink joins to it, and operators (`linked`); left out: as " +
						"now. A person can make one global.",
				),
			),
		}),
		answers: NOTHING,
		run: ({ note, ...change }, { use, desk, ctx }) =>
			done(use.changeNote({ id: noteOf(desk, note), ...change }, ctx)),
	}),
];
