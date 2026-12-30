// The cards beside each other, once one is inside: a swipe goes to the next. They lie in the browser's own scroller, with a
// stop at each. So a swipe follows the finger and comes to rest without a line of ours, and is as smooth as the phone is,
// whatever the page does meanwhile. It is also the one way that gets on with Pi's sidebar, which takes every sideways drag
// that no scroller has a use for.

import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./inside.module.css";
import { did } from "./known.ts";
import type { Page } from "./order.ts";

/** What lies between two pages, in pixels. */
export const BETWEEN = 14;
/** So many pages at each side are there: the next one, and one more, empty, for who swipes on before the first has come to rest. */
const NEAR = 2;
/** How long the scroller stands still where it doesn't say itself that it is through. */
const RESTS = 160;
/** How long one rests on a card before those beside it are drawn, and before its conversation may come alive. */
const CALM = 250;
/** How far a swipe goes, in pixels, before whoever writes stops writing. */
const LETS_GO = 24;
/** The names in the bar, which go along with a swipe. */
const NAMES = "[data-kurowire-names] > [data-place]";
/** How a page that isn't beside the last one comes. */
const COMES = [{ opacity: 0.2 }, { opacity: 1 }];

const isStill = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Moves each name by itself, so that nothing else in the bar is looked at again: `part` of a page. */
function follow(part: number): void {
	for (const name of document.querySelectorAll<HTMLElement>(NAMES)) {
		name.style.transform = `translateX(calc(${Number(name.dataset.place) - part} * 100%))`;
	}
}
/** How far one page is from the next. */
const pitchOf = ({ clientWidth }: Element): number => clientWidth + BETWEEN;
const go = (scroller: Element | null, to: number, behavior: ScrollBehavior): void =>
	scroller?.scrollTo({ left: to * pitchOf(scroller), behavior });

const PAGER = "[data-kurowire-pager]";
/** How long it takes to its place again, in milliseconds. */
const UNPEEKS = 140;
/** Shows `part` of the next page, and of its name, without going there: for a hint. */
export function peek(part: number): void {
	const scroller = document.querySelector<HTMLElement>(PAGER);
	const pages = scroller?.firstElementChild;
	if (scroller !== null && pages instanceof HTMLElement) {
		// Else the browser finds its stop gone aside, and scrolls after it: nothing would be seen to move.
		scroller.style.scrollSnapType = "none";
		pages.style.transform = `translateX(${-part * pitchOf(scroller)}px)`;
		follow(part);
	}
}
/** All is in its place again. It goes there, also under a finger that has just come down: a jump would throw that off. */
export function unpeek(): void {
	const scroller = document.querySelector<HTMLElement>(PAGER);
	const pages = scroller?.firstElementChild;
	if (scroller === null || !(pages instanceof HTMLElement)) {
		return;
	}
	const all = [pages, ...document.querySelectorAll<HTMLElement>(NAMES)];
	const from = all.map((each) => each.style.transform);
	pages.style.transform = "";
	follow(0);
	for (const [n, each] of all.entries()) {
		each.animate([{ transform: from[n] || "none" }, { transform: each.style.transform || "none" }], {
			duration: UNPEEKS,
			easing: "ease-out",
		});
	}
	setTimeout(() => scroller.style.removeProperty("scroll-snap-type"), UNPEEKS);
}

