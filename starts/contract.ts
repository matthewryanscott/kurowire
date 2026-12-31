// What a note begins with, told by the server as its text changes: a card seen from afar says that, and no page has to load all
// of a text to show the first lines of it.

import { nul, obj, Server, str, ThingId, union, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "../plugin.ts";

export const NoteStart = kurowirePlugin.remote("note-start", {
	version: 1,
	/** `workspace`: where whoever asks has it. */
	params: { workspace: WorkspaceId, thing: ThingId },
	hostAddress: () => Server(),
	admission: obj({}),
	/** `""`: nothing is written in it. `null`: it isn't known yet. */
	state: { words: union([str(), nul()]) },
});
