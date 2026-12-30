// The looks to draw, by their ids: Pi's own by day and by night, and the themes; without one all that are offered or in the
// making. The loud one only for who asks for it.

import { DRAFTS } from "../../../../themes/drafts.ts";
import { THEMES } from "../../../../themes/list.ts";
import type { Theme } from "../../../../themes/theme.ts";
import { loud } from "./loud.ts";

export interface Look extends Pick<Theme, "id" | "scheme"> {
	/** None: Pi's own. */
	readonly theme?: Theme;
}
const PIS: readonly Look[] = [
	{ id: "pi-dark", scheme: "dark" },
	{ id: "pi-light", scheme: "light" },
];
const lookOf = (theme: Theme): Look => ({ id: theme.id, scheme: theme.scheme, theme });

/** One with a day and a night is drawn as each. */
export function asked(ids: readonly string[]): readonly Look[] {
	const themes = [...THEMES, ...DRAFTS].flatMap(({ day, ...night }) => (day === undefined ? [night] : [night, day]));
	const all = [...PIS, ...themes.map(lookOf)];
	return ids.length === 0 ? all : [...all, lookOf(loud)].filter(({ id }) => ids.includes(id));
}
