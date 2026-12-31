// An agent's card. Near, its conversation under a head saying who it is and what it does; collapsed, or from afar, how its
// agent does instead (`glance/`). It renders for its own box, status and data; its conversation only for its session, and
// only where it can be read.

import { Menu } from "@earendil-works/elanor-react";
import { memo } from "react";
import { useCollapsed } from "../collapsed.ts";
import { CrewFold } from "../glance/crew-fold.tsx";
import { Face } from "../glance/face.tsx";
import { Far, Named } from "../glance/far.tsx";
import { GlanceFeed } from "../glance/feed.tsx";
import { Foot } from "../glance/foot.tsx";
import glances from "../glance/glance.module.css";
import { Job } from "../glance/job.tsx";
import { PlanBar, PlanLine } from "../glance/plan.tsx";
import { Step } from "../glance/step.tsx";
import { type Doing, useDoing, useLook, useStill } from "../kurowire.ts";
import { AgentItems } from "../menus.tsx";
import { DotsMenu } from "../parts/dots-menu.tsx";
import { RunLine } from "../runs/line.tsx";
import runs from "../runs/runs.module.css";
import type { Agent } from "../shapes.ts";
import { useAsked } from "../stores/awake.ts";
import { useSize } from "../stores/boxes.ts";
import { type Live, useLive } from "../stores/live.ts";
import { useStatus } from "../stores/statuses.ts";
import { Either } from "./either.tsx";
import { Afar, type Drags, Near, Shell } from "./shell.tsx";
import { Stubs } from "./stubs.tsx";

interface Shown {
	readonly agent: Agent;
	readonly does: Doing;
	readonly drags: Drags;
}

export const AgentCard = memo(function AgentCardView({ agent }: { readonly agent: Agent }) {
	const { awake, boxes, live, statuses } = useStill();
	const { id, name } = agent;
	const size = useSize(boxes, id);
	const shows = useLive(live, id);
	const look = useLook(id);
	const collapsed = useCollapsed({ id, kind: "agent" });
	const does = useDoing(id);
	const isAsked = useAsked(awake, id);
	/** What one has begun to answer to a question by Pi's own way is kept in its field alone. In one of ours it is saved. */
	const asksByPi = useStatus(statuses, id).asks !== undefined;
	if (size === undefined) {
		return null;
	}
	return (
		<Shell
			afar={(drags) => (
				<Afar drags={drags}>
					{look.level === "name" ? (
						<Named agent={agent} does={does} />
					) : (
						<>
							<GlanceFeed id={id} />
							<Far agent={agent} does={does} />
						</>
					)}
				</Afar>
			)}
			after={<Stubs of={id} sector={agent.sector} />}
			collapsed={collapsed}
			id={id}
			isReady={collapsed || shows === "shown"}
			// Still text is drawn again in no time.
			keeps={shows !== "none" && (isAsked || asksByPi)}
			kind="agent"
			leads={agent.operator}
			look={look}
			name={name}
			near={(drags) => <NearAgent agent={agent} collapsed={collapsed} does={does} drags={drags} shows={shows} />}
			says={does.words}
			size={size}
			staysAfar={asksByPi}
			tone={does.tone}
		/>
	);
});

function NearAgent({
	agent,
	does,
	drags,
	collapsed,
	shows,
}: Shown & { readonly collapsed: boolean; readonly shows: Live }) {
	const { mayEdit } = useStill();
	const { id, name } = agent;
	const { tone } = does;
	const job = <Job agent={agent} working={tone === "working"} />;
	return (
		<Near
			collapsed={collapsed}
			cover={<div className={glances.small}>{job}</div>}
			drags={drags}
			head={
				<>
					<Face agent={agent} does={does} open={!collapsed} />
					{collapsed ? null : <CrewFold id={id} />}
				</>
			}
			id={id}
			kind="agent"
			menu={
				mayEdit ? (
					<DotsMenu handle="menu" label={`${name}'s menu`}>
						<AgentItems agent={agent} menu={Menu} />
					</DotsMenu>
				) : null
			}
			name={name}
			shows={shows}
		>
			<GlanceFeed id={id} />
			{collapsed ? (
				<div className={glances.small}>
					{job}
					<Step id={id} tone={tone} />
					<RunLine id={id} />
					<Foot id={id} tone={tone}>
						<PlanBar agent={agent} counts={true} />
					</Foot>
				</div>
			) : (
				<>
					<PlanLine agent={agent} />
					<div className={runs.bar}>
						<RunLine id={id} />
					</div>
					{shows === "none" ? null : (
						<Either id={id} isSeen={shows === "shown"}>
							<div className={glances.small}>{job}</div>
						</Either>
					)}
				</>
			)}
		</Near>
	);
}
