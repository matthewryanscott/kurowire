// Who is in a cell: a row for each, on the line they talk over. Or nobody yet.

import { Button, Menu, Tooltip } from "@earendil-works/elanor-react";
import { AddIcon } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, memo, type PointerEvent } from "react";
import { useGlimpse } from "../glance/ended.ts";
import { FaceOf, RoleTag } from "../glance/face.tsx";
import { JobTime } from "../glance/foot.tsx";
import glances from "../glance/glance.module.css";
import { useJob } from "../glance/job.tsx";
import { StatusPill } from "../glance/pill.tsx";
import { PlanBar, PlanSteps } from "../glance/plan.tsx";
import { MakerOf } from "../glance/runs.tsx";
import { LongStep } from "../glance/step.tsx";
import { type Doing, roleOf, useDoing, useStill } from "../kurowire.ts";
import { AgentItems } from "../menus.tsx";
import { DotsMenu } from "../parts/dots-menu.tsx";
import { useFresh } from "../parts/fresh.ts";
import { twiceIn } from "../press.ts";
import { isRunning, nameIn, useRunsOf } from "../runs/book.ts";
import { RunMark } from "../runs/line.tsx";
import type { Agent, Cell } from "../shapes.ts";
import { useNow } from "../stores/now.ts";
import styles from "./cells.module.css";

export function Nobody({
	cell: { id, name },
	onGrab,
}: {
	readonly cell: Cell;
	readonly onGrab: (event: PointerEvent) => void;
}) {
	const { acts, mayEdit } = useStill();
	return (
		<div className={styles.nobody} onPointerDown={onGrab}>
			<span>{mayEdit ? "Drop agents here, or" : "Nobody is in it yet"}</span>
			{mayEdit ? (
				<Button
					data-kurowire-solid=""
					data-kurowire-spawn-in={name}
					hierarchy="secondary"
					iconStart={<AddIcon />}
					onClick={() => acts.open({ kind: "agent", cell: id })}
				>
					Spawn one…
				</Button>
			) : null}
		</div>
	);
}

/** How long a word between two of them is seen to go. */
const SPARKS = 1500;

/** `reading`: the agent whose conversation is open beside them. */
export function Rows({
	cell,
	members,
	reading,
}: {
	readonly cell: string;
	readonly members: readonly Agent[];
	readonly reading: string | undefined;
}) {
	const { now } = useStill();
	const traffic = useNow(now, ({ data }) => data.traffic);
	const rowOf = (id: string) => members.findIndex((agent) => agent.id === id);
	const sparks = useFresh(traffic, SPARKS)
		.map((said) => ({ ...said, start: rowOf(said.from), end: rowOf(said.to) }))
		.filter(({ start, end }) => start !== -1 && end !== -1);
	return (
		<ul className={styles.rows}>
			{sparks.map(({ id, start, end }) => (
				<i
					aria-hidden="true"
					className={styles.spark}
					data-kurowire-spark=""
					key={id}
					style={{ "--from": start, "--to": end } as CSSProperties}
				/>
			))}
			{members.map((agent) => (
				<Row
					agent={agent}
					cell={cell}
					key={agent.id}
					reading={agent.id === reading}
					talks={sparks.some(({ from, to }) => from === agent.id || to === agent.id)}
				/>
			))}
		</ul>
	);
}

/** So long the pointer rests on a row before all there is to say of it comes: not on its way over the rows. */
const RESTS = 700;

