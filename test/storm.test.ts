// Whoever gave a task gets its own answer, once, whatever goes on. Two rounds here; many by `verify storm`.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { kurowireServer, world } from "./kit.ts";
import "./proof.ts";
import { type Act, planned, storm } from "./storm.ts";

describe("tasks by the dozen", () => {
	let provider: string;
	let server: Awaited<ReturnType<typeof kurowireServer>>;
	before(async () => {
		provider = await planned();
		server = await kurowireServer({ provider });
	});
	after(async () => {
		await server?.close();
		await rm(provider, { recursive: true, force: true });
	});
	const round = async (seed: number, acts: readonly Act[]) => {
		const w = await world(server.t);
		try {
			const { tasks, wrong } = await storm(w, seed, acts);
			assert.ok(tasks > 4, `only ${tasks} went round`);
			assert.deepEqual(wrong, []);
		} finally {
			await w.close();
		}
	};

	it("come back each with its own answer, once, however they pile up and are given on", () => round(1, []));
	it("do so while one is taken back, one is stopped, the grid is frozen, and others have a word", () =>
		round(2, ["takeBack", "stop", "freeze", "talk", "message"]));
	it("do so where some need a word of the person first, and others take their question back", () =>
		round(3, ["asks", "takeBack", "stop", "talk"]));
});
