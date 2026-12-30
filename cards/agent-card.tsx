// An agent's card: its live conversation under a head saying who it is and what it does. Collapsed, or zoomed out, it says
// how its agent does instead (`glance/`). It renders for its own box, status and data; its conversation only for its
// session, and only where it can be read.

import { Menu } from "@earendil-works/elanor-react";
import { memo } from "react";
import { useCollapsed } from "../collapsed.ts";
import { CrewFold } from "../glance/crew-fold.tsx";
import { Face } from "../glance/face.tsx";
import { Far } from "../glance/far.tsx";
import { GlanceFeed } from "../glance/feed.tsx";
import { Foot } from "../glance/foot.tsx";
import glances from "../glance/glance.module.css";
import { Job } from "../glance/job.tsx";
import { PlanBar, PlanLine } from "../glance/plan.tsx";
import { Step } from "../glance/step.tsx";
import { useDoing, useFar, useStill } from "../kurowire.ts";
import { AgentItems } from "../menus.tsx";
import { DotsMenu } from "../parts/dots-menu.tsx";
import { RunLine } from "../runs/line.tsx";
import runs from "../runs/runs.module.css";
import type { Agent } from "../shapes.ts";
import { useSize } from "../stores/boxes.ts";
import { useLive } from "../stores/live.ts";
import { Either } from "./either.tsx";
import { Shell } from "./shell.tsx";
import { Stubs } from "./stubs.tsx";

export const AgentCard = memo(function AgentCardView({ agent }: { readonly agent: Agent }) {
	const { boxes, live, mayEdit } = useStill();
	const { id, name } = agent;
	const size = useSize(boxes, id);
	const shows = useLive(live, id);
	const isFar = useFar(id);
	const collapsed = useCollapsed({ id, kind: "agent" });
	const does = useDoing(id);
	if (size === undefined) {
		return null;
	}
	const { tone } = does;
	const job = <Job agent={agent} working={tone === "working"} />;
	return (
		<Shell
			after={<Stubs of={id} sector={agent.sector} />}
			collapsed={collapsed}
			cover={<div className={glances.small}>{job}</div>}
			far={<Far agent={agent} does={does} />}
			feed={<GlanceFeed id={id} />}
			head={
				<>
					<Face agent={agent} does={does} open={!collapsed} />
					{collapsed ? null : <CrewFold id={id} />}
				</>
			}
			id={id}
			isFar={isFar}
			kind="agent"
			leads={agent.operator}
			menu={
				mayEdit ? (
					<DotsMenu handle="menu" label={`${name}'s menu`}>
						<AgentItems agent={agent} menu={Menu} />
					</DotsMenu>
				) : null
			}
			name={name}
			shows={shows}
			size={size}
			tone={tone}
		>
			{collapsed ? (
				<div className={glances.small}>
					{job}
					<Step id={id} tone={tone} />
					<RunLine id={id} />
					<Foot id={id} tone={tone}>
						<PlanBar agent={agent} counts={true} />
					</Foot>
				</div>
			) : null}
			{collapsed ? null : (
				<>
					<PlanLine agent={agent} />
					<div className={runs.bar}>
						<RunLine id={id} />
					</div>
				</>
			)}
			{collapsed || shows === "none" ? null : (
				<Either id={id} isSeen={shows === "shown" && !isFar}>
					<div className={glances.small}>{job}</div>
				</Either>
			)}
		</Shell>
	);
});
