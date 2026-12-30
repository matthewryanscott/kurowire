// A list that may have hundreds of rows. Of a long one only those in sight are there, and some around them: each of its rows is
// one line high, so that it is known where each one stands.

import { type CSSProperties, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { flag } from "../parts/flag.ts";
import styles from "./long.module.css";

/** From how many on it is a long one. */
const LONG = 40;
/** A screen of them: how many there are before anything is known of their height. */
const SCREEN = 12;
/**
 * So many rows are there over and under those in sight, and so many come and go at once: with each that comes the browser
 * looks at all that are there again, and a finger's throw doesn't wait for it.
 */
const AROUND = 10;
const STEP = 8;

interface Given<T> {
	readonly rows: readonly T[];
	/** Draws one: with the same it was given, it is to be the same. */
	readonly draw: (row: T) => ReactNode;
	/** How many rows stand over the list. */
	readonly after?: number;
	/** Which of them is to be in sight at first; -1: none. */
	readonly here?: number;
}

export function LongList<T>(given: Given<T>) {
	const { rows, draw, after = 0, here = -1 } = given;
	const list = useRef<HTMLDivElement>(null);
	const isLong = rows.length > LONG;
	useLayoutEffect(() => {
		// Of a short one all are there: the browser knows where.
		if (!isLong && here >= 0) {
			list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
		}
	}, [isLong, here]);
	return isLong ? (
		<Windowed after={after} draw={draw} here={here} rows={rows} />
	) : (
		<div ref={list}>{rows.map(draw)}</div>
	);
}

function Windowed<T>({ rows, draw, after, here }: Required<Given<T>>) {
	const list = useRef<HTMLDivElement>(null);
	const { from, to, height } = useWindow(list, { after, here });
	const last = Math.min(rows.length, to);
	const first = Math.min(from, last);
	return (
		// What changes as one scrolls is said of the two that stand for the rest: said of all of it, each row would be looked at again.
		<div className={styles.long} data-measured={flag(height > 0)} style={{ "--row": `${height}px` } as CSSProperties}>
			<i style={{ blockSize: first * height }} />
			<div ref={list}>{rows.slice(first, last).map(draw)}</div>
			<i style={{ blockSize: (rows.length - last) * height }} />
		</div>
	);
}

interface Window {
	/** The first row that is there, and the one after the last. */
	readonly from: number;
	readonly to: number;
	/** How high each is; 0: that isn't known yet. */
	readonly height: number;
}

function useWindow(
	list: RefObject<HTMLElement | null>,
	{ after, here }: { readonly after: number; readonly here: number },
): Window {
	const [shown, setShown] = useState<Window>({ from: 0, to: Math.max(1, SCREEN - after), height: 0 });
	const [began] = useState(here);
	useLayoutEffect(() => {
		const element = list.current;
		const scroller = scrollerOf(element);
		if (element === null || scroller === null) {
			return;
		}
		let height = 0;
		const whole = element.parentElement ?? element;
		const topOf = () => whole.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
		const look = () => {
			if (height === 0) {
				return;
			}
			const over = -topOf();
			const from = Math.max(0, Math.floor(over / height / STEP) * STEP - AROUND);
			const to = Math.max(0, Math.ceil((over + scroller.clientHeight) / height / STEP) * STEP + AROUND);
			setShown((before) =>
				before.from === from && before.to === to && before.height === height ? before : { from, to, height },
			);
		};
		// Told before it is painted, and again with the keyboard: how high a row is at most, and how many there is room for.
		const sized = new ResizeObserver(() => {
			const isFirst = height === 0;
			if (isFirst) {
				height = Math.max(1, ...[...element.children].map((row) => row.getBoundingClientRect().height));
			}
			flushSync(look);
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
