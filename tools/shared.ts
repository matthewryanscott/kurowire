// The tools every agent on a grid has at hand.

import { arr, bool, described, int, num, obj, opt, str } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { TOOLS } from "../briefing.ts";
import { askTool, takeBackTool } from "../questions/tool.ts";
import { RunNote } from "../runs/shape.ts";
import { Name, PlanSteps, ReportState, Words } from "../shapes.ts";
import { Target, targetNamed } from "./names.ts";
import { done, gridTool, type Held, NOTHING, scripted } from "./on-grid.ts";

/** What an agent does with those it reaches, and for the person who looks at its sector. */
export const sharedTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		name: TOOLS.assign,
		direct: true,
		description:
			"Assigns work to one or more agents you reach. Answers at once; each agent's final answer comes back to you by itself " +
			"as a later input, so end your turn after it. They know nothing of your conversation: put in all they need. With " +
			"several tasks, `gather: true` brings the answers back together once all are there, else each comes as it is done.",
		parameters: obj({
			tasks: arr(
				obj({
					to: Target,
					title: described(str({ min: 1, max: 200 }), "The task in a few words, shown to the person."),
					details: described(Words, "What to do, what is known already, and what the answer should hold."),
				}),
				{ min: 1, max: 50 },
			),
			gather: opt(bool()),
		}),
		answers: obj({ tasks: arr(str()) }),
		run: ({ tasks, gather }, { use, desk, ctx, call }) =>
			use.assign(
				{
					tasks: tasks.map(({ to, title, details }) => ({ to: targetNamed(desk, to), title, details })),
					gather: gather ?? false,
					call,
				},
				ctx,
			),
	}),
	gridTool(held, {
		name: TOOLS.message,
		direct: true,
		description:
			"Tells an agent you reach, or everyone in a cell, something to know now. It is read at the next step. Nothing comes back: to get an " +
			`answer, use ${TOOLS.assign}.`,
		parameters: obj({ to: described(Name, "An agent's name, or a cell's: then all in it."), message: Words }),
		answers: obj({ sentTo: str() }),
		run: async ({ to, message }, { use, desk, ctx, call }) => {
			await use.message({ to: targetNamed(desk, to), text: message, call }, ctx);
			return { sentTo: to };
		},
	}),
	askTool(held),
	takeBackTool(held),
	gridTool(held, {
		name: TOOLS.report,
		direct: true,
		description:
			"Says where the work in your sector stands, in one short line the person reads at a glance. `blocked` when you need " +
			"the person, `review` when it is ready to look at, `done` when nothing is left. Work of several steps: give your plan once, " +
			"as you begin, in `steps`; the person sees it on your card. Then only `done` as you get on, along with your next call: `{done: 3}` ticks the first " +
			"three, and the next is under way. None for small things. Something else that is counted: `done` with `of`, such as 12 of " +
			"40 tests. Never estimate.",
		parameters: obj({
			text: opt(described(str({ min: 1, max: 160 }), "Left out: the step you are at.")),
			state: opt(described(ReportState, "Left out: working.")),
			steps: opt(
				described(
					PlanSteps,
					"All steps, in order, each in a few plain words; about eight at most. Anew if the plan changes.",
				),
			),
			done: opt(described(int({ min: 0 }), "How many are done.")),
			of: opt(described(int({ min: 1 }), "Of how many, where that isn't your plan.")),
			progress: opt(described(num({ min: 0, max: 1 }), "A guess, 0 to 1: it draws no bar. Count instead.")),
		}),
		answers: NOTHING,
		run: (args, { use, ctx }) => done(use.report(args, ctx)),
	}),
	gridTool(held, {
		...scripted("background"),
		description:
			"Something you left running (nohup, &) shows on the grid by itself; this says more of it. `name`: what the person " +
			"reads there; `progress`: 0 to 1; `wake: true`: you are told when it ends; `state`: how it ended, which nobody else " +
			"can tell. `run`: which one, by its name or a part of its command; left out, the one begun last.",
		parameters: RunNote,
		answers: obj({ run: str() }),
		run: (args, { use, ctx }) => use.noteRun(args, ctx),
	}),
];
