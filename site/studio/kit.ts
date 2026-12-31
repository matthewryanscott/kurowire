// What every scene does on the grid: agents put there with their words, lines between them, the view, and what it waits for.
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	ThingsList,
	idOf as thingIdOf,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { SessionControl, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, callsAnswer, ids, type openPage, testModelProvider } from "@earendil-works/pi-roam/v1/testing";
import { KEYS, type Worn } from "../../look-head.ts";
import { sure } from "../../sure.ts";
import type { GridRef, World } from "../../test/kit.ts";
import { sheetOf } from "../../themes/sheet.ts";
import type { Theme } from "../../themes/theme.ts";
import { runsOn } from "./cast.ts";
import { type Film, later } from "./film.ts";
import { HELD_VIEW } from "./inpage.ts";

export interface Stage {
	readonly w: World;
	readonly film: Film;
	readonly page: Awaited<ReturnType<typeof openPage>>;
}
/** What happens in a scene. */
export type Act = (stage: Stage) => Promise<void>;

// ---- What agents say and do, as answers of their model

export const sh = (command: string) => callAnswer("bash", { command });
export const assign = (tasks: { to: string; title: string; details: string }[], gather = false) =>
	callAnswer("assign_task", { tasks, gather });
export const report = (text: string, state: "working" | "blocked" | "review" | "done") =>
	callAnswer("report_status", { text, state });
/** An agent says its plan as it begins, and later how many of its steps are done. */
export const plans = (...steps: string[]) => callAnswer("report_status", { steps, done: 0 });
export const ticks = (done: number) => callAnswer("report_status", { done });
/** An operator spawns them, each on the model it has in every film. */
export const spawns = (...crew: { name: string; role: string }[]) =>
	callsAnswer(crew.map(({ name, role }) => ({ tool: "spawn_agent", args: { name, role, model: runsOn(name) } })));

// ---- Who and what is on the grid

export type Rule = Parameters<GridRef["edit"]["putDaemon"]>[0]["rule"];
export type Placed = Partial<Parameters<GridRef["edit"]["addAgent"]>[0]> & { readonly w?: number; readonly h?: number };
/** How large a card is in most films. */
export const CARD = { w: 370, h: 340 };

export const edits = <T>(
	{ w }: Stage,
	run: (edit: GridRef["edit"], ctx: Parameters<Parameters<World["as"]>[0]>[1]) => Promise<T>,
) => w.as(({ edit }, ctx) => run(edit, ctx));

/** Puts agent `name` on the grid with its words and its place. */
export async function put(
	{ w }: Stage,
	name: string,
	script: readonly string[],
	{ w: wide, h: high, ...more }: Placed,
) {
	const id = await w.add(name, script, more);
	if (wide !== undefined || high !== undefined) {
		await w.as(({ edit }, ctx) =>
			edit.place({ boxes: [{ id, x: more.x ?? 0, y: more.y ?? 0, w: wide ?? 420, h: high ?? 520 }] }, ctx),
		);
	}
	return id;
}
export const uplink = ({ w }: Stage, ...pairs: (readonly [string, string])[]) =>
	w.as(async ({ edit }, ctx) => {
		for (const [a, b] of pairs) {
			await edit.link({ a, b }, ctx);
		}
	});
export const idOf = async (w: World, name: string) => (await w.agent(name)).id;

/** What a new agent of the project runs on, and says: an operator started from the empty grid. */
export async function newOnesSay({ w }: Stage, words: readonly string[]): Promise<void> {
	const provider = await testModelProvider(
		w.t,
		{ workspace: w.home, by: w.owner, script: words, name: "Demo" },
		context,
	);
	await w.asServer(async (root) => {
		const listed = await root.get(ThingsList, { workspace: w.home, kind: SessionDefaultsKind.name, from: "" });
		const { rows } = await until(listed.list, (list) => list.rows.some((each) => each.from === null), root);
		const row = rows.find((each) => each.from === null);
		const defaults = await root.get(SessionDefaultsKind.contract, {
			workspace: w.home,
			thing: sure(thingIdOf(SessionDefaultsKind, sure(row))),
		});
		await sure(withTicks(defaults, "edit")).setFields(
			{ model: { provider, model: ids.model(runsOn("Nova")), thinking: "off" } },
			root,
		);
	});
}
/** Gives agents their words as soon as their operator has spawned them. */
export async function learns({ w }: Stage, words: Record<string, readonly string[]>): Promise<void> {
	for (const [name, script] of Object.entries(words)) {
		while (true) {
			const made = (await w.agents()).find((each) => each.name === name);
			if (made !== undefined) {
				await w.scripted(made.id, script);
				break;
			}
			await later(40);
		}
	}
}

/** Says `text` to agent `id` as the person. */
export const prompt = (w: World, id: SessionId, text: string) =>
	w.asServer(async (root) => {
		await (await root.get(SessionControl, { session: id })).send(
			{ text, author: { kind: "person", person: w.owner.person, name: "You" }, requestId: `film-${Math.random()}` },
			root,
		);
	});

// ---- What a scene waits for

export const card = (name: string) => `[data-kurowire-name="${name}"]`;
export const composer = (name: string) => `${card(name)} [data-composer-field] [contenteditable]`;
export const item = (words: string) =>
	`[...document.querySelectorAll('[role="menuitem"]')].find((each) => each.textContent.startsWith(${JSON.stringify(words)}))`;
