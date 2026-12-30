// Large grids to measure (`verify speed`): crews with their operator, a cell, uplinks and notes, each agent with a
// conversation longer than what Pi loads of one at first. Making one takes minutes, so each is made once and kept, and
// every run starts from a copy of it: two versions are measured on the very same grid.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as nap } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	SIGN_IN_STORAGE,
	type ThingId,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import {
	ids,
	type PagePerson,
	type TestServer,
	targetPath,
	testModelProvider,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { GridKind } from "../contract.ts";
import type { Root } from "../root.ts";
import { TASKS_SHOWN } from "../store.ts";
import { sure } from "../sure.ts";
import { runNow } from "../transcript.ts";
import { type GridRef, modelsNamed, pluginCopy, talksOn, type World, world } from "./kit.ts";
import { answer, filesFor, job, ON } from "./speed-model.ts";
import type { Use } from "./steps.ts";

/**
 * Another number where the same grid is made in another way: those kept of before aren't used then. 2: what each agent
 * said last is kept beside it (`ends/`), as on a grid in use. 3: that is kept in the form it has since.
 */
const RECIPE = 3;
/** How many tokens a second one at work says. */
const PACE = 60;
/** How many things each agent was asked before. */
const TURNS = 6;
/** How many agents talk at once while a grid is made: each is a process. */
const AT_ONCE = 10;

/** A provider whose models talk as `speed-model.ts` says: `faux-1` at once, `faux-slow` at the pace of a real one. */
export async function talking(): Promise<string> {
	const to = await modelsNamed({ "faux-slow": "Slow" });
	await cp(fileURLToPath(new URL("speed-model.ts", import.meta.url)), join(to, "speed-model.ts"));
	const file = join(to, "worker.ts");
	const text = await readFile(file, "utf8");
	const made = "const faux = fauxProvider({ provider: FAUX_PROVIDER });";
	const answers = "faux.setResponses([answerOf(";
	if (!(text.includes(made) && text.includes(answers))) {
		throw new Error("the test model provider's worker.ts changed");
	}
	const now = text
		.replace(made, `${made}\n\tconst slow = fauxProvider({ provider: FAUX_PROVIDER, tokensPerSecond: ${PACE} });`)
		.replace(
			answers,
			`const way = model.id === "faux-slow" ? slow : faux;
			if (script[0] === "TALK") {
				way.setResponses([asTold(context.messages)]);
				return way.provider.streamSimple(model, context, options);
			}
			${answers}`,
		);
	await writeFile(
		file,
		`import { nextOf } from "./speed-model.ts";\n${now}
function asTold(messages: any) {
	const next = nextOf(messages);
	return "words" in next
		? fauxAssistantMessage(next.words)
		: fauxAssistantMessage(next.calls.map(({ tool, args }) => fauxToolCall(tool, args as any)), { stopReason: "toolUse" });
}
`,
	);
	return to;
}

/** What is kept of a grid that was made: where it is, whose, and who on it is to be at work. */
export interface Seed {
	readonly pi: WorkspaceId;
	readonly home: WorkspaceId;
	readonly grid: ThingId;
	readonly owner: PagePerson;
	readonly agents: readonly SessionId[];
	readonly working: readonly SessionId[];
}

/** How a crew stands: its operator, a cell under it, the others beside them, its notes below. */
const CREW = { size: 12, inCell: 4, w: 2700, h: 1720, column: 520, row: 580 };
const loose = (n: number) => ({ x: (1 + (n % 4)) * CREW.column, y: Math.floor(n / 4) * CREW.row });

/** Every tenth agent is at work, those the view opens on among them. */
const isAtWork = (n: number): boolean => n % 10 === 3;

/** Puts `many` agents and a third as many notes on the grid of `w`; who they are. */
async function fill(w: World, many: number): Promise<readonly SessionId[]> {
	const provider = await testModelProvider(
		w.t,
		{ workspace: w.home, by: w.owner, script: ["TALK"], name: "Demo" },
		context,
	);
	const crews = Math.ceil(many / CREW.size);
	const across = Math.ceil(Math.sqrt(crews * 0.64));
	const agents: SessionId[] = [];
	for (let crew = 0; crew < crews; crew++) {
		const at = { x: (crew % across) * CREW.w, y: Math.floor(crew / across) * CREW.h };
		const size = Math.min(CREW.size, many - agents.length);
		agents.push(...(await crewAt(w, provider, { crew, at, size, first: agents.length })));
		await notesAt(w, crew, at, sure(agents.at(-size)));
		console.log(`  ${agents.length} of ${many} agents there`);
	}
	return agents;
}

interface Crew {
	readonly crew: number;
	readonly at: { readonly x: number; readonly y: number };
	readonly size: number;
	/** The number of its first agent among all. */
	readonly first: number;
}

async function crewAt(w: World, provider: ProviderId, { crew, at, size, first }: Crew): Promise<readonly SessionId[]> {
	const add = (n: number, more: Partial<Parameters<GridRef["edit"]["addAgent"]>[0]>) =>
		w.as(async ({ edit }, ctx) => {
			const model = {
				provider,
				model: ids.model(isAtWork(n) ? "faux-slow" : "faux-1"),
				thinking: "off" as const,
			};
			return (await edit.addAgent({ name: `Agent ${n + 1}`, model, ...more }, ctx)).id;
		});
	const lead = await add(first, { role: "Operator", operator: true, h: 340, ...at });
	const { id: cell } = await w.as(({ edit }, ctx) =>
		edit.makeCell(
			{ name: `Cell ${crew + 1}`, members: [], x: at.x, y: at.y + CREW.row, goal: "Keep it fast", spawner: lead },
			ctx,
		),
	);
	const crewIds = [lead];
	for (let n = 1; n < size; n++) {
		const isIn = n > size - 1 - CREW.inCell && size > CREW.inCell;
		const spot = loose(n - 1);
		crewIds.push(
			await add(
				first + n,
				isIn
					? { cell, role: "Tester" }
					: { x: at.x + spot.x, y: at.y + spot.y, role: "Builder", linkTo: [lead as string] },
			),
		);
	}
	return crewIds;
}

/** Four notes to a crew: one by itself, linked to its operator, and three on one card. */
async function notesAt(w: World, crew: number, at: Crew["at"], lead: SessionId): Promise<void> {
	const y = at.y + 2 * CREW.row;
	const note = (n: number, x: number) =>
		w.as(({ edit }, ctx) =>
			edit.addNote(
				{ name: `Note ${crew * 4 + n + 1}`, text: answer(crew * 4 + n * 3), x: at.x + x, y, w: 420, h: 420 },
				ctx,
			),
		);
	const { id: single } = await note(0, 0);
	const notes = [await note(1, 520), await note(2, 1040), await note(3, 1560)].map(({ id }) => id);
	await w.as(async ({ edit }, ctx) => {
		await edit.link({ a: single, b: lead }, ctx);
		await edit.groupNotes({ notes, name: `Group ${crew + 1}`, x: at.x + 520, y }, ctx);
	});
	const group = sure((await w.settled("groups", (all) => all.length > crew)).at(-1));
	await w.as(({ edit }, ctx) => edit.place({ boxes: [{ id: group.id, x: at.x + 520, y, w: 940, h: 420 }] }, ctx));
}

/** Runs `each` for all of `all`, some at a time. */
async function some<T>(all: readonly T[], each: (one: T, n: number) => Promise<void>): Promise<void> {
	const left = [...all.entries()];
	const next = async (): Promise<void> => {
		for (let one = left.shift(); one !== undefined; one = left.shift()) {
			await each(one[1], one[0]);
		}
	};
	await Promise.all(Array.from({ length: AT_ONCE }, next));
}

/** Waits until session `id` rests, having answered since `after`; when it did. */
async function rested(t: TestServer, id: SessionId, after: number): Promise<number> {
	while (true) {
		const run = await t.host.root((root) => runNow(id, root), context);
		if (run.state === "failed") {
			throw new Error(`${id} failed: ${run.reason}`);
		}
		if (run.state !== "working" && run.answeredAt > after) {
			return run.answeredAt;
		}
		await nap(60);
	}
}

/** Has every agent say all it is to have said before. */
async function talk(t: TestServer, owner: PagePerson, agents: readonly SessionId[]): Promise<void> {
	const { tell } = talksOn(t, owner);
	let done = 0;
	await some(agents, async (id, n) => {
		let last = 0;
		// Those at work later speak slowly: a turn each is enough of that.
		for (let turn = 0; turn < (isAtWork(n) ? 1 : TURNS); turn++) {
			await tell(id, job(n, turn));
			last = await rested(t, id, last);
		}
		done += 1;
		if (done % 20 === 0) {
			console.log(`  ${done} of ${agents.length} said all of it`);
		}
	});
}

/** Does `fn` on grid `grid` as agent `id` itself does by its tools. */
const asAgent = <T>(t: TestServer, grid: ThingId, id: SessionId, fn: (use: Use, ctx: Root) => Promise<T>): Promise<T> =>
	t.host.root(
		async (ctx) => {
			const ref = await ctx.get(GridKind.contract, { workspace: id, thing: grid as never });
			return fn(sure(withTicks(ref, "use")), ctx);
		},
		context,
		{ principal: { kind: "worker", session: id } },
	);

const leadOf = (agents: readonly SessionId[], n: number): SessionId => sure(agents[n - (n % CREW.size)]);

/** Has each operator hand its crew a part of the work, and waits until all of it came back. */
async function handOut(w: World, agents: readonly SessionId[]): Promise<void> {
	const leads = agents.flatMap((id, n) => (n % CREW.size === 0 ? [{ id, n }] : []));
	let given = 0;
	await some(leads, async ({ id, n }) => {
		const crew = agents.slice(n + 1, n + CREW.size - CREW.inCell);
		const tasks = crew.map((to, at) => ({
			to,
			title: `Part ${at + 1} of the ledger`,
			details: job(n + 1 + at, TURNS),
		}));
		if (tasks.length > 0) {
			await asAgent(w.t, w.grid, id, (use, ctx) => use.assign({ tasks, gather: true, call: `seed-${n}` }, ctx));
			given += tasks.length;
		}
	});
	console.log(`  ${given} tasks handed out`);
	const most = Math.min(given, TASKS_SHOWN);
	await w.settled("tasks", (all) => all.length >= most && all.every(({ state }) => state !== "open"));
	// What came back is read by who asked.
	await nap(4000);
}

/** The grid with `many` agents in folder `kept`: made now, if it isn't there yet. */
export async function seeded(kept: string, many: number, piRoam: string): Promise<string> {
	const folder = join(kept, `${many}-agents-recipe-${RECIPE}-pi-${piRoam}`);
	if (existsSync(join(folder, "seed.json"))) {
		return folder;
	}
	await rm(folder, { recursive: true, force: true });
	await mkdir(folder, { recursive: true });
	const [plugin, provider] = [await pluginCopy(), await talking()];
	const t = await testServer({ plugins: [plugin], shipped: [provider], idleMs: 1500 }, context);
	const w = await world(t, { files: filesFor(), base: await realpath(folder) });
	const agents = await fill(w, many);
	await talk(t, w.owner, agents);
	await handOut(w, agents);
	await t.stop(context);
	await rename(t.dataDir, join(folder, "data")).catch(() => cp(t.dataDir, join(folder, "data"), { recursive: true }));
	const { pi, home, grid, owner } = w;
	const seed: Seed = { pi, home, grid, owner, agents, working: agents.filter((_, n) => isAtWork(n)) };
	await writeFile(join(folder, "seed.json"), JSON.stringify(seed));
	await rm(plugin, { recursive: true, force: true });
	await rm(provider, { recursive: true, force: true });
	return folder;
}

/** A Pi with a copy of a grid that was made, and what a page needs to be the owner's. */
export interface Loaded {
	readonly t: TestServer;
	readonly seed: Seed;
	readonly address: string;
	/** What a page keeps to be signed in. */
	readonly signedIn: Readonly<Record<string, string>>;
	readonly close: () => Promise<void>;
}

/** The plugin as it was at `commit`, in a folder of its own. */
export async function pluginAt(commit: string): Promise<string> {
	const to = await mkdtemp(join(tmpdir(), "kurowire-plugin-"));
	const paths = ". ':!site' ':!test' ':!.agents'";
	execFileSync("sh", ["-c", `git archive ${commit} -- ${paths} | tar x -C "${to}"`], {
		cwd: fileURLToPath(new URL("../", import.meta.url)),
	});
	return to;
}

/** Starts a Pi on a copy of the grid in `folder`; `recorded`: it counts what it does; `of`: the commit whose plugin it runs. */
export async function loaded(
	folder: string,
	{ recorded = false, of }: { readonly recorded?: boolean; readonly of?: string | undefined } = {},
): Promise<Loaded> {
	const seed = JSON.parse(await readFile(join(folder, "seed.json"), "utf8")) as Seed;
	const own = await realpath(await mkdtemp(join(tmpdir(), "kurowire-world-")));
	const dataDir = join(own, "data");
	// A clone where the disk has them: a large one is there at once.
	execFileSync(
		"cp",
		process.platform === "darwin" ? ["-cR", join(folder, "data"), dataDir] : ["-R", join(folder, "data"), dataDir],
	);
	const [plugin, provider] = [await (of === undefined ? pluginCopy() : pluginAt(of)), await talking()];
	const t = await testServer(
		{
			plugins: [plugin],
			shipped: [provider],
			dataDir,
			idleMs: 60_000,
			...(recorded ? { recording: "recorded" as const } : {}),
		},
		context,
	);
	const { person, name } = seed.owner;
	const { token } = await t.host.root(
		async (ctx) =>
			(await ctx.get(SignIns, {})).issue(
				{ person, name, provider: "test", subject: person, label: "speed", kind: "browser" },
				ctx,
			),
		context,
	);
	return {
		t,
		seed,
		address: `http://127.0.0.1:${t.port}${targetPath([seed.pi, seed.home], { kind: "thing", workspace: seed.home, thing: seed.grid })}`,
		signedIn: { [SIGN_IN_STORAGE]: token },
		close: async () => {
			await t.close(context);
			for (const each of [own, plugin, provider]) {
				await rm(each, { recursive: true, force: true });
			}
		},
	};
}

/** Has those who are to be at work write on and on, each time a task of their operator's, until what it answers is called. */
export function atWork({ t, seed }: Loaded): () => void {
	const over = new AbortController();
	const goOn = async (id: SessionId) => {
		const lead = leadOf(seed.agents, seed.agents.indexOf(id));
		let last = (await t.host.root((root) => runNow(id, root), context)).answeredAt;
		while (!over.signal.aborted) {
			const wanted = {
				tasks: [{ to: id, title: "Write all of it down", details: ON }],
				gather: false,
				call: `speed-${id}-${last}`,
			};
			await asAgent(t, seed.grid, lead, (use, ctx) => use.assign(wanted, ctx));
			last = await rested(t, id, last);
		}
	};
	for (const id of seed.working) {
		goOn(id).catch((error: unknown) => {
			if (!over.signal.aborted) {
				console.error("one at work stopped:", error);
			}
		});
	}
	return () => over.abort();
}
