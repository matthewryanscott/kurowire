// The page's look on this device: Pi's own, or a theme, on the grid alone or in all of Pi. The page's root carries it, so
// the menus and dialogs, which are drawn outside the grid, wear it too.

import "./kept.ts";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { FORMER, KEYS, type Worn } from "./look-head.ts";
import { THEMES } from "./themes/list.ts";
import { ALL, DARK, PI_SAID, partsOf, sheetOf, THEME, tokensOf } from "./themes/sheet.ts";
import type { Theme } from "./themes/theme.ts";

export type Light = "pi" | Theme["scheme"];

interface Look {
	/** `undefined`: Pi's own. */
	readonly theme: Theme | undefined;
	/** The theme one had last, or the first there is: what the keys go back to. */
	readonly last: Theme | undefined;
	/** Whether all of Pi wears it, or the grid alone. */
	readonly isAll: boolean;
	/** Whether a theme with a day and a night is as Pi is, or held at one of them. */
	readonly light: Light;
}

const listeners = new Set<() => void>();
const root = document.documentElement;

const read = (key: string): string | null => {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
};
const keep = (key: string, value: string): void => {
	try {
		localStorage.setItem(key, value);
	} catch {
		// It holds until the page is loaded again.
	}
};
const forget = (key: string): void => {
	try {
		localStorage.removeItem(key);
	} catch {
		// It wasn't kept either.
	}
};

/** What the switch of one theme kept becomes what the themes keep. */
function takeOver(): void {
	const was = read(FORMER.on);
	if (was !== null && read(KEYS.theme) === null) {
		keep(KEYS.theme, was === "on" ? FORMER.id : "");
		keep(KEYS.last, FORMER.id);
		if (read(FORMER.all) === "off") {
			keep(KEYS.where, "grid");
		}
	}
	for (const key of [FORMER.on, FORMER.all, FORMER.rules]) {
		forget(key);
	}
}
takeOver();

const lightOf = (kept: string | null): Light => (kept === "light" || kept === "dark" ? kept : "pi");
const themeOf = (its: string | null) => THEMES.find(({ id }) => id === its);
let look: Look = {
	theme: themeOf(read(KEYS.theme)),
	last: themeOf(read(KEYS.last)) ?? THEMES[0],
	isAll: read(KEYS.where) !== "grid",
	light: lightOf(read(KEYS.light)),
};

/** What the page wears of `theme`: all of it, or its day or its night where a person holds it at one. */
function heldAt({ theme, light }: Look): Theme | undefined {
	if (theme?.day === undefined || light === "pi") {
		return theme;
	}
	const { day, ...night } = theme;
	return light === "light" ? day : night;
}

const isOurs = (sheet: CSSStyleSheet) => [...sheet.cssRules].some(({ cssText }) => cssText.includes(THEME));
/** Has the page wear `theme` alone, whatever its head or an earlier Kurowire put on; the next page's head has it too. */
function putOn(theme: Theme | undefined): void {
	const others = document.adoptedStyleSheets.filter((each) => !isOurs(each));
	if (theme === undefined) {
		document.adoptedStyleSheets = others;
		root.removeAttribute(THEME);
		return;
	}
	const sheet = new CSSStyleSheet();
	const text = sheetOf(theme);
	sheet.replaceSync(text);
	document.adoptedStyleSheets = [...others, sheet];
	root.setAttribute(THEME, theme.id);
	keep(KEYS.worn, JSON.stringify({ id: theme.id, scheme: schemeOf(theme) ?? null, sheet: text } satisfies Worn));
}

/** What Pi is told that it is while it wears `theme`; `undefined`: the theme goes by what Pi is. */
const schemeOf = (theme: Theme | undefined) => (theme?.day === undefined ? theme?.scheme : undefined);

/**
 * Pi draws some things by its scheme and not by the colours: a terminal, the sign of one at work. So Pi is told the
 * theme's scheme meanwhile. `piHas`: what Pi says itself, given back afterwards.
 */
let piHas: string | null = null;
let held: Theme["scheme"] | undefined;
/** The page's head did so already: what Pi had said is written beside it, unless Pi spoke again since. */
function takeFromHead(): void {
	const said = root.getAttribute(PI_SAID);
	const told = root.getAttribute(DARK);
	root.removeAttribute(PI_SAID);
	if (said !== null && told === schemeOf(heldAt(look))) {
		piHas = said || null;
		held = schemeOf(heldAt(look));
	}
}
takeFromHead();
const setScheme = (scheme: string | null) =>
	scheme === null ? root.removeAttribute(DARK) : root.setAttribute(DARK, scheme);
