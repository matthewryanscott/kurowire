// A theme on a test's page without the settings, one that nobody is offered yet too.
import { ALL, sheetOf, THEME } from "../themes/sheet.ts";
import type { Theme } from "../themes/theme.ts";

const js = JSON.stringify;

/** What has a page wear `theme`, on the grid or in `all` of Pi; without one it is as Pi is, light or dark as `scheme` says. */
export const wears = (
	theme: Theme | undefined,
	all = false,
	scheme: Theme["scheme"] = theme?.scheme ?? "light",
): string => `(() => {
	const root = document.documentElement;
	document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== window.testSheet);
	window.testSheet = new CSSStyleSheet();
	window.testSheet.replaceSync(${js(theme === undefined ? "" : sheetOf(theme))});
	document.adoptedStyleSheets = [...document.adoptedStyleSheets, window.testSheet];
	root.toggleAttribute(${js(THEME)}, ${theme !== undefined});
	root.toggleAttribute(${js(ALL)}, ${theme !== undefined && all});
	root.setAttribute("data-color-scheme", ${js(scheme)});
})()`;
