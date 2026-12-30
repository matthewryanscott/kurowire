// What one agent came to last, as its card asks the server for it: that starts nobody. Who may read the session gets it, and
// the session's own process tells it. And what one at work says and does just now, which that process has.

import { bool, method, nul, obj, Server, Session, SessionId, union, whileFollowed } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { GLIMPSE } from "../glimpses.ts";
import { kurowirePlugin } from "../plugin.ts";
import { End, SoFar } from "./shape.ts";

export const Ends = kurowirePlugin.remote("end", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	/** `own`: it is the session's own process; `may`: this person may write to the agent, `mayStop`: stop it. */
	admission: obj({ own: bool(), may: bool(), mayStop: bool() }),
	/** `null`: nothing is kept of it. */
	state: { end: union([End, nul()]), may: bool(), mayStop: bool() },
	methods: {
		/** Says what it came to: for the session's own process alone. */
		tell: method(End),
		/** Has it read from the session where nothing is kept, or something older: this starts the session's process, once. */
		read: method(obj({})),
	},
});

/**
 * What an agent at work says and does, anew once a second at most (`at-work.ts`). It is its own process that is asked, so
 * this is held only while the agent works: that runs then anyway. `null`: there is no such conversation.
 */
export const AtWork = kurowirePlugin.remote("at-work", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {
		/** What it does, for a look from afar. */
		glimpse: whileFollowed(union([obj(GLIMPSE), nul()])),
		/** What was said and done so far, for one from near. */
		soFar: whileFollowed(union([SoFar, nul()])),
	},
	ticks: { read: { gives: ["glimpse", "soFar"] } },
});
