// What a row says of an agent: its face, its sign, and what it wants of the person or is at. Worked out from what the grid
// knows, so that a list of hundreds can do it for all of them at once: a row that listens for itself has a dozen things to
// listen to.

import { slotOf, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Ended, glimpseFrom } from "../glance/ended.ts";
import { detailOf, type Pill, pillOf } from "../glance/pill.tsx";
import { standsOf } from "../glance/plan.tsx";
import { isPartly } from "../glance/plans.ts";
import type { Glimpse } from "../glimpses.ts";
import { type Mood, moodOf } from "../kuro.ts";
import { type Data, type Doing, doing, roleOf, taskOf, useStill } from "../kurowire.ts";
import { askingOf } from "../questions/here.tsx";
import type { Agent } from "../shapes.ts";
import { useNow } from "../stores/now.ts";
import { listenTo } from "../stores/signal.ts";
import type { StatusStore } from "../stores/statuses.ts";
import { plainWords } from "../words.ts";

export interface Facts {
	readonly mood: Mood;
	readonly pill: Pill;
	/** What it does beyond its sign, for who points at that. */
	readonly title: string;
	/** What stands before the line, in the colour of `tone`: that it needs one, or failed. */
	readonly lead: "Needs you" | "Failed" | "";
	readonly line: string;
}

interface Known {
	readonly data: Data;
	readonly statuses: StatusStore;
	readonly glimpse: Glimpse;
}

const FAILED = /^Failed(?:: )?/u;

/** The step of its plan it is at, while there is anything left of that. */
function stepOf(agent: Agent, tone: Doing["tone"], { data, statuses }: Known): string | undefined {
	const { answeredAt } = statuses.of(agent.id);
	const plan = statuses.knows(agent.id) ? standsOf(agent, { tone, answeredAt }, data.tasks) : undefined;
	return plan !== undefined && plan.until > Date.now() ? plan.steps[plan.done] : undefined;
}

/** What it wants of the person, or else what it is at; at rest what it was asked last, and before anything was, what it is. */
function lineOf(agent: Agent, { tone, words }: Doing, known: Known): Pick<Facts, "lead" | "line"> {
	const { data, statuses, glimpse } = known;
	switch (tone) {
		case "needs":
			return { lead: "Needs you", line: askingOf(data, agent.id)?.about ?? "" };
		case "failed":
			return { lead: "Failed", line: words.replace(FAILED, "") };
		case "waiting":
			return { lead: "", line: words };
		case "working":
			return { lead: "", line: stepOf(agent, tone, known) ?? words };
		default: {
			const task = taskOf({ data, statuses }, agent.id);
			const job = task === undefined ? glimpse.job : plainWords(task.title);
			return { lead: "", line: stepOf(agent, tone, known) ?? (job || roleOf(agent)) };
		}
	}
}

function factsOf(agent: Agent, known: Known): Facts {
	const { data, statuses, glimpse } = known;
	const does = doing({ data, statuses }, agent.id);
	const hasAnswered = statuses.of(agent.id).answeredAt > 0;
	const pill = pillOf(does.tone, hasAnswered, isPartly(agent.plan));
	return {
		mood: moodOf(does.tone, hasAnswered),
		pill,
		title: glimpse.now || detailOf(does) || pill.word,
		...lineOf(agent, does, known),
	};
}

const keyOf = ({ mood, pill, title, lead, line }: Facts): string => [mood, pill.look, title, lead, line].join("\n");

/** Remembers what was said of each: the same is one and the same, and is not drawn again. */
class Told {
	readonly #all = new Map<string, readonly [key: string, facts: Facts]>();
	/** Whom it was worked out for since they were looked at last. */
	readonly #fresh = new Map<string, Agent>();

	of(id: string, next: Facts): Facts {
		const key = keyOf(next);
		const before = this.#all.get(id);
		if (before?.[0] === key) {
			return before[1];
		}
		this.#all.set(id, [key, next]);
		return next;
	}

	/** The same, worked out once however often it is drawn, until all of them are looked at again. */
	once(agent: Agent, work: () => Facts): Facts {
		const before = this.#all.get(agent.id);
		if (before !== undefined && this.#fresh.get(agent.id) === agent) {
			return before[1];
		}
		this.#fresh.set(agent.id, agent);
		return this.of(agent.id, work());
	}

	again(): void {
		this.#fresh.clear();
	}
}

/** What is said of one agent, at every change of it. */
export function useFacts(agent: Agent): Facts {
	const { now, statuses, glimpses } = useStill();
	const host = useHost();
	const [told] = useState(() => new Told());
	const { id } = agent;
	const [subscribe] = useState(() => listenTo([now, statuses.one(id), glimpses, slotOf(host, Ended, id)]));
	return useSyncExternalStore(subscribe, () => {
		const glimpse = glimpseFrom(glimpses.of(id), slotOf(host, Ended, id).read());
		return told.of(id, factsOf(agent, { data: now.value.data, statuses, glimpse }));
	});
}

/** How long what changes with hundreds is gathered before they are looked at again. */
const GATHERS_MS = 1000;

/** The same of any of hundreds: looked at again together, and not at each change. */
export function useAllFacts(): (agent: Agent) => Facts {
	const { now, statuses, glimpses } = useStill();
	const host = useHost();
	const [told] = useState(() => new Told());
	const [, look] = useState(0);
	/** All there are, as one text: the same while nobody comes or goes. */
	const those = useNow(now, ({ data }) => data.agents.map((agent) => agent.id).join());
	useEffect(() => {
		let due: ReturnType<typeof setTimeout> | undefined;
		const soon = () => {
			due ??= setTimeout(() => {
				due = undefined;
				told.again();
				look((n) => n + 1);
			}, GATHERS_MS);
		};
		// How a run ended is known a moment after it is over.
		const ends = those
			.split(",")
			.filter(Boolean)
			.map((id) => slotOf(host, Ended, id));
		const stop = listenTo([now, statuses, glimpses, ...ends])(soon);
		return () => {
			clearTimeout(due);
			stop();
		};
	}, [now, statuses, glimpses, told, host, those]);
	return (agent) =>
		told.once(agent, () => {
			const glimpse = glimpseFrom(glimpses.of(agent.id), slotOf(host, Ended, agent.id).read());
			return factsOf(agent, { data: now.value.data, statuses, glimpse });
		});
}
