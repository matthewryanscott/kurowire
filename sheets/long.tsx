// A list that may have hundreds of rows. All of them are there, for the keys, for who has the page read out and for the
// scrollbar, each as high as the others: scrolling puts in and takes out nothing, for which a browser looks at the whole page
// again. As the sheet comes there is a screen of them, and all the rest at once when it stands.

import { type ReactNode, startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Agent } from "../shapes.ts";
import { type Facts, useAllFacts } from "./facts.ts";
import styles from "./long.module.css";

/** From how many on it is a long one. */
const LONG = 40;
/** How many there are at first, and how many of these stand over the one one is at. */
export const SCREEN = 14;
const OVER = 6;
/** When the sheet has come up. */
const COMES_MS = 520;

/** Whether the sheet one is in has come up. Until then a screen of what is long will do: it comes the sooner. */
export function useStands(): boolean {
	const [stands, setStands] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => startTransition(() => setStands(true)), COMES_MS);
		return () => clearTimeout(timer);
	}, []);
	return stands;
}

interface Given<T> {
	readonly rows: readonly T[];
	/** Draws one, as an `li`. `told`: what is said of an agent in a long list, where none listens for itself. */
	readonly draw: (row: T, told?: (agent: Agent) => Facts) => ReactNode;
	/** How many rows stand over the list. */
	readonly after?: number;
	/** Which of them is to be in sight at first; -1: none. */
	readonly here?: number;
}

export function LongList<T>({ rows, draw, after = 0, here = -1 }: Given<T>) {
	const list = useRef<HTMLUListElement>(null);
	const isLong = rows.length > LONG;
	useLayoutEffect(() => {
		// Before it is painted; what isn't drawn yet has its room.
		if (here >= 0) {
			list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: isLong ? "center" : "nearest" });
		}
	}, [isLong, here]);
	const its = isLong
		? { className: `${styles.list} ${styles.long}`, "data-kurowire-long": "" }
		: { className: styles.list };
	return (
		// biome-ignore lint/a11y/noRedundantRoles: to Safari a list without marks is none, and says no numbers.
		<ul ref={list} role="list" {...its}>
			{isLong ? <Many after={after} draw={draw} here={here} rows={rows} /> : rows.map((row) => draw(row))}
		</ul>
	);
}

function Many<T>({ rows, draw, after, here }: Required<Given<T>>) {
	const told = useAllFacts();
	const isWhole = useStands();
	const from = isWhole ? 0 : Math.max(0, here - OVER);
	const to = isWhole ? rows.length : Math.min(rows.length, from + Math.max(1, SCREEN - after));
	const roomFor = (many: number) =>
		many === 0 ? null : (
			<li aria-hidden="true" className={styles.room} style={{ blockSize: `calc(var(--row) * ${many})` }} />
		);
	return (
		<>
			{roomFor(from)}
			{rows.slice(from, to).map((row) => draw(row, told))}
			{roomFor(rows.length - to)}
		</>
	);
}
