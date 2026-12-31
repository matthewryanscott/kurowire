// An agent's card as one sees it from afar, on a desk and on a phone: who it is, what it was asked to do and what came of that, as
// it is set, in letters that can still be read. It follows the agent live while it works. How one that rests ended is read once and
// kept on this device, so a grid of many wakes no sessions.

import { type CSSProperties, memo } from "react";
import { type Doing, roleOf, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { FromAfar } from "../parts/from-afar.tsx";
import { AnswerHere, useAsking } from "../questions/here.tsx";
import { RunLine } from "../runs/line.tsx";
import type { Agent } from "../shapes.ts";
import { agentOn, briefOn } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";
import { plainWords } from "../words.ts";
import { CameOf, useCame } from "./came.tsx";
import { useGlimpse } from "./ended.ts";
import { FaceOf } from "./face.tsx";
import styles from "./far.module.css";
import { Foot } from "./foot.tsx";
import { useTold } from "./job.tsx";
import { StatusPill } from "./pill.tsx";
import { PlanBar } from "./plan.tsx";
import { useName, useRoom, useRooms } from "./room.ts";
import { useRuns } from "./runs.tsx";
import { Step } from "./step.tsx";

/** Where there is room for no more: its face, a sign of how it does, and its name. */
export const Named = memo(function NamedView({ agent, does }: { readonly agent: Agent; readonly does: Doing }) {
	const lines = useRoom(agent.id, 1, (size, from) =>
		briefOn(size, from, { corner: measures().corners.card, name: agent.name, above: "face" }),
	);
	const { by, words } = useName(agent.id, agent.name, "card", { how: "alone" });
	return (
		<FromAfar className={styles.named} data-lines={flag(lines > 1)} id={agent.id}>
			<span>
				<FaceOf id={agent.id} tone={does.tone} />
				<StatusPill brief={true} does={does} id={agent.id} now="" />
			</span>
			<strong style={{ "--lines": lines, "--by": by } as CSSProperties}>{words}</strong>
		</FromAfar>
	);
});

/** Its face, its name and below that what it is and runs on, and how it does: `isBrief`, by its sign alone. */
const Head = memo(function HeadView({
	agent,
	does,
	isBrief,
	isWide,
}: {
	readonly agent: Agent;
	readonly does: Doing;
	readonly isBrief: boolean;
	/** Whether its name has room beside its face, with its role below that. */
	readonly isWide: boolean;
}) {
	const { id, name, operator } = agent;
	const runs = useRuns(id);
	const { now } = useGlimpse(id);
	return (
		<header className={styles.head} data-wide={flag(isWide)}>
			<FaceOf id={id} tone={does.tone} />
			<div>
				<strong className={styles.name}>{name}</strong>
				{isWide ? (
					<span className={styles.role} data-kurowire-role-of={name}>
						<span data-operator={flag(operator)}>{roleOf(agent)}</span>
						{runs?.name === undefined ? null : <span>{runs.name}</span>}
					</span>
				) : null}
			</div>
			<StatusPill brief={isBrief} does={does} id={id} now={now} />
		</header>
	);
});

/** In so many lines at most what it was asked stands while nothing came of it, and what an agent is there for before that. */
const ASKED = { job: 3, brief: 2 };
/** A card from far away: the same, what it was asked in a line, and what came of that, as much of it as its card has room for. */
export const Far = memo(function FarView({ agent, does }: { readonly agent: Agent; readonly does: Doing }) {
	const { id, brief, role: called } = agent;
	const { camera } = useStill();
	const came = useCame(agent, does);
	const told = useTold(agent);
	const asked = told || plainWords(brief) || called;
	const most = asked === "" ? 0 : ASKED[told === "" ? "brief" : "job"];
	const works = does.tone === "working" || does.tone === "waiting";
	// What it asks while it goes on with something else takes the place of what it was asked.
	const asking = useAsking(id);
	const calls = came === "question" ? undefined : asking;
	const [role = 1, word = 1, now = 0, foot = 0, lines = 0, high = 0] = useRooms(
		id,
		[1, 1, 0, 0, 0, 0],
		(size, from) => {
			const has = agentOn(size, from, {
				corner: measures().corners.card,
				asked: calls === undefined ? most : 1,
				calls: calls !== undefined,
				came: came && (came === "question" ? came : "more"),
				works,
			});
			const { role: r, word: w, now: n, foot: f } = has;
			return [...[r, w, n, f].map(Number), has.asked, Number(has.came.toFixed(1))];
		},
	);
	return (
		<FromAfar className={styles.said} id={id}>
			<Head agent={agent} does={does} isBrief={word === 0} isWide={role === 1} />
			{lines === 0 ? null : (
				<div
					className={styles.asked}
					data-comes=""
					data-kurowire-job=""
					style={{ "--lines": lines } as CSSProperties}
				>
					{calls === undefined ? asked : <Calls id={id} words={calls.words} />}
				</div>
			)}
			<CameOf agent={agent} came={came} does={does} high={high}>
				{now === 1 ? <Now does={does} id={id} /> : null}
			</CameOf>
			{came === "plan" && high > 0 ? null : <PlanBar agent={agent} />}
			{camera.isLaid ? null : <RunLine id={id} />}
			{foot === 1 ? <Foot hasCrew={!camera.isLaid} id={id} tone={does.tone} /> : null}
		</FromAfar>
	);
});
/** Pressed on a desk, the form opens beside the card. On a phone the card is one press. */
const Calls = ({ id, words }: { readonly id: Agent["id"]; readonly words: string }) =>
	useStill().camera.isLaid ? (
		<span className={styles.calls}>{words}</span>
	) : (
		<AnswerHere className={styles.calls} id={id}>
			{words}
		</AnswerHere>
	);
/** What it does this minute, or whom it waits for. */
const Now = ({ id, does }: { readonly id: Agent["id"]; readonly does: Doing }) => (
	<div className={styles.now}>{does.tone === "waiting" ? does.words : <Step id={id} tone={does.tone} />}</div>
);
