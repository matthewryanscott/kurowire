// The grid's commands, each with keys a person may change in Pi's own keys editor. The grid implements them while it
// is shown, so the plain letters do nothing anywhere else, nor while someone writes.

import type { Command } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { kurowirePlugin } from "./plugin.ts";

type Key = Parameters<typeof messages.message>[0];
/** A command with no args: Pi takes it as it is where it takes any. */
type Plain = Omit<Command, "args">;
const command = (short: string, title: Key, keys: readonly string[] = [], more: Partial<Plain> = {}): Plain => ({
	id: kurowirePlugin.id(short),
	title: messages.message(title),
	searchTerms: [messages.message("kurowire")],
	keys,
	...more,
});
const REPEATS = { repeats: true } as const;

export const COMMANDS = {
	addAgent: command("add-agent", "addAgent", ["a"]),
	addNote: command("add-note", "addNote", ["n"]),
	openSector: command("open-sector", "openSector", ["t"]),
	protocols: command("protocols", "protocols", ["b"]),
	roles: command("roles", "roles"),
	daemons: command("daemons", "daemons"),
	activity: command("activity", "activity", ["i"]),
	findAgent: command("find-agent", "findAgent", ["/"]),
	select: command("select", "select", ["v"]),
	hand: command("hand", "hand", ["h"]),
	link: command("link", "linkTool", ["l"]),
	cell: command("cell", "cell", ["mod+g"]),
	ungroup: command("ungroup", "ungroup", ["mod+shift+g"]),
	undo: command("undo", "undo", ["mod+z"]),
	redo: command("redo", "redo", ["mod+shift+z", "mod+y"]),
	selectAll: command("select-all", "selectAll", ["mod+a"]),
	clear: command("clear", "clear", ["escape"]),
	remove: command("remove", "remove", ["backspace", "delete"]),
	focus: command("focus", "focus", ["f"]),
	write: command("write", "write", ["enter"]),
	fit: command("fit", "fit", ["shift+1"]),
	fitSelection: command("fit-selection", "fitSelection", ["shift+2"]),
	zoomIn: command("zoom-in", "zoomIn", ["mod+=", "="], REPEATS),
	zoomOut: command("zoom-out", "zoomOut", ["mod+-", "-"], REPEATS),
	zoomReset: command("zoom-reset", "zoomReset", ["mod+0", "0"]),
	viewBack: command("view-back", "viewBack", ["shift+b"]),
	tidy: command("tidy", "tidy", ["shift+t"]),
	nextWaiting: command("next-waiting", "nextWaiting", ["."]),
	nextSector: command("next-sector", "nextSector", ["]"]),
	previousSector: command("previous-sector", "previousSector", ["["]),
	nudgeLeft: command("nudge-left", "nudgeLeft", ["left"], REPEATS),
	nudgeRight: command("nudge-right", "nudgeRight", ["right"], REPEATS),
	nudgeUp: command("nudge-up", "nudgeUp", ["up"], REPEATS),
	nudgeDown: command("nudge-down", "nudgeDown", ["down"], REPEATS),
	collapse: command("collapse", "collapse", ["c"]),
	collapseAll: command("collapse-all", "collapseAll", ["shift+c"]),
	freeze: command("freeze", "freeze"),
	theme: command("theme", "theme"),
	// Under its former name: a person may have given it other keys.
	lastTheme: command("neon", "lastTheme", ["shift+n"]),
} satisfies Record<string, Plain>;
