// What stands on the map on a phone: a card for each agent, note, cell and group. The card itself is one element, always
// there, and all of it is one press: a tap steps into it. What is on it goes by how wide it is on the screen
// (`stores/sight.ts`): its colour alone, a name, a glance, or the end of its conversation. Its letters keep their size.

import { DescriptionIcon } from "@earendil-works/pi-roam/v1/web";
import {
	type CSSProperties,
	type KeyboardEvent,
	type MouseEvent,
	memo,
	type ReactNode,
	useMemo,
	useRef,
	useSyncExternalStore,
} from "react";
import { PinIcon } from "../cards/pin-card.tsx";
import type { CellView } from "../cells/cell-card.tsx";
import { cellPill, useCellDoing } from "../cells/cell-doing.ts";
import { FaceOf } from "../glance/face.tsx";
import { Named } from "../glance/far.tsx";
import { GlanceFeed } from "../glance/feed.tsx";
import { PillView, StatusPill } from "../glance/pill.tsx";
import { PlanBar } from "../glance/plan.tsx";
import type { GroupView } from "../groups/group-card.tsx";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { roleOf, useDoing, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { NotePlace } from "../parts/note-place.tsx";
import type { Agent, Pin } from "../shapes.ts";
import { useSize } from "../stores/boxes.ts";
import { useNow } from "../stores/now.ts";
import { type Look, useLookOf } from "../stores/sight.ts";
import { counted } from "../words.ts";
import { AgentEnd } from "./end.tsx";
import { letters } from "./letters.ts";
import styles from "./map.module.css";
import { saysOf, useSays } from "./says.ts";
import { type Room, roomOn } from "./sizes.ts";
import { useStandsOn } from "./world.ts";

/** From how far it is seen. The one that is written in, too: that is done inside, and what it shows is there meanwhile. */
const useLook = (id: string): Look => useLookOf(useStill().sight, id);

/** What a card is, and what is on it. */
interface Framed {
	readonly id: string;
	readonly kind: "agent" | "pin" | "cell" | "group";
	readonly name: string;
	/** What a screen reader says of it after its name. */
	readonly says: string;
	readonly tone?: string;
	readonly tint?: string | undefined;
	readonly hue?: string;
	readonly leads?: boolean;
	readonly children: (room: Room) => ReactNode;
}

/** How the page finds one: as the cards of a desktop's grid. */
const markOf = ({ id, kind }: Pick<Framed, "id" | "kind">) =>
	(kind === "cell" && { "data-kurowire-cell": id }) ||
	(kind === "group" && { "data-kurowire-group": id }) || { "data-kurowire-card": id };

function Frame({ id, kind, name, says, tone, tint, hue, leads = false, children }: Framed) {
	const { acts, boxes, camera, now } = useStill();
	const size = useSize(boxes, id);
	const { level, isBare } = useLook(id);
	const isPicked = useNow(now, (value) => value.selected.has(id));
	const room = useSyncExternalStore(camera.rests.subscribe, () =>
		size === undefined ? "full" : roomOn(size, camera.rested, letters()),
	);
	const element = useRef<HTMLDivElement>(null);
	useStandsOn(boxes, id, element, size !== undefined);
	if (size === undefined) {
		return null;
	}
	const onKey = (event: KeyboardEvent) => {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			acts.focus(id);
		}
	};
	const onClick = ({ detail }: MouseEvent) => {
		// A screen reader's press comes as a click alone. A finger is the map's (`hand.ts`).
		if (detail === 0) {
			acts.focus(id);
		}
	};
	return (
		// biome-ignore lint/a11y/useSemanticElements: what is in it is more than a button may hold.
		<div
			aria-label={`${name}, ${says}`}
			className={styles.card}
			data-far={level === "near" ? undefined : level}
			data-hue={hue}
			data-kind={kind}
			data-kurowire-name={name}
			data-operator={flag(leads)}
			data-room={room}
			data-selected={flag(isPicked)}
			data-tint={tint}
			data-tone={tone}
			onClick={onClick}
			onKeyDown={onKey}
			ref={element}
			role="button"
			style={{ "--w": size.w, "--h": size.h } as CSSProperties}
			tabIndex={0}
			{...markOf({ id, kind })}
		>
			{isBare || level === "mark" ? null : children(room)}
		</div>
	);
}

