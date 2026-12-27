// How an agent asks the person. What it gives is all they see, so what can't be answered as it stands is refused here.

import { described, epochNow, obj, str } from "@earendil-works/pi-roam/v1";
import { raiseAsAgents } from "@earendil-works/pi-roam/v1/worker";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { TOOLS } from "../briefing.ts";
import { done, gridTool, type Held, NOTHING, scripted } from "../tools/on-grid.ts";
import { checkMatter, Matter, QuestionsRequest } from "./kept.ts";

export const askTool = (held: Held): HarnessTool =>
	gridTool(held, {
		name: TOOLS.ask,
		direct: true,
		description:
			"Asks the person for a decision that is theirs, as a form they answer with a press or in their own words, all of it or some. They see " +
			"only what you write here, perhaps hours later, on a phone, among questions of other agents: so each question says by itself what it is " +
			"about. Questions of one matter go in one call. It answers at once; what they say comes to you as a later input, so end your turn if " +
			`nothing goes on without it. To ask another agent, use ${TOOLS.assign}.`,
		parameters: Matter,
		answers: obj({ asked: str() }),
		run: async (matter, { use, ctx, raising }) => {
			checkMatter(matter);
			const at = epochNow();
			const { request } = await raiseAsAgents(QuestionsRequest, { input: matter, why: "" }, raising);
			const { about, questions, meanwhile } = matter;
			await use.ask({ id: request, at, about, waits: meanwhile === undefined, questions: questions.length }, ctx);
			return { asked: matter.about };
		},
	});

/** In scripts: an agent is told of it while something it asked is open. */
export const takeBackTool = (held: Held): HarnessTool =>
	gridTool(held, {
		...scripted("withdraw_question"),
		description:
			"Takes back something you asked the person that is open: they answered it in the conversation, or it no longer matters. " +
			"They see that you did, and why.",
		parameters: obj({
			about: described(str({ min: 1, max: 200 }), "What it is about, as you named it."),
			because: described(
				str({ min: 1, max: 500 }),
				"Why, to the person: how you read what they wrote, or what made it pointless.",
			),
		}),
		answers: NOTHING,
		run: (args, { use, ctx }) => done(use.unask(args, ctx)),
	});
