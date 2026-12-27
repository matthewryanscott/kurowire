// Tasks by the dozen, between agents that give parts of them on, with all that may come between: whoever gave one has to
// get the answer to it, once. What goes on in a round comes from its seed alone, but for how long each step takes.
import { cp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as nap } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type SessionId } from "@earendil-works/pi-roam/v1";
import { Asking } from "../questions/asking-contract.ts";
import type { Task } from "../shapes.ts";
import { sure } from "../sure.ts";
import { modelsNamed, type World } from "./kit.ts";
import { stepsIn } from "./steps.ts";
import type { Plan } from "./storm-model.ts";

/** A provider whose model does what `storm-model.ts` says. */
export async function planned(): Promise<string> {
	const to = await modelsNamed({});
	await cp(fileURLToPath(new URL("storm-model.ts", import.meta.url)), join(to, "storm-model.ts"));
	const file = join(to, "worker.ts");
	const text = await readFile(file, "utf8");
	const answers = "faux.setResponses([answerOf(";
	if (!text.includes(answers)) {
		throw new Error("the test model provider's worker.ts changed");
	}
	const now = text.replace(
		answers,
		'faux.setResponses([script[0] === "PLAN" ? asPlanned(context.messages) : answerOf(',
	);
	await writeFile(
		file,
		`import { nextOf } from "./storm-model.ts";\n${now}
function asPlanned(messages: any) {
	const next = nextOf(messages);
	return "words" in next
		? fauxAssistantMessage(next.words)
		: fauxAssistantMessage([fauxToolCall(next.tool, next.args as any)], { stopReason: "toolUse" });
}
`,
	);
	return to;
}

/** Numbers from 0 to 1 that look like chance, the same ones for the same seed (mulberry32). */
function chanceOf(seed: number): () => number {
	let state = seed;
	return () => {
		// biome-ignore-start lint/suspicious/noBitwiseOperators: it is how such numbers are made.
		state = (state + 0x6d_2b_79_f5) | 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
		// biome-ignore-end lint/suspicious/noBitwiseOperators: it is how such numbers are made.
	};
}

/** What may come between. */
export const ACTS = ["talk", "message", "freeze", "takeBack", "stop", "operatorStops", "asks"] as const;
export type Act = (typeof ACTS)[number];

const GIVERS = ["Ann", "Bea", "Cleo"];
const TAKERS = ["Tom", "Uma", "Vic", "Wim"];

/** What a round came to: how many tasks went round, and what was wrong with which. */
export interface Round {
	readonly tasks: number;
	readonly wrong: readonly string[];
}

