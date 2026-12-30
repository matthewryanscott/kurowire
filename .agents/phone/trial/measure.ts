// What the trial notes of the phone it runs on: sizes, what the keyboard does to the page and when, and how long its pictures
// took. It goes to the Mac the trial comes from (`measured.ts` reads it there). Numbers and names of parts: nothing one writes
// is in it. `?quiet` turns it off.

import { asked } from "./asked.ts";

const isQuiet = asked.has("quiet");
/** In a page of its own, or in a frame: of Radius's page as it is, or as it would be if it told of the keyboard. */
export const form = asked.has("told") ? "told" : asked.has("shared") ? "radius" : "alone";
/** This visit, so that what belongs together is found again. */
const visit = Math.random().toString(36).slice(2, 8);
const waiting: object[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

/** Everything measured in this visit, for the page that shows it. */
export const measured: { readonly what: string; readonly at: number; readonly [more: string]: unknown }[] = [];

Object.assign(globalThis, { measured });

function send(): void {
	clearTimeout(timer);
	timer = undefined;
	const said = waiting.splice(0);
	if (said.length > 0) {
		void fetch("measured", { method: "POST", body: JSON.stringify({ visit, form, said }), keepalive: true }).catch(
			() => undefined,
		);
	}
}
export function note(what: string, more: Readonly<Record<string, unknown>>): void {
	const one = { what, at: Math.round(performance.now()), ...more };
	measured.push(one);
	if (measured.length > 2000) {
		measured.shift();
	}
	if (isQuiet) {
		return;
	}
	waiting.push(one);
	timer ??= setTimeout(send, 1500);
}
// The phone gives a page no time once it is put away.
addEventListener("visibilitychange", () => document.visibilityState === "hidden" && send());

/** Counts how long each picture takes while something moves; answers what to call at its end. */
export function pictures(what: string): (more?: Readonly<Record<string, unknown>>) => void {
	const gaps: number[] = [];
	let last = performance.now();
	const began = last;
	let frame = requestAnimationFrame(function step(now) {
		gaps.push(now - last);
		last = now;
		frame = requestAnimationFrame(step);
	});
	return (more = {}) => {
		cancelAnimationFrame(frame);
		// The first one is from the press to the next picture.
		const all = gaps.slice(1).toSorted((a, b) => a - b);
		if (all.length > 3) {
			note("moved", {
				of: what,
				ms: Math.round(last - began),
				pictures: all.length,
				first: Math.round(gaps[0] ?? 0),
				middle: Math.round((all[all.length >> 1] ?? 0) * 10) / 10,
				slowest: Math.round(all.at(-1) ?? 0),
				late: all.filter((gap) => gap > 25).length,
				...more,
			});
		}
	};
}

const whole = (value: number | undefined) => (value === undefined ? undefined : Math.round(value));
/** The page around this one, where it is ours too: in the trial it is, in Radius's page nobody could ask it. */
const around = ((): { readonly page: Window; readonly frame: Element } | undefined => {
	try {
		const frame = window.frameElement;
		return parent === window || frame === null ? undefined : { page: parent, frame };
	} catch {
		return undefined;
	}
})();
const viewOf = (page: Window) => ({
	inner: page.innerHeight,
	view: whole(page.visualViewport?.height),
	top: whole(page.visualViewport?.offsetTop),
	pageTop: whole(page.visualViewport?.pageTop),
	scroll: whole(page.scrollY),
});
/**
 * How much room there is. `foot`: where the box ends, in this page. `over`: how far that is over the end of what one sees, so
 * over the keyboard; less than nothing, and it is covered. `gone`: how much of the page is out of sight above.
 */
function room(field: Element | null): Readonly<Record<string, unknown>> {
	const foot = (field?.closest("[data-composer-field]") ?? field)?.getBoundingClientRect().bottom ?? Number.NaN;
	const outer = around?.page ?? window;
	const down = around?.frame.getBoundingClientRect().top ?? 0;
	const view = outer.visualViewport;
	const [seenFrom, seenTo] = [view?.offsetTop ?? 0, (view?.offsetTop ?? 0) + (view?.height ?? 0)];
	return {
		...viewOf(window),
		...(around === undefined ? {} : { around: viewOf(around.page), frame: whole(down) }),
		foot: whole(foot),
		over: whole(seenTo - down - foot),
		gone: whole(seenFrom - down),
	};
}
/** Notes for a while, picture by picture, how much room there is; only what has changed. */
let watching = 0;
export function watch(why: "focus" | "blur", field: Element | null): void {
	const began = performance.now();
	watching += 1;
	const own = watching;
	let last = "";
	const step = () => {
		const now = room(field);
		const said = JSON.stringify(now);
		if (said !== last) {
			last = said;
			note("room", { why, after: Math.round(performance.now() - began), ...now });
		}
		if (own === watching && performance.now() - began < 2500) {
			requestAnimationFrame(step);
		}
	};
	step();
}
/** Who told of it, and when: this page, or the one around it. */
let focused = 0;
for (const [who, page] of [["here", window], ...(around === undefined ? [] : [["around", around.page] as const])] as const) {
	const tell = (what: string) => () => {
		if (focused > 0 && performance.now() - focused < 3000) {
			note("told", { who, by: what, after: Math.round(performance.now() - focused), ...viewOf(page) });
		}
	};
	page.addEventListener("resize", tell("resize"));
	page.visualViewport?.addEventListener("resize", tell("view resize"));
	page.visualViewport?.addEventListener("scroll", tell("view scroll"));
}
/** How many fingers are noted in a visit: enough to see a rule in them. */
let fingers = 40;
/**
 * How high a finger came down, for this page and for the screen: whether a page in a frame could tell from it that the phone
 * has moved it.
 */
export function noteTouch(touch: Touch): void {
	if (around !== undefined && fingers > 0) {
		fingers -= 1;
		note("touch", { client: whole(touch.clientY), screen: whole(touch.screenY) });
	}
}
/** The way back came from the phone. `isSeen`: it says that it has shown it already. */
export const noteBack = (isSeen: boolean): void => note("back", { isSeen });
export function noteFocus(kind: string, field: Element, more: Readonly<Record<string, unknown>>): void {
	focused = performance.now();
	note("focus", { kind, letters: getComputedStyle(field).fontSize, ...more });
	watch("focus", field);
}
export function noteBlur(kind: string): void {
	focused = performance.now();
	note("blur", { kind });
	watch("blur", null);
}

export function noteDevice(): void {
	const probe = document.createElement("div");
	probe.style.cssText =
		"position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)";
	document.body.append(probe);
	const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(probe);
	probe.remove();
	note("device", {
		agent: navigator.userAgent,
		inner: [innerWidth, innerHeight],
		outer: [outerWidth, outerHeight],
		screen: [screen.width, screen.height],
		view: [whole(visualViewport?.width), whole(visualViewport?.height)],
		ratio: devicePixelRatio,
		safe: [paddingTop, paddingRight, paddingBottom, paddingLeft],
		framed: parent !== window,
		installed: matchMedia("(display-mode: standalone)").matches,
		touch: matchMedia("(pointer: coarse)").matches,
		still: matchMedia("(prefers-reduced-motion: reduce)").matches,
		anchors: CSS.supports("overflow-anchor", "auto"),
	});
}
