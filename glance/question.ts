// What an agent asks, in its own words, for a card that shows no conversation: that is what one zoomed out to look for. The questions are
// Pi's, who has them for whoever may answer; anybody else reads what they are about.

import { useRequest } from "@earendil-works/pi-roam/v1/web";
import type { Doing } from "../kurowire.ts";
import { useOpenAsked } from "../questions/held.ts";
import { useAsking } from "../questions/here.tsx";
import type { Asked, Matter, One } from "../questions/kept.ts";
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

/** A question that is alone, by its place in its matter. */
export interface Alone {
	readonly asked: Asked;
	readonly matter: Matter;
	readonly at: number;
	readonly one: One;
}
/** What it asks where that is one question with something to pick, for somebody who may answer; `undefined`: it isn't, or not known yet. */
export function useAlone({ id }: Pick<Agent, "id">): Alone | undefined {
	const { open, may } = useOpenAsked(id);
	const [asked] = open;
	const isAlone = open.length === 1 && asked?.left.length === 1;
	const { shown } = useRequest(may && isAlone ? asked?.id : undefined);
	const matter = shown?.available === true ? (shown.input as Matter) : undefined;
	const [at = 0] = asked?.left ?? [];
	const one = matter?.questions[at];
	return isAlone && asked !== undefined && matter !== undefined && one?.choices !== undefined
		? { asked, matter, at, one }
		: undefined;
}
