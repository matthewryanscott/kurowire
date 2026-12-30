// Notes on one card: their names in a list, and beside it the one that is open. It is a cell's card, with notes for rows.
// Too narrow for both, it shows the list, and a note over it with a way back. A note in it has no card of its own: pulled
// out, it gets that again.

import { type MouseEvent, memo, type PointerEvent, useRef, useSyncExternalStore } from "react";
import { BOTH } from "../board/groups.ts";
import cards from "../cards/cards.module.css";
import { Rim } from "../cards/rim.tsx";
import cells from "../cells/cells.module.css";
import { onCollapse, readIn } from "../collapsed.ts";
import { type Still, useFar, useStill } from "../kurowire.ts";
import { useInView } from "../parts/in-view.ts";
import { onPress } from "../press.ts";
import type { Group, Pin } from "../shapes.ts";
import { useSize, useStands } from "../stores/boxes.ts";
import { useNow } from "../stores/now.ts";
import { useUnzoom } from "../stores/unzoom.ts";
import { counted } from "../words.ts";
import styles from "./groups.module.css";
import { FarGroup, Head } from "./head.tsx";
import { OpenNote } from "./open-note.tsx";
import { Rows } from "./rows.tsx";

export interface GroupView {
	readonly group: Group;
	readonly notes: readonly Pin[];
}

interface Shown extends GroupView {
	/** Whether notes let go now would come into it, and before which of its own. */
	readonly target: boolean;
	readonly before: string | undefined;
}

const isSame = (one: Shown, other: Shown) =>
	one.group === other.group &&
	one.target === other.target &&
	one.before === other.before &&
	one.notes.length === other.notes.length &&
	one.notes.every((note, at) => note === other.notes[at]);

export const GroupCard = memo(function GroupCardView({ group, notes, target, before }: Shown) {
	const { acts, boxes, camera, mayEdit, now } = useStill();
	const { id, name } = group;
	const size = useSize(boxes, id);
	/** The note in it that one writes in. */
	const kept = useNow(now, (value) => (value.kept === id ? id : group.notes.find((note) => note === value.kept)));
	const isFar = useFar(kept ?? id);
	const selected = useNow(now, (value) => value.selected.has(id));
	const element = useRef<HTMLElement>(null);
	useStands(boxes, id, element, size !== undefined);
	useUnzoom(camera.unzoom, element, size !== undefined);
	const inView = useInView(element, size !== undefined);
	if (size === undefined) {
		return null;
	}
	const both = size.w >= BOTH;
	const onGrab = (event: PointerEvent) => acts.grab({ kind: "move", id }, event);
	return (
		<section
			aria-label={`${name}, a group of ${counted(notes.length, "note")}`}
			className={`${cells.cell} ${styles.group}`}
			data-far={isFar ? "" : undefined}
			data-kurowire-group={id}
			data-kurowire-group-name={name}
			data-narrow={both ? undefined : ""}
			data-selected={selected ? "" : undefined}
			data-target={target ? "" : undefined}
			data-tint={group.tint}
			{...onPress((event) => selectPressed(event, id, { acts, now }))}
			ref={element}
			style={{ width: size.w, height: size.h }}
		>
			<Inside
				before={before}
				both={both}
				group={group}
				isFar={isFar}
				kept={kept}
				near={kept !== undefined || (inView && !isFar)}
				notes={notes}
				onGrab={onGrab}
				target={target}
			/>
			{isFar ? <FarGroup group={group} onGrab={onGrab} size={notes.length} /> : null}
			{mayEdit ? (
				<Rim id={id} name={name}>
					<div
						className={`${cards.corner} ${styles.corner}`}
						data-kurowire-group-corner=""
						onPointerDown={(event) => acts.grab({ kind: "size", id }, event)}
					/>
				</Rim>
			) : null}
		</section>
	);
}, isSame);

/** A press anywhere in a group selects it, or the note whose row or text it is in. */
function selectPressed(event: MouseEvent, group: string, { acts, now }: Pick<Still, "acts" | "now">): void {
	const at = event.target as Element;
	if (!event.currentTarget.contains(at) || event.button !== 0 || event.shiftKey) {
		return;
	}
	const pressed = at.closest<HTMLElement>("[data-kurowire-note-id]")?.dataset.kurowireNoteId ?? group;
	if (!now.value.selected.has(pressed)) {
		acts.select([pressed]);
	}
}

/** Its list and the note that is open, or one of them where there isn't room for both. */
function Inside({
	group,
	notes,
	both,
	near,
	isFar,
	kept,
	target,
	before,
	onGrab,
}: Shown & {
	/** The one that is open whatever was before: somebody writes in it. */
	readonly kept: string | undefined;
	readonly both: boolean;
	/** Whether a note in it can be read from here. */
	readonly near: boolean;
	readonly isFar: boolean;
	readonly onGrab: (event: PointerEvent) => void;
}) {
	const { acts } = useStill();
	const { id } = group;
	const reads = useSyncExternalStore(onCollapse, () => readIn(id));
	const open =
		notes.find((note) => note.id === kept) ??
		notes.find((note) => note.id === reads) ??
		(both ? notes[0] : undefined);
	return (
		<>
			{both || open === undefined ? (
				<div className={`${cells.body} ${styles.list}`} inert={isFar}>
					<Head group={group} onGrab={onGrab} size={notes.length} />
					<Rows before={before} group={id} notes={notes} open={open?.id} target={target} />
				</div>
			) : null}
			{open === undefined ? null : (
				<OpenNote
					back={both ? undefined : () => acts.read(id, undefined)}
					isFar={isFar}
					key={open.id}
					note={open}
					onGrab={onGrab}
					reads={near}
				/>
			)}
		</>
	);
}
