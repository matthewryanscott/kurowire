// Inside a card: one conversation or one note, over the whole screen, and its neighbours a swipe away.
//
// The pages lie side by side in the browser's own scroller, with a stop at each. So a swipe follows the finger and comes to
// rest without a line of ours, and is as smooth as the phone is, whatever the page does meanwhile. It is also the one way
// that gets on with Pi's sidebar, which takes every sideways drag that no scroller has a use for.

import {
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useImperativeHandle,
	useLayoutEffect,
	useRef,
} from "react";
import { did } from "./hints.tsx";
import { pictures } from "./measure.ts";
import styles from "./phone.module.css";
import type { Item } from "./world.ts";

/** `movement.navigation` of Elanor. */
const GROW = { duration: 300, easing: "cubic-bezier(0.25, 1, 0.5, 1)" } as const;
/** How long going back takes, and for how long card and page show through each other: as one steps in, and as one is out. */
const BACK = 280;
const COMES = 50;
const OVER = 100;
/** What lies between two pages, in pixels. */
const BETWEEN = 14;
/** So many pages at each side are there: the next one, and one more for who swipes on before the first has come to rest. */
const NEAR = 2;
/** How far the head is pulled down before it lets go. */
const PULLED = 90;
/** How close two fingers come, of how far apart they were, before the page lets go. */
const LEAVES = 0.72;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface Inside {
	readonly go: (index: number) => void;
	/** Shows a part of the next page, and its name, without going there: for a hint. `unpeek`: all in its place again. */
	readonly peek: (part: number) => void;
	readonly unpeek: () => void;
}

