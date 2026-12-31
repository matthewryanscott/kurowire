// What an agent asks, in its own words, for a card that shows no conversation: that is what one zoomed out to look for. The questions are
// Pi's, who has them for whoever may answer; anybody else reads what they are about.

import { useRequest } from "@earendil-works/pi-roam/v1/web";
import type { Doing } from "../kurowire.ts";
import { useOpenAsked } from "../questions/held.ts";
import { useAsking } from "../questions/here.tsx";
import type { Matter } from "../questions/kept.ts";
import type { Agent } from "../shapes.ts";
import { plainWords } from "../words.ts";

/** Those of its questions that are still open. Only for one that asks: it is looked up for whom it is called. */
export function useQuestion({ id }: Pick<Agent, "id">, does: Doing): string {
	const { open, may } = useOpenAsked(id);
	const first = open.find(({ waits }) => waits) ?? open[0];
	const { shown } = useRequest(may ? first?.id : undefined);
	const about = useAsking(id)?.words ?? does.words;
	const { questions = [] } = (shown?.available === true ? shown.input : {}) as Partial<Matter>;
	const words = questions
		.filter((_, at) => first?.left.includes(at))
		.map(({ question }) => plainWords(question))
		.join(" · ");
	return words || about;
}
