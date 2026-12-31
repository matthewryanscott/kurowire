// What the person's inbox says of who asks by Pi's own way, and how that stands on a card whose agent was done before.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Question } from "@earendil-works/pi-roam/v1";
import { askedIn, withAsked } from "../questions/by-pi.ts";
import { QuestionsRequest } from "../questions/kept.ts";
import "./proof.ts";

type Row = Parameters<typeof askedIn>[0][number];
const row = (request: string, session: string, description: string, more: object = {}): Row =>
	({
		request,
		type: Question.name,
		description,
		why: "",
		conversation: { session, key: "1", entry: `${request}-at` },
		...more,
	}) as unknown as Row;
const asked = (request: string) => ({ kind: "request", request, entry: `${request}-at` }) as never;

describe("what is asked by Pi's own way, out of the inbox", () => {
	it("is the newest of each session in a line, with the reason where there is one, and none of ours", () => {
		const asks = askedIn([
			row("r3", "ann", "Which *one*?"),
			row("r2", "ann", "What is it called?"),
			row("r1", "bob", "Admin for an agent", { type: "pi.things.elevation", why: "To tidy up." }),
			row("r0", "cy", "Ours", { type: QuestionsRequest.name }),
			row("r9", "dee", "From nowhere", { conversation: undefined }),
		]);
		assert.deepEqual(
			[...asks].map(([session, { words }]) => [session, words]),
			[
				["ann", "Asks you: Which one?"],
				["bob", "Asks you: Admin for an agent · To tidy up."],
			],
		);
	});
	it("stands after what an agent said last where that is without it, each once and the oldest first", () => {
		const { ann } = Object.fromEntries(
			askedIn([
				// Pi hasn't written this one down yet.
				row("r4", "ann", "And that?", { conversation: { session: "ann", key: "1" } }),
				row("r3", "ann", "Which one?"),
				row("r2", "ann", "What is it called?"),
				row("r1", "ann", "Where?"),
			]),
		);
		const said = { kind: "ended", how: "stopped", why: "" } as const;
		const kept = { rows: [asked("r2"), said], before: false };
		assert.deepEqual(withAsked(kept, ann), { rows: [asked("r2"), said, asked("r1"), asked("r3")], before: false });
		const all = { rows: [asked("r1"), asked("r2"), asked("r3")] };
		assert.equal(withAsked(all, ann), all);
		assert.equal(withAsked(kept, undefined), kept);
	});
});
