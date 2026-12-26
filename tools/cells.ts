// What an operator does with cells.

import { arr, described, obj, opt, str } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { Goal, Hue, Name } from "../shapes.ts";
import { At, placeOf } from "./arranging.ts";
import { AgentName, agentNamed, CellName, cellIn, endNamed, peerNamed, SectorName, sectorNamed } from "./names.ts";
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
			at: At,
		}),
		answers: NOTHING,
		run: ({ name, members, goal, notes, sector, hue, at }, { use, desk, ctx }) =>
			done(
				use.makeCell(
					{
						name,
						members: (members ?? []).map((each) => peerNamed(desk, each)),
						...(goal === undefined ? {} : { goal }),
						...(notes === undefined ? {} : { notes: notes.map((each) => endNamed(desk, each)) }),
						...(sector === undefined ? {} : { sector: sectorNamed(desk, sector) }),
						...(hue === undefined ? {} : { hue }),
						...placeOf(desk, at),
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
];