export function Pages({
	items,
	index,
	onIndex,
	page,
	bar,
	ref,
}: {
	readonly items: readonly Item[];
	readonly index: number;
	readonly onIndex: (index: number) => void;
	/** What page `item` shows; `isHere`: it is the one that is read. */
	readonly page: (item: Item, isHere: boolean) => ReactNode;
	/** Where the names stand that go along with a swipe. */
	readonly bar: RefObject<HTMLElement | null>;
	readonly ref: RefObject<Inside | null>;
}) {
	const pager = useRef<HTMLDivElement>(null);
	const at = useRef(index);
	const counts = useRef<ReturnType<typeof pictures>>(undefined);
	/** How far one page is from the next. */
	const pitch = useCallback(() => (pager.current?.clientWidth ?? 1) + BETWEEN, []);
	const place = useCallback(
		(to: number) => {
			if (pager.current !== null) {
				pager.current.scrollTo({ left: to * pitch(), behavior: "instant" });
			}
		},
		[pitch],
	);
	/** The names go along: each is moved by itself, so that nothing else in the bar is looked at again. */
	const follow = useCallback(
		(part: number) => {
			for (const name of bar.current?.querySelectorAll<HTMLElement>("[data-place]") ?? []) {
				name.style.transform = `translateX(${(Number(name.dataset.place) - part) * 100}%)`;
			}
		},
		[bar],
	);
	useImperativeHandle(ref, () => ({
		peek: (part) => {
			const scroller = pager.current;
			const pages = scroller?.firstElementChild as HTMLElement | null | undefined;
			if (scroller && pages) {
				// Else the browser finds its stop gone aside, and scrolls after it: nothing would be seen to move.
				scroller.style.scrollSnapType = "none";
				pages.style.transform = `translateX(${-part * pitch()}px)`;
				follow(part);
			}
		},
		unpeek: () => {
			const scroller = pager.current;
			const pages = scroller?.firstElementChild as HTMLElement | null | undefined;
			if (!(scroller && pages)) {
				return;
			}
			const all = [pages, ...(bar.current?.querySelectorAll<HTMLElement>("[data-place]") ?? [])];
			const from = all.map((each) => each.style.transform);
			pages.style.transform = "";
			follow(0);
			// It goes there, also under a finger that has just come down: a jump would throw it off.
			for (const [n, each] of all.entries()) {
				if (from[n] !== each.style.transform) {
					each.animate([{ transform: from[n] || "none" }, { transform: each.style.transform || "none" }], {
						duration: 140,
						easing: "ease-out",
					});
				}
			}
			setTimeout(() => (scroller.style.scrollSnapType = ""), 160);
		},
		go: (to) => {
			const near = Math.abs(to - at.current) === 1;
			if (near && !still()) {
				pager.current?.scrollTo({ left: to * pitch(), behavior: "smooth" });
				return;
			}
			at.current = to;
			onIndex(to);
			requestAnimationFrame(() => {
				place(to);
				pager.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 150 });
			});
		},
	}));
	// Before the first picture: it opens at its page.
	useLayoutEffect(() => place(at.current), [place]);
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
			const now = Math.round(scroller.scrollLeft / pitch());
			counts.current?.();
			counts.current = undefined;
			if (now !== at.current) {
				at.current = now;
				onIndex(now);
				did("swipe");
			}
			follow(0);
		};
		scroller.addEventListener(
			"scroll",
			() => {
				const part = scroller.scrollLeft / pitch() - at.current;
				if (Math.abs(part) > 0.02) {
					counts.current ??= pictures("swipe");
				}
				follow(Math.max(-1, Math.min(1, part)));
				// One that goes on past a page has left that one behind.
				if (Math.abs(part) >= 1) {
					settle();
				}
				clearTimeout(rest);
				rest = setTimeout(settle, 160);
			},
			{ passive: true, signal },
		);
		scroller.addEventListener("scrollend", settle, { signal });
		// Who swipes leaves what he writes: the keyboard goes, the words stay.
		let from = 0;
		scroller.addEventListener("touchstart", ({ touches: [touch] }) => (from = touch?.clientX ?? 0), {
			passive: true,
			signal,
		});
		scroller.addEventListener(
			"touchmove",
			() => {
				if (Math.abs(scroller.scrollLeft - at.current * pitch()) > 24 && from > 0) {
					from = 0;
					(document.activeElement as HTMLElement | null)?.blur();
				}
			},
			{ passive: true, signal },
		);
		// Turned, a page is as wide as the screen again. For a keyboard that comes or goes nothing is moved: a finger may be at it.
		let wide = scroller.clientWidth;
		const sized = new ResizeObserver(() => {
			if (scroller.clientWidth !== wide) {
				wide = scroller.clientWidth;
				place(at.current);
			}
		});
		sized.observe(scroller);
		return () => {
			heard.abort();
			sized.disconnect();
			clearTimeout(rest);
		};
	}, [follow, onIndex, pitch, place]);
	const from = Math.max(0, index - NEAR);
	return (
		<div className={styles.pager} ref={pager}>
			<div
				className={styles.pages}
				style={{ inlineSize: `calc(${items.length} * (100cqi + ${BETWEEN}px) - ${BETWEEN}px)` }}
			>
				{items.slice(from, index + NEAR + 1).map((item, near) => {
					const n = from + near;
					return (
						<section
							aria-hidden={n === index ? undefined : true}
							aria-label={item.name}
							className={styles.page}
							data-tint={"tint" in item ? item.tint : undefined}
							inert={n !== index}
							key={item.id}
							style={{ insetInlineStart: `calc(${n} * (100cqi + ${BETWEEN}px))` }}
						>
							{Math.abs(n - index) <= 1 ? page(item, n === index) : null}
						</section>
					);
				})}
			</div>
		</div>
	);
}

