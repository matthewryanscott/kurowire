// What a drag shows on the grid while it goes on: what it lines up with, what it takes in, where it would end.

import { useCallback, useState } from "react";
import type { Box, Guide, Point } from "../geometry.ts";
import { useKurowire } from "../kurowire.ts";
import { useBox } from "../stores/boxes.ts";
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

/** The marks, and how to change some of them: nothing is drawn where all stay as they are. */
export function useMarks() {
	const [marks, setMarks] = useState(NO_MARKS);
	const mark = useCallback((some: Partial<Marks>) => {
		const next = some.guides?.length === 0 ? { ...some, guides: NO_GUIDES } : some;
		setMarks((now) =>
			Object.entries(next).every(([key, value]) => now[key as keyof Marks] === value) ? now : { ...now, ...next },
		);
	}, []);
	return { marks, mark };
}

export function MarksView({ marks: { guides, joins, landing, marquee, loose, pulled } }: { readonly marks: Marks }) {
	return (
		<>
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
			{guides.map(({ axis, at, from, to }) => (
				<div
					className={styles.guide}
					key={`${axis} ${at}`}
					style={
						axis === "x"
							? { left: at, top: from, height: to - from, width: 0 }
							: { top: at, left: from, width: to - from, height: 0 }
					}
				/>
			))}
			{marquee === undefined ? null : (
				<div
					className={styles.marquee}
					style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
				/>
			)}
		</>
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
