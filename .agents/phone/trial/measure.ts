// What the trial notes of the phone it runs on: sizes, when the keyboard came, and how long its pictures took. It goes to the
// Mac the trial comes from, and nothing one writes is in it. `?quiet` turns it off.

const isQuiet = new URLSearchParams(location.search).has("quiet");
const waiting: object[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

/** Everything measured in this visit, for the page that shows it. */
export const measured: { readonly what: string; readonly at: number; readonly [more: string]: unknown }[] = [];

Object.assign(globalThis, { measured });

export function note(what: string, more: Readonly<Record<string, unknown>>): void {
	const one = { what, at: Math.round(performance.now()), ...more };
	measured.push(one);
	if (measured.length > 400) {
		measured.shift();
	}
	if (isQuiet) {
		return;
	}
	waiting.push(one);
	timer ??= setTimeout(() => {
		timer = undefined;
		const all = waiting.splice(0);
		void fetch("measured", { method: "POST", body: JSON.stringify(all), keepalive: true }).catch(() => undefined);
	}, 1500);
}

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
		screen: [screen.width, screen.height],
		view: [Math.round(visualViewport?.width ?? 0), Math.round(visualViewport?.height ?? 0)],
		ratio: devicePixelRatio,
		safe: [paddingTop, paddingRight, paddingBottom, paddingLeft],
		framed: parent !== window,
		installed: matchMedia("(display-mode: standalone)").matches,
		touch: matchMedia("(pointer: coarse)").matches,
		still: matchMedia("(prefers-reduced-motion: reduce)").matches,
		anchors: CSS.supports("overflow-anchor", "auto"),
	});
}