export const AgentOnMap = memo(function AgentOnMapView({ agent }: { readonly agent: Agent }) {
	const { id, name, operator } = agent;
	const { level } = useLook(id);
	const does = useDoing(id);
	return (
		<Frame id={id} kind="agent" leads={operator} name={name} says={saysOf(agent, does)} tone={does.tone}>
			{(room) => {
				switch (level) {
					case "near":
						return <AgentEnd agent={agent} does={does} />;
					case "glance":
						return <Glance agent={agent} room={room} />;
					default:
						return <Named agent={agent} does={does} />;
				}
			}}
		</Frame>
	);
});

/** Who it is, what that does, and how far its plan is. */
const Glance = memo(function GlanceView({ agent, room }: { readonly agent: Agent; readonly room: Room }) {
	const { id, name, operator } = agent;
	const does = useDoing(id);
	const says = useSays(agent, does);
	return (
		<div className={styles.glance}>
			<GlanceFeed id={id} />
			<span className={styles.top}>
				<FaceOf id={id} tone={does.tone} />
				<StatusPill brief={true} does={does} id={id} now="" />
			</span>
			<strong className={styles.name}>{name}</strong>
			{room === "full" ? (
				<span className={styles.role} data-operator={flag(operator)}>
					{roleOf(agent)}
				</span>
			) : null}
			{room === "flat" ? null : (
				<span className={styles.says} data-tone={does.tone}>
					{says}
				</span>
			)}
			<PlanBar agent={agent} />
		</div>
	);
});

export const NoteOnMap = memo(function NoteOnMapView({ pin }: { readonly pin: Pin }) {
	const { id, kind, name, tint } = pin;
	const { level } = useLook(id);
	return (
		<Frame id={id} kind="pin" name={name} says="a note" tint={tint}>
			{() => (
				<div className={styles.note}>
					<header>
						<PinIcon kind={kind} />
						<strong>{name}</strong>
					</header>
					{level === "near" ? (
						<div className={styles.text} data-kurowire-scrolls="" inert={true}>
							<NotePlace pin={pin} />
						</div>
					) : null}
				</div>
			)}
		</Frame>
	);
});

export const CellOnMap = memo(
	function CellOnMapView({ cell, members }: CellView) {
		const { id, name, hue } = cell;
		const { level } = useLook(id);
		const ids = useMemo(() => members.map((agent) => agent.id), [members]);
		const does = useCellDoing(ids);
		const pill = cellPill(does, members.length);
		return (
			<Frame
				hue={hue}
				id={id}
				kind="cell"
				name={name}
				says={`a cell of ${counted(members.length, "agent")}, ${pill.word}`}
				tone={does.tone}
			>
				{() => (
					<div className={styles.many}>
						<header>
							<CellIcon />
							<strong>{name}</strong>
							{level === "name" || members.length === 0 ? null : (
								<PillView brief={true} fresh={false} pill={pill} title={pill.word} />
							)}
						</header>
						<ul>
							{members.map((agent) => (
								<Member agent={agent} key={agent.id} />
							))}
						</ul>
					</div>
				)}
			</Frame>
		);
	},
	(before, after) =>
		before.cell === after.cell &&
		before.members.length === after.members.length &&
		before.members.every((agent, at) => agent === after.members[at]),
);

const Member = memo(function MemberView({ agent: { id, name } }: { readonly agent: Agent }) {
	const does = useDoing(id);
	return (
		<li>
			<FaceOf id={id} tone={does.tone} />
			<span>{name}</span>
			<StatusPill brief={true} does={does} id={id} now="" />
		</li>
	);
});

export const GroupOnMap = memo(
	function GroupOnMapView({ group, notes }: GroupView) {
		const { id, name, tint } = group;
		return (
			<Frame id={id} kind="group" name={name} says={`a group of ${counted(notes.length, "note")}`} tint={tint}>
				{() => (
					<div className={styles.many}>
						<header>
							<NotesIcon />
							<strong>{name}</strong>
							<small>{notes.length}</small>
						</header>
						<ul>
							{notes.map((note) => (
								<li key={note.id}>
									<DescriptionIcon />
									<span>{note.name}</span>
								</li>
							))}
						</ul>
					</div>
				)}
			</Frame>
		);
	},
	(before, after) =>
		before.group === after.group &&
		before.notes.length === after.notes.length &&
		before.notes.every((note, at) => note === after.notes[at]),
);
