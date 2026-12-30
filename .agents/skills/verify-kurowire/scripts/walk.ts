// One walk through the grid, with every look put on where one stands: so all of them have the same there.

import { setTimeout as nap } from "node:timers/promises";
import type { Look } from "./asked.ts";
import type { Camera } from "./contact.ts";

/** Something there is to see, and how one gets there and away. */
export interface State {
	readonly name: string;
	readonly go?: () => Promise<unknown>;
	readonly leave?: () => Promise<unknown>;
	/** Whether one has to come to it anew in each look: what it shows is made as it opens. */
	readonly anew?: boolean;
}
/** Until what one came to stands still, and how long one tries to get there. */
const [SETTLES, PATIENCE] = [500, 40_000];
/** Fails once `ms` are over. */
const late = async (ms: number): Promise<never> => {
	await nap(ms, undefined, { ref: false });
	throw new Error("it never came");
};

/** Goes to each of `states`, whose pictures are called `what-…`. Where one can't be reached it says so, and goes on from `lost`. */
export async function walk(
	{
		what,
		states,
		looks,
	}: { readonly what: string; readonly states: readonly State[]; readonly looks: readonly Look[] },
	camera: Camera,
	lost: () => Promise<unknown>,
): Promise<void> {
	const shows = async ({ name, go, leave, anew = false }: State) => {
		for (const [at, look] of looks.entries()) {
			if (at === 0 || anew) {
				await go?.();
				await nap(SETTLES);
			}
			await camera.take(look, `${what}-${name}`);
			if (anew || at === looks.length - 1) {
				await leave?.();
			}
		}
	};
	for (const state of states) {
		try {
			await Promise.race([shows(state), late(PATIENCE)]);
		} catch (error) {
			console.log(`${state.name}: ${String(error).split("\n")[0]}`);
			await camera.lost(`${what}-${state.name}`);
			await lost();
			process.exitCode = 1;
		}
	}
}
