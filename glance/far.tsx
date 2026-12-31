// A card in a glance: who its agent is, what it was asked to do and how that goes, never what it says. Collapsed, it is a
// small card of its own; zoomed out, any card says the same in letters that can still be read. It follows the agent live
// while it works. How one that rests ended is read once and kept on this device, so a grid of many wakes no sessions.

import { type CSSProperties, memo } from "react";
import type { Doing } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { FromAfar } from "../parts/from-afar.tsx";
import { RunLine } from "../runs/line.tsx";
import type { Agent } from "../shapes.ts";
import { briefOn, saysOn } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";
import { CameOf, linesFor, useCame } from "./came.tsx";
import { Face, FaceOf } from "./face.tsx";
import { Foot } from "./foot.tsx";
import styles from "./glance.module.css";
import { Job, useJob } from "./job.tsx";
import { StatusPill } from "./pill.tsx";
import { PlanBar } from "./plan.tsx";
import { useName, useRoom } from "./room.ts";
import { Step } from "./step.tsx";

/** Where there is room for no more: its face, a sign of how it does, and its name. */
export const Named = memo(function NamedView({ agent, does }: { readonly agent: Agent; readonly does: Doing }) {
	const lines = useRoom(agent.id, 1, (size, from) =>
		briefOn(size, from, { corner: measures().corners.card, name: agent.name, above: "face" }),
	);
	const { by, words } = useName(agent.id, agent.name, "card", "alone");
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

/** In so many lines what an agent is there for, before anything was asked of it. */
const BRIEFLY = 2;
/** A card from far away: the same, and what came of what it was asked, as much of it as its card has room for. */
export const Far = memo(function FarView({ agent, does }: { readonly agent: Agent; readonly does: Doing }) {
	const came = useCame(agent, does);
	const job = useJob(agent);
	// A question says what it is about by itself. What one is there for never changes: a line or two of it will do.
	const asked = came === "question" ? 0 : (job || agent.brief || agent.role).length;
	const most = job === "" ? { most: BRIEFLY } : {};
	const said = { asked, ...most, came: linesFor(came, 0), works: does.tone === "working" };
	const [has, lines, left, wordy] = useRoom(agent.id, "all 1 0 1", (size, from) =>
		saysOn(size, from, { ...said, corner: measures().corners.card }),
	).split(" ");
	return (
		<FromAfar className={styles.farIn} data-has={has} id={agent.id}>
			<Face agent={agent} brief={wordy === "0"} does={does} />
			{lines === "0" && (left !== "0" || came === undefined) ? null : (
				<div className={styles.asked} style={{ "--lines": lines } as CSSProperties}>
					<Job agent={agent} working={does.tone === "working"} />
				</div>
			)}
			<CameOf agent={agent} came={came} does={does} isAnswered={true} lines={Number(left)} />
			<PlanBar agent={agent} />
			<Step id={agent.id} tone={does.tone} />
			<RunLine id={agent.id} />
			<Foot id={agent.id} tone={does.tone} />
		</FromAfar>
	);
});
