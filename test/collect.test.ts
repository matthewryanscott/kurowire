import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { collector, type Outcome, type Visit } from "../site/collect.ts";
import "./proof.ts";

const visit: Visit = { body: '{"type":"event"}', address: "192.0.2.1", browser: "Browser" };

/** An Umami that answers with these, one after the other, and then stores. */
function umami(...answers: Outcome[]) {
	const [asked, said]: [Visit[], string[]] = [[], []];
	const deliver = (one: Visit) => {
		asked.push(one);
		return Promise.resolve(answers.shift() ?? "stored");
	};
	return { asked, said, deliver, say: (what: string) => said.push(what) };
}

describe("visits to the website", () => {
	it("a visit during an outage arrives later, once, as it was", async () => {
		const { asked, said, deliver, say } = umami("unreachable", "unreachable");
		assert.equal(collector(deliver, say, [1, 1, 1, 1])(visit), true);
		await wait(60);
		assert.deepEqual(asked, [visit, visit, visit]);
		assert.deepEqual(said, []);
	});

	it("a visit that is refused is not sent again", async () => {
		const { asked, said, deliver, say } = umami("refused");
		collector(deliver, say, [1, 1])(visit);
		await wait(40);
		assert.equal(asked.length, 1);
		assert.deepEqual(said, ["a visit was lost: refused"]);
	});

	it("a long outage ends the tries, and there is room again", async () => {
		const { asked, said, deliver, say } = umami("unreachable", "unreachable", "unreachable");
		const take = collector(deliver, say, [20], 1);
		assert.equal(take(visit), true);
		assert.equal(take(visit), false);
		await wait(80);
		assert.equal(asked.length, 2);
		assert.deepEqual(said, ["a visit was lost: too many are waiting", "a visit was lost: unreachable"]);
		assert.equal(take(visit), true);
		await wait(60);
	});
});
