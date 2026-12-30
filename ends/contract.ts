// What one agent came to last, as its card asks the server for it: that starts nobody. Who may read the session gets it, and
// the session's own process tells it.

import { bool, method, nul, obj, Server, SessionId, union } from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "../plugin.ts";
import { End } from "./shape.ts";

export const Ends = kurowirePlugin.remote("end", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	/** `own`: it is the session's own process; `may`: this person may write to the agent. */
	admission: obj({ own: bool(), may: bool() }),
	/** `null`: nothing is kept of it. */
	state: { end: union([End, nul()]), may: bool() },
	methods: {
		/** Says what it came to: for the session's own process alone. */
		tell: method(End),
		/** Has it read from the session where nothing is kept, or something older: this starts the session's process, once. */
		read: method(obj({})),
	},
});
