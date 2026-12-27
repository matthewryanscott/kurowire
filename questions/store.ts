// What Pi keeps nothing of when an agent asks (`kept.ts`). It belongs to the agent's session, on whichever grid that is. An answer is
// written down here before it is said to the agent, so none is lost, and what a person has filled in is kept for them.

import {
	and,
	bool,
	EpochMs,
	eq,
	gte,
	int,
	json,
	method,
	nul,
	obj,
	PersonId,
	queries,
	query,
	SessionId,
	type Static,
	str,
	ThingId,
	union,
} from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "../plugin.ts";
import type { PluginHost, Root } from "../root.ts";
import { Asked, AskedId, answeredBy, Draft, Matter, Reply, replyText, type Sending, skipText } from "./kept.ts";

/** `live`: something of it is open, or an answer to it isn't with the agent yet. */
const Table = kurowirePlugin.table("asked", {
	version: 1,
	columns: {
		id: AskedId,
		grid: ThingId,
		session: SessionId,
		live: bool(),
		at: EpochMs,
		asked: json(Asked, { version: 1 }),
	},
	key: ["id"],
	indexes: { by_live: ["live", "at"], by_session: ["session", "at"], by_grid: ["grid", "live", "at"] },
});
const Drafts = kurowirePlugin.table("asked-drafts", {
	version: 1,
	columns: { id: AskedId, person: PersonId, session: SessionId, reply: json(Reply, { version: 1 }) },
	key: ["id", "person"],
	indexes: { by_person: ["person", "session"] },
});

/** Whoever answers, and what; `reply` `null`: they skip what is open. `matter`: as Pi has it, for the words. */
const Answering = obj({
	id: AskedId,
	person: PersonId,
	name: str(),
	at: EpochMs,
	reply: union([Reply, nul()]),
	matter: union([Matter, nul()]),
});

export const AskedStore = kurowirePlugin.local("asked", {
	version: 1,
	params: {},
	members: {
		asked: queries(Asked, {
			live: obj({}),
			of: obj({ session: SessionId, live: bool() }),
			on: obj({ grid: ThingId, live: bool() }),
			since: obj({ session: SessionId, at: EpochMs }),
		}),
		drafts: queries(Draft, { of: obj({ person: PersonId, session: SessionId }) }),
		/** Writes down what is asked, once. */
		put: method(Asked),
		/** Takes an answer to what is open still; what is kept then, `null`: nothing it answers is open any more. */
		answer: method(Answering, union([Asked, nul()])),
		/** Notes that the agent has answer `sending`. */
		delivered: method(obj({ id: AskedId, sending: int() })),
		/** Keeps what `person` has filled in. */
		draft: method(obj({ id: AskedId, person: PersonId, reply: Reply })),
	},
});

const isLive = ({ left, sendings }: Asked) => left.length > 0 || sendings.some(({ delivered }) => !delivered);
const rowOf = (asked: Asked) => {
	const { id, grid, session, at } = asked;
	return { id, grid, session, at, live: isLive(asked), asked };
};

const BY = {
	live: (_none: Record<never, never>) =>
		query(Table)
			.where((row) => eq(row.live, true))
			.orderBy((row) => row.at, "asc"),
	of: ({ session, live }: { session: SessionId; live: boolean }) =>
		query(Table)
			.where((row) => and(eq(row.session, session), eq(row.live, live)))
			.orderBy((row) => row.at, "asc"),
	on: ({ grid, live }: { grid: ThingId; live: boolean }) =>
		query(Table)
			.where((row) => and(eq(row.grid, grid), eq(row.live, live)))
			.orderBy((row) => row.at, "asc"),
	since: ({ session, at }: { session: SessionId; at: EpochMs }) =>
		query(Table)
			.where((row) => and(eq(row.session, session), gte(row.at, at)))
			.orderBy((row) => row.at, "asc"),
};

/** `asked` with what `by` says to it; `undefined`: nothing of that is open. */
function withAnswer(asked: Asked, { person, name, at, reply, matter }: Static<typeof Answering>): Asked | undefined {
	const said = reply === null ? asked.left : answeredBy(reply, asked.left);
	if (said.length === 0) {
		return undefined;
	}
	const left = asked.left.filter((each) => !said.includes(each));
	// Only what it answers: somebody else may have answered the rest while this one wrote.
	const own = reply && { ...reply, each: reply.each.map((one, n) => (said.includes(n) ? one : NOTHING)) };
	const text = own === null || matter === null ? skipText(asked.about, matter, said) : replyText(matter, own, left);
	const sending: Sending = { at, by: person, name, text, delivered: false };
	return { ...asked, left, sendings: [...asked.sendings, sending] };
}
const NOTHING = { picks: [], words: "" };

export function serveAsked(host: PluginHost): void {
	host.serve(AskedStore, (_params, self) => {
		const table = self.table(Table);
		const drafts = self.table(Drafts);
		return {
			asked: self.queries(table, { map: ({ asked }) => asked, reads: ["asked"] }, BY),
			drafts: self.queries(
				drafts,
				{ map: ({ id, reply }) => ({ id, reply }), reads: ["id", "reply"] },
				{
					of: ({ person, session }: { person: PersonId; session: SessionId }) =>
						query(Drafts).where((row) => and(eq(row.person, person), eq(row.session, session))),
				},
			),
			put: (asked, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(table, { id: asked.id })) === undefined) {
						tx.put(table, rowOf(asked));
					}
					return null;
				}, ctx),
			answer: (answering, ctx) =>
				self.tx(async (tx) => {
					const { id, person } = answering;
					const row = await tx.get(table, { id });
					const next = row && withAnswer(row.asked, answering);
					if (next === undefined) {
						return null;
					}
					tx.put(table, rowOf(next));
					tx.delete(drafts, { id, person });
					return next;
				}, ctx),
			delivered: ({ id, sending }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(table, { id });
					if (row !== undefined) {
						const sendings = row.asked.sendings.map((one, n) =>
							n === sending ? { ...one, delivered: true, text: "" } : one,
						);
						tx.put(table, rowOf({ ...row.asked, sendings }));
					}
					return null;
				}, ctx),
			draft: ({ id, person, reply }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(table, { id });
					// What was typed last may come after it was sent.
					if (row !== undefined && row.asked.left.length > 0) {
						tx.put(drafts, { id, person, session: row.session, reply });
					}
					return null;
				}, ctx),
		};
	});
}

/** The most matters read at once. */
export const ASKED_MAX = 500;

/** What session `session` asked since `at`. */
export async function askedSince(session: SessionId, at: EpochMs, root: Root): Promise<readonly Asked[]> {
	const { asked } = await root.get(AskedStore, {});
	return (await asked.since.page({ session, at }, ASKED_MAX, root)).items;
}
