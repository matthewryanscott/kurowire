// What one can do with a card, on a phone: of an agent, a note, a group or a cell, and with a sector. What there is nothing
// of has no row, so that it stays short; what ends something stands last.

import { EditIcon, HomeIcon, LanIcon, TerminalIcon, useLinks, ViewAgendaIcon } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { Does } from "../action-icons.tsx";
import { Frame } from "../dialogs/frame.tsx";
import { useGlimpse } from "../glance/ended.ts";
import { FaceOf } from "../glance/face.tsx";
import { GlanceFeed } from "../glance/feed.tsx";
import { usePlan } from "../glance/plan.tsx";
import { useRuns } from "../glance/runs.tsx";
import { AgentIcon, CellIcon, NotesIcon, SectorIcon } from "../icons.tsx";
import { roleOf, useDoing, useKurowire } from "../kurowire.ts";
import { CellItems, GroupItems, PinItems } from "../menus.tsx";
import { PinIcon } from "../parts/pin-icon.tsx";
import { isRunning, nameIn } from "../runs/book.ts";
import type { Agent, Sector } from "../shapes.ts";
import { isAtWork } from "../stake.ts";
import { costWords, firstOf } from "../words.ts";
import styles from "./card.module.css";
import { MENU_ROWS } from "./menu-rows.tsx";
import { Row, Rows } from "./row.tsx";

export function CardSheet({
	id,
	at,
	onClose,
}: {
	readonly id: string;
	/** Whose card is open over the grid. */
	readonly at: string | undefined;
	readonly onClose: () => void;
}) {
	const { data } = useKurowire();
	const its = { isInside: id === at, onClose };
	const agent = data.agents.find((each) => each.id === id);
	if (agent !== undefined) {
		return <OfAgent agent={agent} {...its} />;
	}
	const pin = data.pins.find((each) => each.id === id);
	if (pin !== undefined) {
		return (
			<OfThing icon={<PinIcon kind={pin.kind} />} id={id} name={pin.name} tint={pin.tint ?? "none"} {...its}>
				<PinItems menu={MENU_ROWS} pin={pin} />
			</OfThing>
		);
	}
	const group = data.groups.find((each) => each.id === id);
	if (group !== undefined) {
		return (
			<OfThing icon={<NotesIcon />} id={id} name={group.name} tint={group.tint ?? "none"} {...its}>
				<GroupItems group={group} menu={MENU_ROWS} />
			</OfThing>
		);
	}
	const cell = data.cells.find((each) => each.id === id);
	if (cell !== undefined) {
		return (
			<OfThing hue={cell.hue} icon={<CellIcon />} id={id} line={cell.goal} name={cell.name} {...its}>
				<CellItems cell={cell} menu={MENU_ROWS} />
			</OfThing>
		);
	}
	const sector = data.sectors.find((each) => each.id === id);
	return sector === undefined ? null : <OfSector onClose={onClose} sector={sector} />;
}

interface Its {
	/** Whether one is with it already. */
	readonly isInside: boolean;
	readonly onClose: () => void;
}

/** Whom or what it is about: a face or an icon, the name, and a line. */
const Head = ({
	icon,
	name,
	line,
	...hued
}: {
	readonly icon: ReactNode;
	readonly name: string;
	readonly line?: string | undefined;
	readonly "data-hue"?: string | undefined;
	readonly "data-tint"?: string | undefined;
}) => (
	<div className={styles.who} {...hued}>
		{icon}
		<span>
			<strong>{name}</strong>
			{line ? <small>{line}</small> : null}
		</span>
	</div>
);

function OfThing({
	id,
	name,
	icon,
	line,
	hue,
	tint,
	isInside,
	onClose,
	children,
}: Its & {
	readonly id: string;
	readonly name: string;
	readonly icon: ReactNode;
	readonly line?: string;
	readonly hue?: string;
	readonly tint?: string;
	readonly children: ReactNode;
}) {
	const { mayEdit } = useKurowire();
	return (
		<Frame
			head={<Head data-hue={hue} data-tint={tint} icon={icon} line={line} name={name} />}
			low={true}
			name="card"
			onClose={onClose}
			title={name}
		>
			<Rows>
				{isInside ? null : <OpenRow icon={icon} id={id} onClose={onClose} />}
				{mayEdit ? <UplinksRow id={id} line="Who works with it" /> : null}
				{mayEdit ? children : null}
			</Rows>
			{mayEdit ? null : <LooksOnly />}
		</Frame>
	);
}

function OpenRow({
	id,
	icon,
	onClose,
}: {
	readonly id: string;
	readonly icon: ReactNode;
	readonly onClose: () => void;
}) {
	const { acts } = useKurowire();
	return (
		<Row
			icon={icon}
			name="Open"
			onPress={() => {
				onClose();
				acts.focus(id);
			}}
		/>
	);
}

function UplinksRow({ id, line }: { readonly id: string; readonly line: string }) {
	const { acts } = useKurowire();
	return <Row icon={<LanIcon />} line={line} name="Uplinks…" onPress={() => acts.open({ kind: "uplinks", id })} />;
}

