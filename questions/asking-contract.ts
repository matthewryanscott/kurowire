// What an agent asks, for the people who read its session: the open questions, what each has filled in, and their answer.
// It hangs on the session and not on the grid, as its conversation does: one answers on the card, in the agent opened
// large, in its session and in Pi's Inbox.

import { arr, bool, method, nul, obj, Server, SessionId, union } from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "../plugin.ts";
import { Asked, AskedId, Draft, Reply } from "./kept.ts";

export const Asking = kurowirePlugin.remote("asking", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	/** Whether this person may answer. */
	admission: obj({ may: bool() }),
	/** `closed`: those that ended without an answer. */
	state: { open: arr(Asked), closed: arr(Asked), drafts: arr(Draft), may: bool() },
	methods: {
		/** Sends an answer; `reply` `null`: skips what is open. */
		answer: method(obj({ id: AskedId, reply: union([Reply, nul()]) })),
		/** Puts away that one was closed: it was seen. */
		see: method(obj({ id: AskedId })),
		/** Keeps what one has filled in, for one's other windows and devices. */
		keep: method(obj({ id: AskedId, reply: Reply })),
	},
});
