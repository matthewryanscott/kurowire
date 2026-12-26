// Tasks by the dozen between agents, round after round (`test/storm.ts`), for as long as one likes. The suite has two of them.
//
//   verify storm [rounds] [seed]
import { rm } from "node:fs/promises";
import { kurowireServer, world } from "../../../../test/kit.ts";
import { ACTS, planned, storm } from "../../../../test/storm.ts";

const [rounds = "10", first = "1"] = process.argv.slice(2);
const provider = await planned();
const server = await kurowireServer({ provider });
let [tasks, wrong] = [0, 0];
for (let n = 0; n < Number(rounds); n++) {
	const seed = Number(first) + n;
	// Every other round has more and more come between.
	const acts = n % 2 === 0 ? [] : ACTS.slice(0, 1 + (Math.floor(n / 2) % ACTS.length));
	const w = await world(server.t);
	const round = await storm(w, seed, acts);
	await w.close();
	tasks += round.tasks;
	wrong += round.wrong.length;
	console.log(
		`${round.wrong.length === 0 ? "ok  " : "BAD "} seed ${seed}: ${round.tasks} tasks${acts.length === 0 ? "" : `, with ${acts.join(", ")}`}`,
	);
	for (const each of round.wrong) {
		console.log(`       ${each}`);
	}
}
console.log(`${tasks} tasks, ${wrong} wrong`);
await server.close();
await rm(provider, { recursive: true, force: true });
process.exit(wrong === 0 ? 0 : 1);