/** One agent of the cell: who, on what, how it does. A press opens its conversation beside the rows. */
const Row = memo(function RowView({
	agent,
	cell,
	reading,
	talks,
}: {
	readonly agent: Agent;
	readonly cell: string;
	readonly reading: boolean;
	readonly talks: boolean;
}) {
	const { acts, mayEdit, now } = useStill();
	const { id, name } = agent;
	const selected = useNow(now, (value) => value.selected.has(id));
	const does = useDoing(id);
	const job = useJob(agent);
	return (
		<li
			className={styles.row}
			data-kurowire-member={name}
			data-kurowire-member-id={id}
			data-reading={reading ? "" : undefined}
			data-selected={selected ? "" : undefined}
			data-talks={talks ? "" : undefined}
			data-tone={does.tone}
		>
			<Tooltip.Root>
				<Tooltip.Trigger
					delay={RESTS}
					render={
						<button
							aria-expanded={reading}
							className={styles.press}
							onClick={() => acts.read(cell, reading ? undefined : id)}
							onDoubleClick={({ currentTarget }) => {
								if (twiceIn(currentTarget)) {
									acts.focus(id);
								}
							}}
							onPointerDown={(event) => acts.grab({ kind: "pull", id }, event)}
							type="button"
						/>
					}
				>
					<span className={styles.face}>
						<FaceOf id={id} tone={does.tone} />
					</span>
					<span className={styles.words}>
						<Who agent={agent} tone={does.tone} />
						<span className={styles.second}>
							<span className={styles.job} data-none={job === "" ? "" : undefined}>
								{job || "No task yet"}
							</span>
							<span className={styles.plan}>
								<PlanBar agent={agent} />
							</span>
							<Urgent does={does} id={id} />
						</span>
					</span>
					<StatusPill brief={true} does={does} id={id} now="" />
				</Tooltip.Trigger>
				<Tooltip.Portal>
					{/* Beside the rows: above or below it would lie over the name of a neighbour. */}
					<Tooltip.Positioner side="left" sideOffset={14}>
						<Tooltip.Popup className={styles.about} data-kurowire-look="">
							<About agent={agent} job={job} />
						</Tooltip.Popup>
					</Tooltip.Positioner>
				</Tooltip.Portal>
			</Tooltip.Root>
			{mayEdit ? (
				<div className={styles.acts} onPointerDown={(event) => event.stopPropagation()}>
					<DotsMenu handle="menu" label={`${name}'s menu`}>
						<AgentItems agent={agent} menu={Menu} />
					</DotsMenu>
				</div>
			) : null}
		</li>
	);
});

/** The first line: its name, and what gives way before that is cut, the role first and the time last. */
const Who = ({ agent, tone }: { readonly agent: Agent; readonly tone: Doing["tone"] }) => (
	<span className={styles.called}>
		<strong>{agent.name}</strong>
		<span className={glances.yields} data-yields="second">
			<MakerOf id={agent.id} />
		</span>
		<span className={glances.yields} data-yields="first">
			<RoleTag agent={agent} />
		</span>
		<span className={glances.yields} data-yields="third">
			<RunMark id={agent.id} />
		</span>
		<span className={glances.yields} data-yields="last">
			<JobTime id={agent.id} tone={tone} />
		</span>
	</span>
);

/** At the end of the second line, only what somebody may have to do something about. */
function Urgent({ does: { tone }, id }: { readonly does: Doing; readonly id: Agent["id"] }) {
	if (tone === "needs" || tone === "failed") {
		return (
			<b className={styles.urgent} data-tone={tone}>
				{tone === "needs" ? "Needs you" : "Failed"}
			</b>
		);
	}
	return tone === "working" ? <LongStep id={id} /> : null;
}

/** All there is to say of an agent of the cell, for who rests on its row. */
function About({ agent, job }: { readonly agent: Agent; readonly job: string }) {
	const { book } = useStill();
	const { now } = useGlimpse(agent.id);
	const running = useRunsOf(agent.id).filter(isRunning);
	return (
		<>
			<b>{agent.name}</b>, {roleOf(agent)}
			{job === "" ? null : <p>{job}</p>}
			<PlanSteps agent={agent} />
			{now === "" ? null : <p>Now: {now}</p>}
			{running.length === 0 ? null : (
				<p>In the background: {running.map((run) => nameIn(book, run.id)).join(", ")}</p>
			)}
		</>
	);
}