export const many = (selector: string) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
/** Until `expression` is true in the page. What never comes is said: the driver would wait for it for ever. */
export async function see({ page }: Stage, expression: string): Promise<void> {
	const patience = performance.now() + 60_000;
	while (!(await page.browser.evaluate(`Boolean(${expression})`))) {
		if (performance.now() > patience) {
			throw new Error(`never seen: ${expression}`);
		}
		await later(30);
	}
}

/** Until agent `id` has said `words`. */
export async function says(id: SessionId, words: string, w: World): Promise<void> {
	for (let tries = 0; tries < 400; tries++) {
		if ((await w.said(id)).some(({ text }) => text.includes(words))) {
			return;
		}
		await later(80);
	}
	throw new Error(`never said ${words}`);
}

/** Wakes every agent: a session that sleeps takes a moment to take its first task. */
export async function awake({ w }: Stage): Promise<void> {
	for (const { id } of await w.agents()) {
		await w.said(id);
	}
	await later(2500);
}
/** Once somebody works: until then nothing moves. */
export const working = (stage: Stage) => see(stage, `${many("[data-kurowire-working]")} > 0`);

/** Once a command runs on the cards of all of `names`: their sessions are awake by then. */
export const running = (stage: Stage, ...names: string[]) =>
	see(
		stage,
		`${JSON.stringify(names)}.every((name) => /running|ran a|used/i.test(document.querySelector('[data-kurowire-name="' + name + '"] [data-kurowire-scrolls]')?.textContent ?? ""))`,
	);
/** Until so many cards have on them what they hold, or what they say from afar: one that still opens is no picture to end on. */
export const opened = (stage: Stage, cards: number) =>
	stage.film.skipping(() =>
		see(
			stage,
			`[...document.querySelectorAll("[data-kurowire-card]")].filter((card) => card.textContent.includes("Message Pi") || card.querySelector("[contenteditable], textarea") || card.matches("[data-far]") && card.querySelector("header strong")).length >= ${cards}`,
		),
	);

// ---- The look, the keys and the view

/** Where on earth it is between ten and eleven in the morning now: the clock on the films says so, whenever they are made. */
export function morning(): string {
	const east = ((10 - new Date().getUTCHours() + 36) % 24) - 12;
	return east === 0 ? "Etc/GMT" : `Etc/GMT${east > 0 ? "-" : "+"}${Math.abs(east)}`;
}

/** Has the next page wear `theme` from its first frame on, as if somebody had worn it before. */
export function wearsNext({ page }: Pick<Stage, "page">, theme: Theme): Promise<unknown> {
	const worn: Worn = { id: theme.id, scheme: theme.day === undefined ? theme.scheme : null, sheet: sheetOf(theme) };
	const kept = { [KEYS.theme]: theme.id, [KEYS.last]: theme.id, [KEYS.worn]: JSON.stringify(worn) };
	return page.browser.evaluate(`void Object.assign(localStorage, ${JSON.stringify(kept)})`);
}

export async function key({ page }: Stage, name: string, code: string, modifiers = 0, keyCode = 0): Promise<void> {
	await page.browser.evaluate(`document.querySelector("[data-kurowire-stage]").focus()`);
	const press = { key: name, code, modifiers, windowsVirtualKeyCode: keyCode };
	await page.browser.call("Input.dispatchKeyEvent", {
		type: "keyDown",
		...press,
		...(name.length === 1 && modifiers === 0 ? { text: name } : {}),
	});
	await page.browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
}

/** Shows the grid from `x`, `y` at `zoom`, as if it had been left there. */
export async function look(
	stage: Stage,
	x: number,
	y: number,
	zoom: number,
	sector = "core",
	// From afar the cards have no field to write in, and a cell has none at all.
	shown = `[data-kurowire-card]${zoom < 0.5 ? "" : " [data-composer-field]"}`,
): Promise<void> {
	const { page, w, film } = stage;
	await later(500);
	await page.browser.evaluate(`localStorage.setItem("pasevin.kurowire.sector.${w.grid}", ${JSON.stringify(sector)})`);
	await page.browser.reload();
	await see(stage, `document.querySelector("[data-kurowire-card], [data-kurowire-member]") !== null`);
	await film.cursor();
	// By the grid's own camera, which keeps it: a view written down from here says too little, and is none to the grid.
	await looksFrom(stage, x, y, zoom);
	await see(stage, `document.querySelector(${JSON.stringify(shown)}) !== null`);
	await later(1400);
}
/** Goes there at once. */
export const looksFrom = ({ page }: Stage, x: number, y: number, zoom: number) =>
	page.browser.evaluate(
		`studioKept((one) => typeof one.zoomBy === "function").jump(${JSON.stringify({ x, y, zoom })})`,
	);
/** Holds the grid's view: from then on `studioView` in the page puts it exactly where a picture wants it (inpage.ts). */
export const holdsView = ({ page }: Stage) => page.browser.evaluate(HELD_VIEW);
export const rail = ({ page }: Stage, folded: boolean) =>
	page.browser.evaluate(`localStorage.setItem("pasevin.kurowire.rail", ${folded ? '"folded"' : '""'})`);