const device = matchMedia("(prefers-color-scheme: dark)");
/** Whether Pi itself is dark, whatever it is told meanwhile. */
const isPiDark = (): boolean => {
	const says = held === undefined ? root.getAttribute(DARK) : piHas;
	return says === null ? device.matches : says === "dark";
};
const watching = new MutationObserver(() => {
	const now = root.getAttribute(DARK);
	if (held !== undefined && now !== held) {
		piHas = now;
		setScheme(held);
	}
	colourBar();
	// What was written just now is its own.
	watching.takeRecords();
});
function tellPi(scheme: Theme["scheme"] | undefined): void {
	if (held === undefined) {
		piHas = root.getAttribute(DARK);
	}
	// Written though it says so already: a terminal looks at the colours anew then.
	setScheme(scheme ?? (isPiDark() ? "dark" : "light"));
	if (scheme === undefined) {
		setScheme(piHas);
	}
	held = scheme;
}

/** The browser's bar in the colour of the page, before Pi's own. */
function colourBar(): void {
	document.head.querySelector("meta[data-kurowire-bar]")?.remove();
	const theme = heldAt(look);
	if (theme !== undefined && root.hasAttribute(ALL)) {
		const bar = document.createElement("meta");
		bar.name = "theme-color";
		bar.content = inPi(theme).grounds.ground;
		bar.dataset.kurowireBar = "";
		document.head.prepend(bar);
	}
}
device.addEventListener("change", colourBar);

/** `theme` as it is now: its day where it goes by Pi, and Pi is light. */
const inPi = (theme: Theme): Theme => (theme.day !== undefined && !isPiDark() ? theme.day : theme);

function show(now: Look): void {
	const theme = heldAt(now);
	const everywhere = now.isAll ? theme : undefined;
	putOn(theme);
	watching.disconnect();
	// Where all of it was as Pi has it, and stays so, nothing is written.
	if (everywhere !== undefined || root.hasAttribute(ALL)) {
		root.toggleAttribute(ALL, everywhere !== undefined);
		tellPi(schemeOf(everywhere));
	}
	if (everywhere !== undefined) {
		watching.observe(root, { attributeFilter: [DARK] });
	}
	colourBar();
}
function change(next: Partial<Look>): void {
	look = { ...look, ...next };
	show(look);
	for (const listener of [...listeners]) {
		listener();
	}
}

/** Puts on a theme, or takes it off for Pi's own look. */
export function setTheme(theme: Theme | undefined): void {
	keep(KEYS.theme, theme?.id ?? "");
	if (theme === undefined) {
		forget(KEYS.worn);
	} else {
		keep(KEYS.last, theme.id);
	}
	change(theme === undefined ? { theme } : { theme, last: theme });
}
/** From Pi's own look to the theme one had last, and back. */
export const flipTheme = (): void => setTheme(look.theme === undefined ? look.last : undefined);
export function setAll(isAll: boolean): void {
	keep(KEYS.where, isAll ? "all" : "grid");
	change({ isAll });
}
export function setLight(light: Light): void {
	keep(KEYS.light, light);
	change({ light });
}

/** Has every page wear the theme, a grid open or not. It takes it off again as Kurowire goes. */
export function LookHold(): null {
	useLayoutEffect(() => {
		show(look);
		return () => show({ ...look, theme: undefined });
	}, []);
	return null;
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};
export const useLook = (): Look => useSyncExternalStore(subscribe, () => look);

/** What a piece of the page needs to look as in `theme`, whatever it stands in: its variables. */
export function wornBy(theme: Theme | undefined): Readonly<Record<string, string>> {
	if (theme !== undefined) {
		const now = inPi(heldAt({ ...look, theme }) ?? theme);
		return { colorScheme: now.scheme, ...tokensOf(now), ...partsOf(now) };
	}
	const [any] = THEMES;
	if (any === undefined) {
		return {};
	}
	const none = Object.fromEntries(Object.keys(partsOf(any)).map((name) => [name, "initial"]));
	return { ...none, ...piOwn(Object.keys(tokensOf(any))) };
}

/** Pi's own values for `names`, as the root has them without a theme. */
function piOwn(names: readonly string[]): Readonly<Record<string, string>> {
	const covers = root.hasAttribute(ALL);
	const told = root.getAttribute(DARK);
	if (covers) {
		root.removeAttribute(ALL);
		setScheme(held === undefined ? told : piHas);
	}
	const has = getComputedStyle(root);
	const own = Object.fromEntries(names.map((name) => [name, has.getPropertyValue(name).trim()]));
	const worn = { ...own, colorScheme: has.colorScheme };
	if (covers) {
		root.toggleAttribute(ALL, true);
		setScheme(told);
		watching.takeRecords();
	}
	return worn;
}
