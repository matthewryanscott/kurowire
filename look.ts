// The page's look on this device: Pi's own, or a theme, on the grid alone or in all of Pi. The page's root carries it, so
// the menus and dialogs, which are drawn outside the grid, wear it too.

import "./kept.ts";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { DARK, FORMER, KEYS, type Worn } from "./look-head.ts";
import { THEMES } from "./themes/list.ts";
import { ALL, partsOf, sheetOf, THEME, tokensOf } from "./themes/sheet.ts";
import type { Theme } from "./themes/theme.ts";

interface Look {
	/** `undefined`: Pi's own. */
	readonly theme: Theme | undefined;
	/** The theme one had last, or the first there is: what the keys go back to. */
	readonly last: Theme | undefined;
	/** Whether a theme is for all of Pi. */
	readonly isAll: boolean;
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
		keep(KEYS.all, read(FORMER.all) ?? "off");
	}
	for (const key of [FORMER.on, FORMER.all, FORMER.rules]) {
		forget(key);
	}
}
takeOver();

const themeOf = (its: string | null) => THEMES.find(({ id }) => id === its);
let look: Look = {
	theme: themeOf(read(KEYS.theme)),
	last: themeOf(read(KEYS.last)) ?? THEMES[0],
	isAll: read(KEYS.all) === "on",
};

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
	keep(KEYS.worn, JSON.stringify({ id: theme.id, scheme: theme.scheme, sheet: text } satisfies Worn));
}

/**
 * Pi draws some things by its scheme and not by the colours: a terminal, the sign of one at work. So Pi is told the
 * theme's scheme meanwhile. `piHas`: what Pi says itself, given back afterwards.
 */
let piHas: string | null = null;
let held: Theme["scheme"] | undefined;
const setScheme = (scheme: string | null) =>
	scheme === null ? root.removeAttribute(DARK) : root.setAttribute(DARK, scheme);
const holding = new MutationObserver(() => {
	const now = root.getAttribute(DARK);
	if (held !== undefined && now !== held) {
		piHas = now;
		setScheme(held);
	}
	// What was written just now is its own.
	holding.takeRecords();
});
function tellPi(scheme: Theme["scheme"] | undefined): void {
	if (held === undefined && scheme !== undefined) {
		piHas = root.getAttribute(DARK);
		holding.observe(root, { attributeFilter: [DARK] });
	}
	if (scheme !== undefined) {
		// Written though it says so already: a terminal looks at the colours anew then.
		setScheme(scheme);
		holding.takeRecords();
	} else if (held !== undefined) {
		holding.disconnect();
		setScheme(piHas);
	}
	held = scheme;
}

/** The browser's bar in the colour of the page, before Pi's own. */
function colourBar(theme: Theme | undefined): void {
	document.head.querySelector("meta[data-kurowire-bar]")?.remove();
	if (theme !== undefined) {
		const bar = document.createElement("meta");
		bar.name = "theme-color";
		bar.content = theme.grounds.ground;
		bar.dataset.kurowireBar = "";
		document.head.prepend(bar);
	}
}

function show({ theme, isAll }: Look): void {
	const everywhere = isAll ? theme : undefined;
	putOn(theme);
	// `questions/` doesn't read the theme's variables yet.
	root.toggleAttribute(FORMER.mark, theme?.id === FORMER.id);
	root.toggleAttribute(ALL, everywhere !== undefined);
	tellPi(everywhere?.scheme);
	colourBar(everywhere);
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
	keep(KEYS.all, isAll ? "on" : "off");
	change({ isAll });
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
		return { colorScheme: theme.scheme, ...tokensOf(theme), ...partsOf(theme) };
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
	const { theme, isAll } = look;
	const covers = theme !== undefined && isAll;
	if (covers) {
		root.removeAttribute(ALL);
		setScheme(piHas);
	}
	const has = getComputedStyle(root);
	const own = Object.fromEntries(names.map((name) => [name, has.getPropertyValue(name).trim()]));
	const worn = { ...own, colorScheme: has.colorScheme };
	if (covers) {
		root.toggleAttribute(ALL, true);
		setScheme(theme.scheme);
		holding.takeRecords();
	}
	return worn;
}