/** Two fingers that close on a page leave it, as they leave anything near on a map. */
export function usePinchOut(layer: RefObject<HTMLElement | null>, isOpen: boolean, onLeave: () => void): void {
	const leaves = useRef(onLeave);
	useLayoutEffect(() => {
		leaves.current = onLeave;
	});
	useEffect(() => {
		const element = layer.current;
		if (!isOpen || element === null) {
			return;
		}
		const heard = new AbortController();
		const { signal } = heard;
		let from = 0;
		let part = 1;
		const apart = ([a, b]: TouchList) => (a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0);
		element.addEventListener(
			"touchstart",
			({ touches }) => {
				from = touches.length === 2 ? apart(touches) : 0;
				part = 1;
			},
			{ passive: true, signal },
		);
		element.addEventListener(
			"touchmove",
			(event) => {
				if (from === 0 || event.touches.length !== 2) {
					return;
				}
				if (event.cancelable) {
					event.preventDefault();
				}
				part = Math.min(1, apart(event.touches) / from);
				element.style.transform = `scale(${1 - (1 - part) * 0.45})`;
			},
			{ passive: false, signal },
		);
		const end = () => {
			if (from === 0) {
				return;
			}
			from = 0;
			const was = element.style.transform;
			element.style.transform = "";
			if (was !== "") {
				element.animate([{ transform: was }, { transform: "none" }], GROW);
			}
			if (part < LEAVES) {
				leaves.current();
			}
		};
		element.addEventListener("touchend", end, { signal });
		element.addEventListener("touchcancel", end, { signal });
		element.addEventListener("gesturestart", (event) => event.preventDefault(), { passive: false, signal });
		return () => heard.abort();
	}, [layer, isOpen]);
}

/**
 * Grows what is inside out of its card, and back into it; and follows a finger that pulls it down by its name.
 *
 * The page itself begins as small as fits into its card, comes in over that, and grows from there. One transform, which the
 * compositor does: the page is drawn once.
 */
export function useGrowing(
	layer: RefObject<HTMLElement | null>,
	content: RefObject<HTMLElement | null>,
): {
	readonly grow: (from: DOMRectReadOnly | undefined) => void;
	readonly shrink: (to: DOMRectReadOnly | undefined, then: () => void) => void;
	readonly pull: (by: number) => void;
	readonly letGo: (by: number, speed: number) => boolean;
} {
	/** The page as large as fits into `card`, in the middle of it. */
	const as = (card: DOMRectReadOnly | undefined): Keyframe => {
		const { clientWidth: w = 1, clientHeight: h = 1 } = layer.current ?? {};
		const { left, top, width, height } = card ?? new DOMRectReadOnly(w * 0.08, h * 0.08, w * 0.84, h * 0.84);
		const size = Math.min(width / w, height / h);
		return { transform: `translate(${left + (width - w * size) / 2}px, ${top + (height - h * size) / 2}px) scale(${size})` };
	};
	const WHOLE: Keyframe = { transform: "none" };
	return {
		grow: (from) => {
			if (still()) {
				layer.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
				return;
			}
			const counts = pictures("open");
			content.current?.animate([as(from), WHOLE], GROW).finished.then(
				() => counts(),
				() => undefined,
			);
			content.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COMES });
		},
		shrink: (to, then) => {
			const page = content.current;
			if (still() || page === null) {
				then();
				return;
			}
			const counts = pictures("back");
			const fill = "forwards" as const;
			const done = () => {
				counts();
				then();
			};
			page.animate([WHOLE, as(to)], { ...GROW, duration: BACK, fill });
			page
				.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OVER, delay: BACK - OVER, fill })
				.finished.then(done, done);
		},
		pull: (by) => {
			if (layer.current !== null) {
				const part = Math.min(1, Math.max(0, by) / 500);
				layer.current.style.transform = `translateY(${Math.max(0, by) * 0.7}px) scale(${1 - part * 0.12})`;
			}
		},
		letGo: (by, speed) => {
			const element = layer.current;
			if (element !== null) {
				const from = element.style.transform;
				element.style.transform = "";
				// Back to its place, or on its way into the card: it goes on from where the finger left it.
				element.animate([{ transform: from || "none" }, { transform: "none" }], GROW);
			}
			return by > PULLED || speed > 0.5;
		},
	};
}
