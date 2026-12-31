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
	type RefObject,
	useLayoutEffect,
	useMemo,
	useRef,
	useSyncExternalStore,
} from "react";
import { PinIcon } from "../cards/pin-card.tsx";
import type { CellView } from "../cells/cell-card.tsx";
import { cellPill, useByUrgency, useCellDoing } from "../cells/cell-doing.ts";
import { FaceOf } from "../glance/face.tsx";
import { Named } from "../glance/far.tsx";
import { GlanceFeed } from "../glance/feed.tsx";
import { useTold } from "../glance/job.tsx";
import { PillView, StatusPill } from "../glance/pill.tsx";
import { PlanBar } from "../glance/plan.tsx";
import type { GroupView } from "../groups/group-card.tsx";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { roleOf, useDoing, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { NotePlace } from "../parts/note-place.tsx";
import type { Agent, Pin } from "../shapes.ts";
import { type Size, useSize } from "../stores/boxes.ts";
import { type Distance, isWide, linesOn, type Room, roomOn, rowsOn } from "../stores/levels.ts";
import { useNow } from "../stores/now.ts";
import { type Look, useLookOf } from "../stores/sight.ts";
import { counted, plainWords } from "../words.ts";
import { AgentEnd } from "./end.tsx";
import styles from "./map.module.css";
import { measures } from "./measures.ts";
import { isStill } from "./motion.ts";
import { saysOf, useSays } from "./says.ts";
import { useStandsOn } from "./world.ts";

/** From how far it is seen. The one that is written in, too: that is done inside, and what it shows is there meanwhile. */
const useLook = (id: string): Look => useLookOf(useStill().sight, id);

/** What there is room for on card `id` by `asks`, from where the view rests; `was`: what it answered last. */
function useRoom<T extends string | number | boolean>(
	id: string,
	none: T,
	asks: (size: Size, from: Distance, was: T) => T,
): T {
	const { boxes, camera } = useStill();
	const size = useSize(boxes, id);
	const was = useRef(none);
	const has = useSyncExternalStore(camera.rests.subscribe, () =>
		size === undefined ? none : asks(size, { zoom: camera.rested, letters: measures().letters }, was.current),
	);
	useLayoutEffect(() => {
		was.current = has;
	});
	return has;
}
const isWideOn = (size: Size, from: Distance, was: boolean) => isWide(size, from, was);
const roomIn = (size: Size, from: Distance): Room => roomOn(size, from);
const linesIn = (size: Size, from: Distance): number => linesOn(size, from, measures().corner);
/** How many of `many` rows card `id` shows: 0 where a name has no room beside its sign, either. */
const useRows = (id: string, wide: boolean, rows: { readonly of: "notes" | "agents"; readonly many: number }): number =>
	useRoom(id, 0, (size, from) => (wide ? rowsOn(size, from, { ...rows, corner: measures().corner }) : 0));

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
	/** `room`: how high it is; `wide`: whether a name has room beside its sign. */
	readonly children: (room: Room, wide: boolean) => ReactNode;
}

/** How the page finds one: as the cards of a desktop's grid. */
const markOf = ({ id, kind }: Pick<Framed, "id" | "kind">) =>
	(kind === "cell" && { "data-kurowire-cell": id }) ||
	(kind === "group" && { "data-kurowire-group": id }) || { "data-kurowire-card": id };

/** So long what is new on a card takes to be there, in milliseconds. */
const FADES = 120;
/**
 * Has what is new on `card` fade in as one comes to another step: its head stands still, and so does what was there already. One
 * that comes into sight is simply there.
 */
