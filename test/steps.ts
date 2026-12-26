// An agent as a test has it use the grid: through its tools, as its model would, or past them, as itself.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BACKGROUND_CONTEXT as context, type SessionId, withTicks } from "@earendil-works/pi-roam/v1";
import { GridKind } from "../contract.ts";
import type { Root } from "../root.ts";
import { sure } from "../sure.ts";
import type { gridAt } from "../tools/on-grid.ts";
import { script, type World } from "./kit.ts";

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
	return { runs, refusal, asAgent };
}