/** Keeps the scroller at page `index`, and tells `onIndex` where a swipe has come to rest. */
function useSwipes(pager: RefObject<HTMLDivElement | null>, index: number, onIndex: (index: number) => void): void {
	const at = useRef(index);
	const told = useRef(onIndex);
	useLayoutEffect(() => {
		told.current = onIndex;
	});
	/** Whether it is on its way to a page by something that was pressed: where it is meanwhile says nothing. */
	const isSent = useRef(false);
	// Before the first picture: it opens at its page. Where one went elsewhere by something pressed, it goes there.
	useLayoutEffect(() => {
		const by = index - at.current;
		at.current = index;
		isSent.current = Math.abs(by) === 1 && !isStill();
		if (isSent.current) {
			follow(-by);
			go(pager.current, index, "smooth");
			return;
		}
		if (by !== 0) {
			pager.current?.animate(COMES, { duration: 150 });
		}
		go(pager.current, index, "instant");
		follow(0);
	}, [index, pager]);
	useEffect(() => {
		const scroller = pager.current;
		if (scroller === null) {
			return;
		}
		const heard = new AbortController();
		const { signal } = heard;
		let rest: ReturnType<typeof setTimeout> | undefined;
		const settle = () => {
			clearTimeout(rest);
			isSent.current = false;
			const now = Math.round(scroller.scrollLeft / pitchOf(scroller));
			if (now !== at.current) {
				at.current = now;
				did("swipe");
				told.current(now);
			}
			follow(0);
		};
		const onScroll = () => {
			const part = scroller.scrollLeft / pitchOf(scroller) - at.current;
			follow(Math.max(-1, Math.min(1, part)));
			// One that goes on past a page has left that one behind.
			if (Math.abs(part) >= 1 && !isSent.current) {
				settle();
			}
			clearTimeout(rest);
			rest = setTimeout(settle, RESTS);
		};
		scroller.addEventListener("scroll", onScroll, { passive: true, signal });
		scroller.addEventListener("scrollend", settle, { signal });
		// Who swipes leaves what they write: the keyboard goes, the words stay.
		const onMove = () => {
			if (Math.abs(scroller.scrollLeft - at.current * pitchOf(scroller)) > LETS_GO) {
				const field = document.activeElement;
				if (field instanceof HTMLElement && scroller.contains(field)) {
					field.blur();
				}
			}
		};
		scroller.addEventListener("touchmove", onMove, { passive: true, signal });
		const onTouch = () => {
			isSent.current = false;
		};
		scroller.addEventListener("touchstart", onTouch, { passive: true, signal });
		// Turned, a page is as wide as the screen again. For a keyboard that comes or goes nothing is moved: a finger may be
		// at it.
		let wide = scroller.clientWidth;
		const sized = new ResizeObserver(() => {
			if (scroller.clientWidth !== wide) {
				wide = scroller.clientWidth;
				go(scroller, at.current, "instant");
			}
		});
		sized.observe(scroller);
		return () => {
			heard.abort();
			sized.disconnect();
			clearTimeout(rest);
		};
	}, [pager]);
}

/** Whether one has rested at `index` for a while. */
function useRested(index: number): boolean {
	const [rested, setRested] = useState<number>();
	useEffect(() => {
		const wait = setTimeout(() => setRested(index), CALM);
		return () => clearTimeout(wait);
	}, [index]);
	return rested === index;
}

/** `beside`: a neighbour, seen as one swipes; `here`: it is read; `alive`: one has rested there, on none since. */
export type Standing = "beside" | "here" | "alive";

export function Pager({
	order,
	index,
	onIndex,
	children,
}: {
	readonly order: readonly Page[];
	readonly index: number;
	/** Told where a swipe has come to rest. */
	readonly onIndex: (index: number) => void;
	readonly children: (page: Page, stands: Standing) => ReactNode;
}) {
	const pager = useRef<HTMLDivElement>(null);
	const isRested = useRested(index);
	/** Those that were drawn beside the last page stay until the next ones are. */
	const [drawn, setDrawn] = useState(index);
	if (isRested && drawn !== index) {
		setDrawn(index);
	}
	const [wasRested, setWasRested] = useState(false);
	if (isRested && !wasRested) {
		setWasRested(true);
	}
	useSwipes(pager, index, onIndex);
	const first = Math.max(0, index - NEAR);
	const isDrawn = (n: number) => n === index || (wasRested && Math.abs(n - drawn) <= 1);
	const standing = (n: number): Standing => {
		// The one that was left stays as it is until one has come to rest on the next: nothing is taken down under a swipe.
		if (n === drawn && wasRested) {
			return "alive";
		}
		return n === index ? "here" : "beside";
	};
	// Pi has each step of the history put every scroller back where it was, and knows one by its class: a sheet that closes is
	// such a step. Which page it is at is in the class, so that another one isn't scrolled back to it.
	const here = `at-${order[index]?.id}`;
	return (
		<div className={`${styles.pager} ${here}`} data-kurowire-pager="" ref={pager}>
			<div
				className={styles.pages}
				style={{ inlineSize: `calc(${order.length} * (100cqi + ${BETWEEN}px) - ${BETWEEN}px)` }}
			>
				{order.slice(first, index + NEAR + 1).map((page, near) => {
					const n = first + near;
					return (
						<section
							aria-hidden={n === index ? undefined : true}
							className={styles.page}
							data-kurowire-card={page.id}
							data-kurowire-page={page.kind}
							inert={n !== index}
							key={page.id}
							style={{ insetInlineStart: `calc(${n} * (100cqi + ${BETWEEN}px))` }}
						>
							{isDrawn(n) ? children(page, standing(n)) : null}
						</section>
					);
				})}
			</div>
		</div>
	);
}