/** For somebody who may do nothing with it. */
const LooksOnly = () => (
	<p className={styles.looks}>You can look at this grid. To change it takes Editor in its project.</p>
);

function OfAgent({ agent, isInside, onClose }: Its & { readonly agent: Agent }) {
	const { mayEdit } = useKurowire();
	const { id, name } = agent;
	const { tone } = useDoing(id);
	const runs = useRuns(id);
	const { cost } = useGlimpse(id);
	const about = [roleOf(agent), runs?.name ?? "", costWords(cost)].filter((each) => each !== "").join(" · ");
	return (
		<Frame
			head={<Head icon={<FaceOf id={id} tone={tone} />} line={about} name={name} />}
			low={true}
			name="card"
			onClose={onClose}
			title={name}
		>
			<GlanceFeed id={id} />
			<Rows>
				{isInside ? null : <OpenRow icon={<AgentIcon />} id={id} onClose={onClose} />}
				<PlanRow agent={agent} />
				<BehindRow id={id} />
				{mayEdit ? <ChangesAgent agent={agent} onClose={onClose} /> : null}
			</Rows>
			{mayEdit ? null : <LooksOnly />}
		</Frame>
	);
}

/** Its plan: how far it is, and the step it is at. */
function PlanRow({ agent }: { readonly agent: Agent }) {
	const { acts } = useKurowire();
	const plan = usePlan(agent);
	return plan === undefined ? null : (
		<Row
			end={`${plan.done} of ${plan.steps.length}`}
			icon={<ViewAgendaIcon />}
			line={plan.steps[plan.done] ?? "All done"}
			name="Plan"
			onPress={() => acts.open({ kind: "plan", id: agent.id })}
		/>
	);
}

/** What it left running. */
function BehindRow({ id }: { readonly id: Agent["id"] }) {
	const { acts, book, data } = useKurowire();
	const behind = data.runs.filter((run) => run.session === id && isRunning(run));
	return behind.length === 0 ? null : (
		<Row
			end={behind.length}
			icon={<TerminalIcon />}
			line={firstOf(behind.map((run) => nameIn(book, run.id)))}
			name="In the background"
			onPress={() => acts.open({ kind: "runs", of: [id] })}
		/>
	);
}

function ChangesAgent({
	agent: { id, name, cell, sector },
	onClose,
}: {
	readonly agent: Agent;
	readonly onClose: () => void;
}) {
	const { acts, data, statuses } = useKurowire();
	const links = useLinks();
	const isMovable = data.sectors.some((each) => each.id !== sector && each.state === "ready");
	const done = (then: () => void) => () => {
		onClose();
		then();
	};
	return (
		<>
			<Row icon={<EditIcon />} name="Role and name…" onPress={() => acts.open({ kind: "agent", id })} />
			<UplinksRow id={id} line="With whom it exchanges tasks" />
			{cell === null ? null : (
				<Row icon={<Does.TakeOff />} name="Take out of its cell" onPress={done(() => acts.letOut([id]))} />
			)}
			{isMovable ? (
				<Row
					icon={<SectorIcon />}
					name="Move to another sector…"
					onPress={() => acts.open({ kind: "toSector", ids: [id] })}
				/>
			) : null}
			<Row
				icon={<Does.GoTo />}
				name="Go to its session"
				onPress={done(() => links.open({ kind: "workspace", workspace: id }))}
			/>
			{isAtWork(statuses, id) ? (
				<Row ends={true} icon={<Does.Stop />} name={`Stop ${name}…`} onPress={() => acts.stop([id])} />
			) : null}
			<Row
				ends={true}
				handle={{ "data-kurowire-remove": name }}
				icon={<Does.Delete />}
				name={`Remove ${name}…`}
				onPress={() => acts.remove([id])}
			/>
		</>
	);
}

/** What one can do with a sector that isn't the project itself. */
function OfSector({
	sector: { id, name, hue, kind },
	onClose,
}: {
	readonly sector: Sector;
	readonly onClose: () => void;
}) {
	const { acts, sector: shown } = useKurowire();
	return (
		<Frame
			head={<Head data-hue={hue} icon={<SectorIcon />} name={name} />}
			low={true}
			name="card"
			onClose={onClose}
			title={name}
		>
			<Rows>
				{id === shown ? null : (
					<Row
						icon={<HomeIcon />}
						name="Go there"
						onPress={() => {
							onClose();
							acts.show(id);
						}}
					/>
				)}
				<Row icon={<EditIcon />} name="Rename…" onPress={() => acts.open({ kind: "renameSector", id })} />
				{kind === "worktree" ? (
					<Row icon={<Does.Merge />} name="Merge…" onPress={() => acts.open({ kind: "merge", sector: id })} />
				) : null}
				<Row
					ends={true}
					icon={<Does.TakeOff />}
					name="Close sector…"
					onPress={() => acts.open({ kind: "close", sector: id })}
				/>
			</Rows>
		</Frame>
	);
}
