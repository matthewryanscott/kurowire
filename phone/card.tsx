// What stands on the map on a phone: a card for each agent, note, cell and group. The card itself is one element, always
// there, and all of it is one press: a tap steps into it. What is on it goes by how wide it is on the screen
// (`stores/sight.ts`): its colour alone, a name, a glance, or the end of its conversation. Its letters keep their size.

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
} from "react";
import type { CellView } from "../cells/cell-card.tsx";
import { cellPill, useCellDoing } from "../cells/cell-doing.ts";
import { CameOf, linesFor, useCame } from "../glance/came.tsx";
import { FaceOf } from "../glance/face.tsx";
import { Named } from "../glance/far.tsx";
import { GlanceFeed } from "../glance/feed.tsx";
import { CellHeld, GroupHeld, HeldHead, NoteHeld } from "../glance/held.tsx";
import { useTold } from "../glance/job.tsx";
import { StatusPill } from "../glance/pill.tsx";
import { PlanBar } from "../glance/plan.tsx";
import { useHigh, useRoom, useWide } from "../glance/room.ts";
import { saysOf } from "../glance/says.ts";
import type { GroupView } from "../groups/group-card.tsx";
import { Stack } from "../groups/stack.tsx";
import { roleOf, useDoing, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { NotePlace } from "../parts/note-place.tsx";
import { PinIcon } from "../parts/pin-icon.tsx";
import type { Agent, Pin } from "../shapes.ts";
import { useSize } from "../stores/boxes.ts";
import { glanceOn } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";
import { useNow } from "../stores/now.ts";
import { type Look, useLookOf } from "../stores/sight.ts";
import { counted, plainWords } from "../words.ts";
import { AgentEnd } from "./end.tsx";
import styles from "./map.module.css";
import { isStill } from "./motion.ts";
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
	readonly children: () => ReactNode;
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
	const wide = useWide(id);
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
			{kind === "group" ? <Stack /> : null}
			{isBare || level === "mark" ? null : children()}
		</div>
	);
}

export const AgentOnMap = memo(function AgentOnMapView({ agent }: { readonly agent: Agent }) {
	const { id, name, operator } = agent;
	const { level } = useLook(id);
	const does = useDoing(id);
	return (
		<Frame id={id} kind="agent" leads={operator} name={name} says={saysOf(agent, does)} tone={does.tone}>
			{() => {
				switch (level) {
					case "near":
						return <AgentEnd agent={agent} does={does} />;
					case "glance":
						return <Glance agent={agent} />;
					default:
						return <Named agent={agent} does={does} />;
				}
			}}
		</Frame>
	);
});

/** Who it is, what it was asked to do where there is room for that, what came of it, and how far its plan is. */
const LEAST = 2;
const Glance = memo(function GlanceView({ agent }: { readonly agent: Agent }) {
	const { id, name, operator, brief } = agent;
	const does = useDoing(id);
	const told = useTold(agent) || plainWords(brief);
	const came = useCame(agent, does);
	const wide = useWide(id);
	const high = useHigh(id);
	// What lists its steps needs no bar of them, too.
	const plan = agent.plan !== undefined && came !== "plan";
	const said = { asked: told.length, came: linesFor(came, LEAST), plan };
	const [asked = 0, left = 0] = useRoom(id, "0 0", (size, from) =>
		glanceOn(size, from, { ...said, corner: measures().corners.card }),
	)
		.split(" ")
		.map(Number);
	return (
		<div className={styles.glance} data-room={high} data-wide={flag(wide)}>
			<GlanceFeed id={id} />
			<span className={styles.top}>
				<FaceOf id={id} tone={does.tone} />
				<span className={styles.who}>
					<strong className={styles.name}>{name}</strong>
					{high === "full" ? (
						<span className={styles.role} data-operator={flag(operator)}>
							{roleOf(agent)}
						</span>
					) : null}
				</span>
				<StatusPill brief={true} does={does} id={id} now="" />
			</span>
			{asked > 0 ? (
				<span className={styles.told} data-comes="" style={{ WebkitLineClamp: asked }}>
					{told}
				</span>
			) : null}
			{high === "flat" ? null : <CameOf agent={agent} came={came} does={does} lines={Math.max(1, left)} />}
			{came === "plan" ? null : <PlanBar agent={agent} />}
		</div>
	);
});

export const NoteOnMap = memo(function NoteOnMapView({ pin }: { readonly pin: Pin }) {
	const { id, kind, name, tint } = pin;
	const { level } = useLook(id);
	return (
		<Frame id={id} kind="pin" name={name} says="a note" tint={tint}>
			{() => (
				<div className={styles.held}>
					{level === "near" ? (
						<>
							<HeldHead id={id} isBrief={false} name={name} sign={<PinIcon kind={kind} />} />
							<div className={styles.text} data-comes="" data-kurowire-scrolls="" inert={true}>
								<NotePlace pin={pin} />
							</div>
						</>
					) : (
						<NoteHeld isBrief={level === "name"} pin={pin} />
					)}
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
					<div className={styles.held}>
						<CellHeld corner="card" id={id} isBrief={level === "name"} members={members} name={name} />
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

export const GroupOnMap = memo(
	function GroupOnMapView({ group, notes }: GroupView) {
		const { id, name, tint } = group;
		const { level } = useLook(id);
		return (
			<Frame id={id} kind="group" name={name} says={`a group of ${counted(notes.length, "note")}`} tint={tint}>
				{() => (
					<div className={styles.held}>
						<GroupHeld corner="card" id={id} isBrief={level === "name"} name={name} notes={notes} />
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
