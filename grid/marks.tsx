// What a drag shows on the grid while it goes on: what it lines up with, what it takes in, where it would end.

import { type CSSProperties, useRef, useSyncExternalStore } from "react";
import type { Box, Guide, Point } from "../geometry.ts";
import { useKurowire } from "../kurowire.ts";
import { useBox } from "../stores/boxes.ts";
import { Signal } from "../stores/signal.ts";
import { useUnzoom } from "../stores/unzoom.ts";
import styles from "./grid.module.css";

export interface Marks {
	readonly guides: readonly Guide[];
	readonly marquee: Box | undefined;
	/** The uplink being drawn, and the card it would end at. */
	readonly loose: { readonly path: string; readonly target: string | undefined } | undefined;
	/** The cell, and the sector's row, that the drag is over. */
	readonly overCell: string | undefined;
	readonly overSector: string | undefined;
	/** The group, or the note, that notes let go now would join; before which of those in it. */
	readonly joins: Joins | undefined;
	/** Where a note would stand that is on its way out of its group. */
	readonly landing: Box | undefined;
	/** An agent on its way out of its cell. */
	readonly pulled: { readonly name: string; readonly at: Point } | undefined;
	/** Whether the view itself is moved. */
	readonly panning: boolean;
}

export interface Joins {
	readonly id: string;
	readonly before: string | undefined;
	/** What comes of it, in words, and where the pointer is; `""`: it only changes its place in the list. */
	readonly words: string;
	readonly at: Point;
	/** Whether it is a note with a card of its own. */
	readonly isNote: boolean;
}

const NO_GUIDES: readonly Guide[] = [];
export const NO_MARKS: Marks = {
	guides: NO_GUIDES,
	marquee: undefined,
	loose: undefined,
	overCell: undefined,
	overSector: undefined,
	joins: undefined,
	landing: undefined,
	pulled: undefined,
	panning: false,
};

const isSameGuides = (a: readonly Guide[], b: readonly Guide[]): boolean =>
	a.length === b.length &&
	a.every(({ axis, at, from, to }, n) => {
		const other = b[n];
		return axis === other?.axis && at === other.at && from === other.from && to === other.to;
	});

/** The marks as they are now: what shows some of them is drawn as those change, and nothing else is. */
export class MarkStore extends Signal {
	value = NO_MARKS;

	/** Changes some of them; what is left out stays as it was. */
	readonly mark = (some: Partial<Marks>): void => {
		const guides = some.guides !== undefined && isSameGuides(some.guides, this.value.guides);
		const next = guides ? { ...some, guides: this.value.guides } : some;
		if (Object.entries(next).some(([key, value]) => this.value[key as keyof Marks] !== value)) {
			this.value = { ...this.value, ...next };
			this.tell();
		}
	};
}

export const useMark = <T,>(store: MarkStore, pick: (marks: Marks) => T): T =>
	useSyncExternalStore(store.subscribe, () => pick(store.value));

const all = (marks: Marks) => marks;

const AXES = ["x", "y"] as const;
function guideStyle(axis: Guide["axis"], guide: Guide | undefined): CSSProperties {
	if (guide === undefined) {
		return { visibility: "hidden" };
	}
	const { at, from, to } = guide;
	return axis === "x"
		? { left: at, top: from, height: to - from, width: 0 }
		: { top: at, left: from, width: to - from, height: 0 };
}

export function MarksView({ store }: { readonly store: MarkStore }) {
	const { guides, joins, landing, marquee, loose, pulled } = useMark(store, all);
	const { camera } = useKurowire();
	const marks = useRef<HTMLDivElement>(null);
	useUnzoom(camera.unzoom, marks);
	return (
		<div className={styles.marks} ref={marks}>
			{loose?.target === undefined ? null : <TargetRing id={loose.target} />}
			{joins?.isNote === true ? <TargetRing id={joins.id} /> : null}
			{joins === undefined || joins.words === "" ? null : (
				<div className={styles.joins} data-kurowire-joins="" style={{ left: joins.at.x, top: joins.at.y }}>
					{joins.words}
				</div>
			)}
			{landing === undefined ? null : (
				<div
					className={styles.landing}
					data-kurowire-landing=""
					style={{ left: landing.x, top: landing.y, width: landing.w, height: landing.h }}
				/>
			)}
			{pulled === undefined ? null : (
				<div className={styles.pulled} data-kurowire-pulled="" style={{ left: pulled.at.x, top: pulled.at.y }}>
					{pulled.name}
				</div>
			)}
			{/* Always there, seen or not: putting one in has the browser look at all of the page's styles again. */}
			{AXES.map((axis) => (
				<div
					className={styles.guide}
					data-kurowire-guide={axis}
					key={axis}
					style={guideStyle(
						axis,
						guides.find((guide) => guide.axis === axis),
					)}
				/>
			))}
			{marquee === undefined ? null : (
				<div
					className={styles.marquee}
					style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
				/>
			)}
		</div>
	);
}

/** Around the card an uplink let go now would end at. */
function TargetRing({ id }: { readonly id: string }) {
	const { boxes } = useKurowire();
	const box = useBox(boxes, id);
	return box === undefined ? null : (
		<div
			className={styles.ring}
			style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }}
		/>
	);
}
