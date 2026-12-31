// A card in a glance: who its agent is, what it was asked to do and how that goes, never what it says. Collapsed, it is a
// small card of its own; zoomed out, any card says the same in letters that can still be read. It follows the agent live
// while it works. How one that rests ended is read once and kept on this device, so a grid of many wakes no sessions.

import { type CSSProperties, memo } from "react";
import type { Doing } from "../kurowire.ts";
import { FromAfar } from "../parts/from-afar.tsx";
import { RunLine } from "../runs/line.tsx";
import type { Agent } from "../shapes.ts";
import { saysOn } from "../stores/levels.ts";
import { Face, FaceOf } from "./face.tsx";
import { Foot } from "./foot.tsx";
import styles from "./glance.module.css";
import { Job } from "./job.tsx";
import { StatusPill } from "./pill.tsx";
import { PlanBar } from "./plan.tsx";
import { useRoom } from "./room.ts";
import { Step } from "./step.tsx";

/** Where there is room for no more: its face, a sign of how it does, and its name. */
export const Named = memo(function NamedView({ agent, does }: { readonly agent: Agent; readonly does: Doing }) {
	return (
		<FromAfar className={styles.named} id={agent.id}>
			<span>
				<FaceOf id={agent.id} tone={does.tone} />
				<StatusPill brief={true} does={does} id={agent.id} now="" />
			</span>
			<strong>{agent.name}</strong>
		</FromAfar>
	);
});

/** A card from far away: the same, as much of it as its card has room for. */
export const Far = memo(function FarView({ agent, does }: { readonly agent: Agent; readonly does: Doing }) {
	const [has, lines] = useRoom(agent.id, "all 1", saysOn).split(" ");
	return (
		<FromAfar className={styles.farIn} data-has={has} id={agent.id}>
			<Face agent={agent} does={does} />
			{lines === "0" ? null : (
				<div className={styles.asked} style={{ "--lines": lines } as CSSProperties}>
					<Job agent={agent} working={does.tone === "working"} />
				</div>
			)}
			<PlanBar agent={agent} />
			<Step id={agent.id} tone={does.tone} />
			<RunLine id={agent.id} />
			<Foot id={agent.id} tone={does.tone} />
		</FromAfar>
	);
});
