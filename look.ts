// The page's look on this device: Pi's own theme, or the neon one, on the grid alone or in all of Pi. The page's root
// carries it, so the menus and dialogs, which are drawn outside the grid, wear it too.

import { useLayoutEffect, useSyncExternalStore } from "react";
import { ALL, DARK, KEYS, NEON } from "./look-head.ts";

const listeners = new Set<() => void>();
const root = document.documentElement;

const read = (key: string): boolean => {
	try {
		return localStorage.getItem(key) === "on";
	} catch {
		return false;
	}
};
const keep = (key: string, value: string): void => {
	try {
		localStorage.setItem(key, value);
	} catch {
		// It holds until the page is loaded again.
	}
};
let neon = read(KEYS.neon);
let all = read(KEYS.all);

/** The rules that colour all of Pi, from the neon stylesheet, among `sheets`. */
const rulesIn = (sheets: Iterable<CSSStyleSheet>): readonly CSSRule[] =>
	[...sheets].flatMap((sheet) => [...sheet.cssRules].filter(({ cssText }) => cssText.includes(ALL)));

/** Keeps those rules for the next page, which wears them before its stylesheets are there (`look-head.ts`). */
function keepRules(): void {
	const rules = rulesIn(document.styleSheets);
	if (rules.length === 0) {
		return;
	}
	keep(KEYS.rules, rules.map(({ cssText }) => cssText).join("\n"));
	// The stylesheet itself is here now.
	document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => rulesIn([sheet]).length === 0);
}

/**
 * Pi draws some things by its scheme and not by the colours: a terminal, the sign of one at work. Neon is a dark one, so
 * Pi is told that it is dark meanwhile. `piHas`: what Pi says itself, given back afterwards.
 */
let piHas: string | null = null;
const holding = new MutationObserver(() => hold());
function hold(): void {
	const now = root.getAttribute(DARK);
	if (now !== "dark") {
		piHas = now;
		root.setAttribute(DARK, "dark");
	}
	// What was written just now is its own.
	holding.takeRecords();
}
let isHeld = false;
function tellPi(isDark: boolean): void {
	if (isDark && !isHeld) {
		piHas = root.getAttribute(DARK);
		// Written though it says so already: a terminal looks at the colours anew then.
		root.setAttribute(DARK, "dark");
		holding.observe(root, { attributeFilter: [DARK] });
	} else if (isHeld && !isDark) {
		holding.disconnect();
		if (piHas === null) {
			root.removeAttribute(DARK);
		} else {
			root.setAttribute(DARK, piHas);
		}
	}
	isHeld = isDark;
}

/** The browser's bar in the colour of the page, before Pi's own. */
function colourBar(isOn: boolean): void {
	document.head.querySelector("meta[data-kurowire-bar]")?.remove();
	if (isOn) {
		const bar = document.createElement("meta");
		bar.name = "theme-color";
		bar.content = getComputedStyle(root).getPropertyValue("--semantic-color-background-canvas").trim();
		bar.dataset.kurowireBar = "";
		document.head.prepend(bar);
	}
}

function show(): void {
	root.toggleAttribute(NEON, neon);
	root.toggleAttribute(ALL, neon && all);
	tellPi(neon && all);
	colourBar(neon && all);
}
function changed(): void {
	show();
	for (const listener of [...listeners]) {
		listener();
	}
}

export function setNeon(on: boolean): void {
	neon = on;
	keep(KEYS.neon, on ? "on" : "off");
	changed();
}
export function setNeonAll(on: boolean): void {
	all = on;
	keep(KEYS.all, on ? "on" : "off");
	keepRules();
	changed();
}

/** Has every page of Pi wear neon where the person wants that, a grid open or not. It takes it off again as Kurowire goes. */
export function NeonHold(): null {
	useLayoutEffect(wear, []);
	return null;
}
function wear(): () => void {
	if (neon && all) {
		show();
		keepRules();
	}
	return () => {
		tellPi(false);
		colourBar(false);
		root.removeAttribute(NEON);
		root.removeAttribute(ALL);
	};
}

const subscribe = (listener: () => void) => {
	if (listeners.size === 0) {
		show();
	}
	listeners.add(listener);
	return () => listeners.delete(listener);
};

export const useNeon = (): boolean => useSyncExternalStore(subscribe, () => neon);
export const useNeonAll = (): boolean => useSyncExternalStore(subscribe, () => all);