function useFades(card: RefObject<HTMLElement | null>, { level, isBare }: Look, wide: boolean): void {
	const last = useRef<{ readonly there: ReadonlySet<Element>; readonly isBare: boolean }>({
		there: new Set(),
		isBare: true,
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: it is looked at as the step changes.
	useLayoutEffect(() => {
		const there = new Set(card.current?.querySelectorAll("[data-comes]") ?? []);
		const { there: before, isBare: wasBare } = last.current;
		last.current = { there, isBare };
		if (wasBare || isBare || isStill()) {
			return;
		}
		for (const each of there) {
			if (!before.has(each)) {
				each.animate({ opacity: [0, 1] }, { duration: FADES, easing: "ease-out" });
			}
		}
	}, [card, level, isBare, wide]);
}

function Frame({ id, kind, name, says, tone, tint, hue, leads = false, children }: Framed) {
	const { acts, boxes, now } = useStill();
	const size = useSize(boxes, id);
	const look = useLook(id);
	const { level, isBare } = look;
	const isPicked = useNow(now, (value) => value.selected.has(id));
	const room = useRoom(id, "full", roomIn);
	const wide = useRoom(id, false, isWideOn);
	const element = useRef<HTMLDivElement>(null);
	useStandsOn(boxes, id, element, size !== undefined);
	useFades(element, look, wide);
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
			data-wide={flag(wide)}
			onClick={onClick}
			onKeyDown={onKey}
			ref={element}
			role="button"
			style={{ "--w": size.w, "--h": size.h } as CSSProperties}
			tabIndex={0}
			{...markOf({ id, kind })}
		>
			{isBare || level === "mark" ? null : children(room, wide)}
		</div>
	);
}

export const AgentOnMap = memo(function AgentOnMapView({ agent }: { readonly agent: Agent }) {
	const { id, name, operator } = agent;
	const { level } = useLook(id);
	const does = useDoing(id);
	return (
		<Frame id={id} kind="agent" leads={operator} name={name} says={saysOf(agent, does)} tone={does.tone}>
			{(room, wide) => {
				switch (level) {
					case "near":
						return <AgentEnd agent={agent} does={does} />;
					case "glance":
						return <Glance agent={agent} room={room} wide={wide} />;
					default:
						return <Named agent={agent} does={does} />;
				}
			}}
		</Frame>
	);
});

/** Who it is, what it was asked to do where there is room for that, what it does now, and how far its plan is. */
const Glance = memo(function GlanceView({
	agent,
	room,
	wide,
}: {
	readonly agent: Agent;
	readonly room: Room;
	readonly wide: boolean;
}) {
	const { id, name, operator, brief } = agent;
	const does = useDoing(id);
	const says = useSays(agent, does);
	const told = useTold(agent) || plainWords(brief);
	const lines = useRoom(id, 0, linesIn);
	return (
		<div className={styles.glance}>
			<GlanceFeed id={id} />
			<span className={styles.top}>
				<FaceOf id={id} tone={does.tone} />
				<span className={styles.who}>
					<strong className={styles.name}>{name}</strong>
					{room === "full" ? (
						<span className={styles.role} data-operator={flag(operator)}>
							{roleOf(agent)}
						</span>
					) : null}
				</span>
				<StatusPill brief={true} does={does} id={id} now="" />
			</span>
			{wide && lines > 0 && told !== "" ? (
				<span className={styles.told} data-comes="" style={{ WebkitLineClamp: lines }}>
					{told}
				</span>
			) : null}
			{room === "flat" ? null : (
				<span className={styles.says} data-comes="" data-tone={does.tone}>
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
						<div className={styles.text} data-comes="" data-kurowire-scrolls="" inert={true}>
							<NotePlace pin={pin} />
						</div>
					) : null}
				</div>
			)}
		</Frame>
	);
});

/** What stands in the last place of a list that has no room for all: `more` that aren't shown, in the colour of what they need. */
const More = ({ more, tone }: { readonly more: number; readonly tone?: string | undefined }) => (
	<li data-more="" data-tone={tone}>
		and {more} more
	</li>
);

export const CellOnMap = memo(
	function CellOnMapView({ cell, members }: CellView) {
		const { id, name, hue } = cell;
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
				{(_room, wide) => (
					<CellHeld id={id} members={members} name={name} wide={wide}>
						{members.length === 0 ? null : <PillView brief={true} fresh={false} pill={pill} title={pill.word} />}
					</CellHeld>
				)}
			</Frame>
		);
	},
	(before, after) =>
		before.cell === after.cell &&
		before.members.length === after.members.length &&
		before.members.every((agent, at) => agent === after.members[at]),
);

/** A card that holds several. */
interface Holds {
	readonly id: string;
	readonly name: string;
	/** Whether a name has room beside its sign. */
	readonly wide: boolean;
}

/** A cell's name and who is in it, those first who need one: in rows, or by their faces alone where those have no room. */
function CellHeld({
	id,
	name,
	members,
	wide,
	children,
}: Holds & { readonly members: readonly Agent[]; readonly children: ReactNode }) {
	const rows = useRows(id, wide, { of: "agents", many: members.length });
	const ids = useMemo(() => members.map((agent) => agent.id), [members]);
	const inOrder = useByUrgency(ids);
	const left = rows > 0 ? inOrder.slice(rows) : [];
	const { tone } = useCellDoing(left);
	const shown = inOrder
		.slice(0, inOrder.length - left.length)
		.flatMap((each) => members.find((agent) => agent.id === each) ?? []);
	return (
		<div className={styles.many} data-none={flag(rows === 0)}>
			<header>
				<CellIcon />
				<strong>{name}</strong>
				{children}
			</header>
			<ul>
				{shown.map((agent) => (
					<Member agent={agent} key={agent.id} />
				))}
				{left.length === 0 ? null : <More more={left.length} tone={tone} />}
			</ul>
		</div>
	);
}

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
		const says = counted(notes.length, "note");
		return (
			<Frame id={id} kind="group" name={name} says={`a group of ${says}`} tint={tint}>
				{(_room, wide) => <GroupHeld id={id} name={name} notes={notes} says={says} wide={wide} />}
			</Frame>
		);
	},
	(before, after) =>
		before.group === after.group &&
		before.notes.length === after.notes.length &&
		before.notes.every((note, at) => note === after.notes[at]),
);

/** A group's name and its notes; where those have no room, how many they are. */
function GroupHeld({
	id,
	name,
	notes,
	says,
	wide,
}: Holds & { readonly notes: GroupView["notes"]; readonly says: string }) {
	const rows = useRows(id, wide, { of: "notes", many: notes.length });
	const more = notes.length - rows;
	return (
		<div className={styles.many} data-none={flag(rows === 0)}>
			<header>
				<NotesIcon />
				<strong>{name}</strong>
				<small>{rows === 0 ? says : notes.length}</small>
			</header>
			{rows === 0 ? null : (
				<ul data-comes="">
					{notes.slice(0, rows).map((note) => (
						<li key={note.id}>
							<DescriptionIcon />
							<span>{note.name}</span>
						</li>
					))}
					{more === 0 ? null : <More more={more} />}
				</ul>
			)}
		</div>
	);
}
