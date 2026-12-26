// An agent as a test has it use the grid: through its tools, as its model would, or past them, as itself.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, type PersonId, type SessionId, withTicks } from "@earendil-works/pi-roam/v1";
import type { Board } from "../board.ts";
import { GridKind } from "../contract.ts";
import { workOf } from "../ops/whose.ts";
import type { Root } from "../root.ts";
import { sure } from "../sure.ts";
import type { gridAt } from "../tools/on-grid.ts";
import { call, script, type World } from "./kit.ts";

/**
 * What an agent does, a step at a time: each time it is asked, it runs what stands in `step.js` with `grid.<verb>` for the
 * grid's tools, and leaves what came of it in `out.json`. One script for all steps: a test model given another one goes
 * on with neither.
 */
export const STEPS = Array.from({ length: 12 }, (_, n) => [
	script(`
		const grid = new Proxy({}, { get: (_, verb) => (args = {}) => tools["pasevin__kurowire__grid__" + verb](args) });
		const why = (error) => ({ refused: String(error?.message ?? error) });
		const { output } = await tools.bash({ command: "cat step.js" });
		const step = new (async () => undefined).constructor("tools", "grid", "why", output);
		const out = await step(tools, grid, why).catch(why);
		await tools.bash({ command: "cat > out.json <<'END'\\n" + JSON.stringify(out ?? null) + "\\nEND" });`),
	`Step ${n + 1} is done.`,
]).flat();

/** What keeps an agent at work for as long as a test takes. */
export const BUSY = [call("bash", { command: "sleep 50" }), "Never."];

export type Use = NonNullable<ReturnType<typeof gridAt>>;

/** What agents of the world `of` answers do there. */
export function stepsIn(of: () => World) {
	const steps = new Map<string, number>();
	/** Has agent `id`, made with `STEPS`, do `body`; what it returned. */
	async function runs<T>(id: SessionId, body: string): Promise<T> {
		const { folder, tell, heard } = of();
		const step = (steps.get(id) ?? 0) + 1;
		steps.set(id, step);
		await writeFile(join(folder, "step.js"), body);
		await tell(id, "Go on");
		await heard(id, new RegExp(`Step ${step} is done`, "u"));
		return JSON.parse(await readFile(join(folder, "out.json"), "utf8")) as T;
	}
	/** Why agent `id` is refused `body`, which it isn't allowed to do. */
	const refusal = async (id: SessionId, body: string) => (await runs<{ refused: string }>(id, body)).refused;
	/** Does `fn` on the grid as agent `id` itself, past the tools it has. */
	const asAgent = <T>(id: SessionId, fn: (use: Use, ctx: Root) => Promise<T>): Promise<T> =>
		of().t.host.root(
			async (ctx) => {
				const grid = await ctx.get(GridKind.contract, { workspace: id, thing: of().grid });
				return fn(sure(withTicks(grid, "use")), ctx);
			},
			context,
			{ principal: { kind: "worker", session: id } },
		);
	/** Makes an operator. */
	const boss = (words: readonly string[] = ["ok"], name = "Boss") => of().add(name, words, { operator: true });
	/** Has operator `by` spawn agent `name`. */
	const spawned = async (by: SessionId, name: string, words: readonly string[] = BUSY) => {
		const { id } = await asAgent(by, (use, ctx) => use.addAgent({ name }, ctx));
		await of().scripted(id, words);
		return id;
	};
	let calls = 0;
	/** Gives agent `to` a task from agent `by`; its id. */
	const gives = async (by: SessionId, to: SessionId, title = "Job") => {
		calls += 1;
		const task = { to, title, details: "x" };
		const { tasks } = await asAgent(by, (use, ctx) =>
			use.assign({ tasks: [task], gather: false, call: `call-${calls}` }, ctx),
		);
		return sure(tasks[0]);
	};
	const isAtWork = async (id: SessionId) => {
		const work = await of().asServer((root) => workOf(id, root));
		return work?.main !== undefined;
	};
	/** Waits until agent `id` is at work. */
	const atWork = async (id: SessionId) => {
		for (let tries = 0; tries < 200; tries++) {
			if (await isAtWork(id)) {
				return;
			}
			await nap(100);
		}
		throw new Error("it never got to work");
	};
	return { runs, refusal, asAgent, boss, spawned, gives, isAtWork, atWork };
}

/** A grid whose agents all act for `who`. */
export const worksFor =
	(who: PersonId) =>
	(board: Board): Board => ({
		...board,
		agents: board.agents.map((agent) => ({ ...agent, sponsor: { kind: "person", person: who } })),
	});