/** One round of it on the grid of `w`, a world whose models come from `planned`. */
export async function storm(w: World, seed: number, acts: readonly Act[] = []): Promise<Round> {
	const chance = chanceOf(seed);
	const pick = <T>(from: readonly T[]): T => sure(from[Math.floor(chance() * from.length)]);
	const { asAgent } = stepsIn(() => w);
	const ids = new Map<string, SessionId>();
	for (const [n, name] of [...GIVERS, ...TAKERS].entries()) {
		ids.set(name, await w.add(name, ["PLAN"], { operator: true, x: n * 500, y: 0 }));
	}
	const idOf = (name: string) => sure(ids.get(name));
	const nameOf = (id: SessionId) => [...ids].find(([, each]) => each === id)?.[0] ?? "?";

	/** Whether some of the work needs a word of the person. */
	const isAsking = acts.includes("asks");
	/** Work goes on to agents further down only: two that wait for each other's end would be the plan's own fault. */
	const planFor = (taker: string, depth = 2): Plan => {
		const below = TAKERS.slice(TAKERS.indexOf(taker) + 1);
		const many = depth > 0 && below.length > 0 && chance() < 0.65 ? 1 + Math.floor(chance() * 2) : 0;
		return {
			seconds: chance() < 0.75 ? Number((0.5 + chance() * 2).toFixed(1)) : 0,
			gather: chance() < 0.4,
			...(isAsking && chance() < 0.35 ? { asks: chance() < 0.7 ? ("answer" as const) : ("takeBack" as const) } : {}),
			helpers: Array.from({ length: many }, () => {
				const name = pick(below);
				return [name, planFor(name, depth - 1)] as const;
			}),
		};
	};
	const jobs = Array.from({ length: 5 + Math.floor(chance() * 5) }, (_, n) => ({
		by: pick(GIVERS),
		after: chance() * 6000,
		gather: chance() < 0.5,
		tasks: Array.from({ length: 1 + Math.floor(chance() * 2) }, () => {
			const taker = pick(TAKERS);
			return { to: idOf(taker), title: `Job ${n}`, details: JSON.stringify(planFor(taker)) };
		}),
	}));
	const does = acts.map((act) => ({
		act,
		after: 500 + chance() * 8000,
		on: pick(TAKERS),
		by: pick(GIVERS),
		one: chance(),
	}));

	const open = async () => (await w.settled("tasks")).filter(({ state }) => state === "open");
	const excused = new Set<string>();
	let stops = 0;
	const thaw = (frozen: boolean) => w.as(({ edit }, ctx) => edit.setSettings({ frozen }, ctx));
	const doing: Record<Act, (how: (typeof does)[number]) => Promise<unknown>> = {
		talk: ({ on }) => w.tell(idOf(on), "How is it?"),
		message: ({ on, by, one }) =>
			asAgent(idOf(by), (use, ctx) => use.message({ to: idOf(on), text: "The port changed.", call: `${one}` }, ctx)),
		freeze: async () => {
			await thaw(true);
			await nap(1500);
			await thaw(false);
		},
		takeBack: async ({ one }) => {
			const all = await open();
			const task = all[Math.floor(one * all.length)];
			if (task !== undefined) {
				excused.add(task.id);
				// It may be over by now.
				await w.as(({ edit }, ctx) => edit.takeBack({ id: task.id }, ctx)).catch(() => undefined);
			}
		},
		asks: async () => undefined,
		stop: ({ on }) => {
			stops += 1;
			return w.as(({ edit }, ctx) => edit.stop({ ids: [idOf(on)] }, ctx));
		},
		operatorStops: async ({ on, one }) => {
			const own = (await open()).filter(({ to }) => to === idOf(on));
			const task = own[Math.floor(one * own.length)];
			if (task !== undefined) {
				stops += 1;
				await asAgent(task.from, (use, ctx) => use.stop({ ids: [task.to] }, ctx));
			}
		},
	};
	/** The person answers what is asked, now and then by skipping it, until the round is over. */
	const isOver = { now: false };
	const answering = async () => {
		let n = 0;
		while (!isOver.now) {
			await nap(300);
			for (const { id, session, closed } of await w.settled("questions")) {
				n += 1;
				const reply = n % 4 === 0 ? null : { each: [{ picks: [], words: "Go on" }], all: "" };
				if (!closed) {
					// It may be taken back in this very moment.
					await w.link
						.root(async (ctx) => (await ctx.get(Asking, { session })).answer({ id, reply }, ctx), context)
						.catch(() => undefined);
				}
			}
		}
	};
	const answered = answering();
	const isFrozen = async () => (await w.settled("settings")).frozen;
	await Promise.all([
		...jobs.map(async ({ by, after, gather, tasks }, n) => {
			await nap(after);
			while (await isFrozen()) {
				await nap(200);
			}
			// The grid may be frozen in this very moment: then nobody is given anything.
			await asAgent(idOf(by), (use, ctx) => use.assign({ tasks, gather, call: `job-${n}` }, ctx)).catch(
				async (error) => {
					if (!((await isFrozen()) || /froze/u.test(`${error}`))) {
						throw error;
					}
				},
			);
		}),
		...does.map(async (how) => {
			await nap(how.after);
			await doing[how.act](how).catch((error) => {
				if (!/froze/u.test(`${error}`)) {
					throw error;
				}
			});
		}),
	]);
	const end = Date.now() + 90_000;
	while ((await open()).length > 0 && Date.now() < end) {
		await nap(200);
	}
	if (stops > 0) {
		// What came back to one that was stopped waits until it works again.
		await Promise.all(TAKERS.map((name) => w.tell(idOf(name), "Go on.")));
	}
	await nap(3000);
	isOver.now = true;
	await answered;
	const hanging = (await w.settled("questions")).filter(({ closed }) => !closed).length;
	const all = await w.settled("tasks");
	const read = new Map<SessionId, string>();
	for (const id of ids.values()) {
		read.set(id, await w.spoken(id));
	}
	const wrongWith = (task: Task): string => {
		const { id, state, result, from } = task;
		const heard = sure(read.get(from)).split(new RegExp(`\\[(?:Answer to|No answer to|Cancelled:) task ${id}:`, "u"));
		if (state === "open") {
			return "is open for good";
		}
		if (heard.length !== 2) {
			return `was brought back ${heard.length - 1} times`;
		}
		if (state === "done") {
			return result.includes(`DONE:${id}`) && !result.includes(`WAIT:${id}`) ? "" : `was answered with "${result}"`;
		}
		return excused.has(id) || (stops > 0 && /was stopped/u.test(result)) ? "" : `is ${state}: ${result}`;
	};
	return {
		tasks: all.length,
		wrong: [
			...(hanging > 0 ? [`${hanging} questions are open for good`] : []),
			...all.flatMap((task) => {
				const why = wrongWith(task);
				return why === "" ? [] : [`${task.title} (${task.id}), ${nameOf(task.from)} to ${nameOf(task.to)}, ${why}`];
			}),
		],
	};
}
