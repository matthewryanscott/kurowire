// A list that may have hundreds of rows. Of a long one only those in sight are there, and some around them: each of its rows is
// one line high, so that it is known where each one stands.

import { type CSSProperties, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { flag } from "../parts/flag.ts";
import styles from "./long.module.css";

/** From how many on it is a long one. */
const LONG = 40;
/** How many there are before anything is known of their height: a screen of them. */
const FIRST = 14;
/** So many rows are there over and under those in sight, and so many come and go at once. */
const AROUND = 8;
const STEP = 2;

interface Given<T> {
	readonly rows: readonly T[];
	readonly draw: (row: T) => ReactNode;
	/** Which of them is to be in sight at first; -1: none. */
	readonly here?: number;
}

export function LongList<T>(given: Given<T>) {
	const { rows, draw, here = -1 } = given;
	const list = useRef<HTMLDivElement>(null);
	const isLong = rows.length > LONG;
	useLayoutEffect(() => {
		// Of a short one all are there: the browser knows where.
		if (!isLong && here >= 0) {
			list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
		}
	}, [isLong, here]);
	return isLong ? <Windowed {...given} here={here} /> : <div ref={list}>{rows.map(draw)}</div>;
}

function Windowed<T>({ rows, draw, here }: Required<Given<T>>) {
	const list = useRef<HTMLDivElement>(null);
	const { first, many, height } = useWindow(list, here);
	const last = Math.min(rows.length, first + many);
	return (
		<div
			className={styles.long}
			data-measured={flag(height > 0)}
			ref={list}
			style={
				{
					"--row": `${height}px`,
					paddingBlock: `${first * height}px ${(rows.length - last) * height}px`,
				} as CSSProperties
			}
		>
			{rows.slice(first, last).map(draw)}
		</div>
	);
}

/** Which rows are there now: the first of them, how many, and how high each is. */
function useWindow(list: RefObject<HTMLElement | null>, here: number) {
	const [shown, setShown] = useState({ first: 0, many: FIRST, height: 0 });
	const [began] = useState(here);
	useLayoutEffect(() => {
		const element = list.current;
		const scroller = scrollerOf(element);
		if (element === null || scroller === null) {
			return;
		}
		let height = 0;
		const topOf = () => element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
		const look = () => {
			if (height === 0) {
				return;
			}
			const first = Math.max(0, Math.floor(-topOf() / height / STEP) * STEP - AROUND);
			setShown((before) => (before.first === first ? before : { ...before, first }));
		};
		// Told before it is painted, and again with the keyboard: how high a row is at most, and how many there is room for.
		const sized = new ResizeObserver(() => {
			const isFirst = height === 0;
			if (isFirst) {
				height = Math.max(1, ...[...element.children].map((row) => row.getBoundingClientRect().height));
			}
			const many = Math.ceil(scroller.clientHeight / height) + 2 * AROUND + STEP;
			flushSync(() => setShown((before) => ({ ...before, many, height })));
			const under = topOf() + (began + 1) * height;
			if (isFirst && began >= 0 && under > scroller.clientHeight) {
				scroller.scrollBy({ top: under - scroller.clientHeight / 2, behavior: "instant" });
			}
		});
		sized.observe(scroller);
		scroller.addEventListener("scroll", look, { passive: true });
		return () => {
			sized.disconnect();
			scroller.removeEventListener("scroll", look);
		};
	}, [list, began]);
	return shown;
}

/** What scrolls `element`. */
function scrollerOf(element: HTMLElement | null): HTMLElement | null {
	for (let around = element?.parentElement ?? null; around !== null; around = around.parentElement) {
		if (getComputedStyle(around).overflowY === "auto") {
			return around;
		}
	}
	return null;
}
