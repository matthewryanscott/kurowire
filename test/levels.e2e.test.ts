// What is on a card as one comes nearer and goes away again, in small steps through the whole range: how large its letters are on
// the screen, its corner, how near what is in it comes to that, and its rows. For each kind of card, with square corners and very
// round ones. Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { inTurn } from "../lists.ts";
import { KEPT } from "../site/studio/inpage.ts";
import { sure } from "../sure.ts";
import { flightPlan } from "../themes/flight-plan.ts";
import type { Theme } from "../themes/theme.ts";
import { type Desk, desk } from "./desk.ts";
import { STAGE, text } from "./elements.ts";
import { type Hands, noErrors, type Point } from "./hands.ts";
import { assign, call } from "./kit.ts";
import { wears } from "./wearing.ts";

/** Four cards around one point each: near it all four are in sight, however near. */
const CROWDS = {
	first: { at: { x: 0, y: 0 }, names: ["Ann", "Boss", "Plan", "Reference"], talks: "Ann" },
	second: { at: { x: 4000, y: 0 }, names: ["Crew", "Sketch", "Dice", "Bob"], talks: "Bob" },
} as const;
/** Two who stand by themselves: one asks, one is at work by a plan. */
const TALKS = { at: { x: 12_460, y: 260 }, names: ["Eve", "Vera"] } as const;
const ASKS = {
	about: "The window",
	questions: [{ question: "Shall it stay open at night?", choices: ["Yes", "No"], suggested: ["No"] }],
};
const STEPS = ["Find the timer", "Clear it", "Say it in a test"];
/** Two with a plan and something said: one waits for somebody, one is at work again. */
const SAY = { at: { x: 12_460, y: 1000 }, names: ["Noa", "Rae"] } as const;
/** One that asks something and goes on with something else. */
const CALLS = { at: { x: 18_210, y: 260 }, names: ["Ulf"] } as const;
/** Two notes: one goes on for long, one is short. */
const PAGES = { at: { x: 14_000, y: 240 }, names: ["Harbour", "Piers"] } as const;
/** A low one with the same notes, apart from all others. */
const SHELF = { at: { x: 8310, y: 165 }, names: ["Shelf"] } as const;
const NOTES = ["Found while using it", "For Pi: small things to pass on", "Defrag: the plan", "Plugin or app?"];
const CREW = ["Sol", "Wren", "Ida", "Mo"];
const LONG = "The window was held open by a timer that nobody cleared. It is closed now, and a test says so.";
/** All that can be zoomed to on a phone and on a desk, each step so much nearer than the one before. */
const [FURTHEST, NEAREST, NEARER] = [0.07, 1.5, 1.05];
const ZOOMS = Array.from(
	{ length: Math.ceil(Math.log(NEAREST / FURTHEST) / Math.log(NEARER)) },
	(_, n) => FURTHEST * NEARER ** n,
);
const round = (corners: Theme["corners"]): Theme => ({ ...flightPlan, corners });
const SQUARE = round({ ...flightPlan.corners, cell: "0px", card: "0px" });
const ROUND = round({ ...flightPlan.corners, cell: "32px", card: "28px" });

/** Hundreds of looks, one after the other: a slow machine needs minutes for them. */
const AS_LONG_AS_IT_TAKES = { timeout: 240_000 };
/** What stands on one card, in pixels of the screen. */
interface Seen {
	readonly zoom: number;
	readonly step: "near" | "glance" | "name" | "mark";
	readonly wide: number;
	readonly high: number;
	readonly corner: number;
	/** How much larger than usual the letters of the browser are. */
	readonly letters: number;
	/** How large its name is, the names of what it holds, the longest of what else it says, and who it is, how it does and what it cost; 0: there is none. */
	readonly name: number;
	readonly held: number;
	readonly words: number;
	readonly small: number;
	/** How far what is nearest to its upper left corner is from both edges; `undefined`: nothing is on it. */
	readonly sign: { readonly x: number; readonly y: number } | null;
	/** The rows one sees all of, how many are cut, how many it says there are besides, and how much is left bare below them. */
	readonly rows: number;
	readonly cut: number;
	readonly more: number;
	readonly bare: number;
	/** How high the last of them is. */
	readonly row: number;
}

/** `lookAt(names, at, zooms)`: goes to `at` in each of `zooms`, one after the other, and says what is on each of the cards. */
const LOOKS = `(() => {
	${KEPT}
	const stage = document.querySelector("${STAGE}");
	const cardOf = window.cardOf = (name) => [...stage.querySelectorAll("[data-kurowire-card], [data-kurowire-cell], [data-kurowire-group]")]
		.find((each) => [each.dataset.kurowireName, each.dataset.kurowireCellName, each.dataset.kurowireGroupName].includes(name) || each.getAttribute("aria-label")?.startsWith(name + ","));
	/** What only hosts another thing's page, and what one links a card by. */
	const NOT_OURS = "[data-canvas-surface] *, [data-kurowire-port], [data-kurowire-port] *, [data-kurowire-stubs] *, [data-kurowire-row-acts] *";
	const isShown = (element, card) => {
		for (let each = element; each && each !== card; each = each.parentElement) {
			const { display, visibility, opacity } = getComputedStyle(each);
			if (display === "none" || visibility === "hidden" || Number(opacity) === 0) return false;
		}
		return true;
	};
	const measured = (name, zoom) => {
		const card = cardOf(name);
		const box = card.getBoundingClientRect();
		const isIn = ({ width, height, left, right, top, bottom }) => width > 1 && height > 1 && left < box.right && right > box.left && top < box.bottom && bottom > box.top;
		/** How much larger than it is styled something is drawn. Not from its own width: a browser says that in whole pixels. */
		const all = box.width / parseFloat(getComputedStyle(card).width);
		const by = (element) => all * (element.currentCSSZoom / card.currentCSSZoom);
		const texts = [], signs = [];
		const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
		for (let node = walk.nextNode(); node; node = walk.nextNode()) {
			const parent = node.parentElement;
			if (node.data.trim() === "" || parent.matches(NOT_OURS) || !isShown(parent, card)) continue;
			const range = document.createRange();
			range.selectNodeContents(node);
			const rect = [...range.getClientRects()].find(isIn);
			if (rect) { texts.push({ says: node.data.trim(), px: parseFloat(getComputedStyle(parent).fontSize) * by(parent), isHeld: parent.closest("[data-row] strong") !== null, isSmall: parent.closest("[data-kurowire-role-of], [data-kurowire-under], [data-kurowire-pill], [data-kurowire-foot]") !== null }); signs.push(rect); }
		}
		for (const svg of card.querySelectorAll("svg")) {
			const rect = svg.getBoundingClientRect();
			if (!svg.matches(NOT_OURS) && isIn(rect) && isShown(svg, card)) signs.push(rect);
		}
		const nearest = signs.map(({ left, top }) => ({ x: left - box.left, y: top - box.top })).sort((a, b) => a.x + a.y - b.x - b.y)[0];
		const others = texts.filter(({ says, isHeld, isSmall }) => says !== name && !isHeld && !isSmall).sort((a, b) => b.says.length - a.says.length);
		const rows = [...card.querySelectorAll("li")].filter((each) => isShown(each, card) && isIn(each.getBoundingClientRect()) && !each.matches("[data-more]"));
		const footOf = (each) => each.getBoundingClientRect().bottom;
		const cut = rows.filter((each) => footOf(each) > box.bottom + 1 || [...each.querySelectorAll("p")].some((words) => footOf(words) > footOf(each) + 2));
		const last = [...card.querySelectorAll("li")].filter((each) => isShown(each, card)).at(-1)?.getBoundingClientRect();
		const more = /^and (\\d+) more$/.exec([...card.querySelectorAll("[data-more]")].find((each) => isShown(each, card))?.textContent.trim() ?? "");
		return {
			zoom, step: card.dataset.far ?? "near", wide: box.width, high: box.height,
			corner: parseFloat(getComputedStyle(card).borderTopLeftRadius) * by(card),
			name: texts.find(({ says }) => says === name)?.px ?? 0, held: texts.find(({ isHeld }) => isHeld)?.px ?? 0, words: others[0]?.px ?? 0, small: texts.find(({ isSmall }) => isSmall)?.px ?? 0,
			letters: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16,
			sign: nearest ?? null, rows: rows.length - cut.length, cut: cut.length, more: Number(more?.[1] ?? 0), bare: rows.length > 0 ? box.bottom - last.bottom : 0, row: last?.height ?? 0,
		};
	};
	const pictures = async (many) => { for (let n = 0; n < many; n++) await new Promise((done) => requestAnimationFrame(done)); };
	/** With less motion Pi has all of a page change within a millisecond, one after the other what is within each other. */
	const changes = (name) => cardOf(name).getAnimations({ subtree: true }).some((each) => each.effect.getTiming().iterations !== Infinity);
	window.lookAt = async (names, at, zooms) => {
		const camera = studioKept((one) => typeof one.zoomBy === "function");
		const seen = names.map(() => []);
		for (const zoom of zooms) {
			camera.jump({ x: at.x - camera.size.width / 2 / zoom, y: at.y - camera.size.height / 2 / zoom, zoom });
			await pictures(3);
			for (let n = 0; n < 20 && names.some(changes); n++) await pictures(1);
			for (const [n, name] of names.entries()) seen[n].push(measured(name, zoom));
		}
		return seen;
	};
})()`;

/** As the letters from afar are told how far away one is only by steps of 5%. */
const ABOUT = 1.06;
/** As one comes nearer by one step. */
type Pair = readonly [was: Seen, now: Seen];
const where = ({ zoom, wide, step }: Seen): string => `at ${wide.toFixed(0)} wide (${step}, zoom ${zoom.toFixed(3)})`;
const px = (value: number): string => value.toFixed(1);

const LETTERS = { name: "name", held: "names of what it holds", words: "words", small: "role" };
/** Its letters never shrink, and grow no faster than the card. */
function letterFault([was, now]: Pair, what: keyof typeof LETTERS): string | undefined {
	const [from, to] = [was[what], now[what]];
	if (from === 0 || to === 0) {
		return undefined;
	}
	const how = (to < from / ABOUT && "shrinks") || (to > ((from * now.zoom) / was.zoom) * ABOUT && "jumps");
	return how ? `its ${LETTERS[what]} ${how} from ${px(from)} to ${px(to)} ${where(now)}` : undefined;
}
/** Its corner gets larger with it, evenly. */
const cornerFault = ([was, now]: Pair): string | undefined =>
	now.corner > (was.corner * now.zoom) / was.zoom + 0.4 || now.corner < was.corner - 0.4
		? `its corner goes from ${px(was.corner)} to ${px(now.corner)} ${where(now)}`
		: undefined;
/** What is clear at its edges: 8 at 110 wide, 16 from 288 on, and more for a round corner. */
const edgeOf = ({ wide: all, corner, letters }: Seen): number => {
	const wide = all / letters;
	return 0.3 * corner + Math.min(8, Math.max(3, (wide * 8) / 110)) + Math.min(8, Math.max(0, (wide - 110) * 0.045));
};
/** What is on it keeps clear of its corner; a pixel less, as a line of letters is a little higher than they are. */
const edgeFault = (one: Seen): string | undefined =>
	one.sign !== null && Math.min(one.sign.x, one.sign.y) < edgeOf(one) - 1
		? `its sign is ${px(one.sign.x)} and ${px(one.sign.y)} from the edges, with a corner of ${px(one.corner)}, ${where(one)}`
		: undefined;
/** What it holds is there whole, and fills it, unless its rows are as far apart as they get. */
function rowFault(one: Seen): string | undefined {
	if (one.cut > 0) {
		return `rows cut: ${one.cut}, ${where(one)}`;
	}
	// The faces of a cell too low for rows stand in one line.
	return one.held > 0 && one.bare > 0.5 * edgeOf(one) + 3 && one.row < 75
		? `${px(one.bare)} bare below its rows, ${where(one)}`
		: undefined;
}

/** The first two of `all`, and how many more there are. */
function few(name: string, all: readonly (string | undefined)[]): readonly string[] {
	const faults = all.filter((each) => each !== undefined);
	const more = faults.length > 2 ? [`${name}: … and ${faults.length - 2} more like that`] : [];
	return [...faults.slice(0, 2).map((each) => `${name}: ${each}`), ...more];
}
/** What isn't as it should be on card `name` as one comes nearer, through `seen`. */
function faultsOf(name: string, seen: readonly Seen[]): readonly string[] {
	const pairs = seen.slice(1).map((now, n): Pair => [sure(seen[n]), now]);
	return [
		...(["name", "held", "words", "small"] as const).flatMap((what) =>
			few(
				name,
				pairs.map((pair) => letterFault(pair, what)),
			),
		),
		...few(name, pairs.map(cornerFault)),
		...few(name, seen.map(edgeFault)),
		...few(name, seen.map(rowFault)),
	];
}

for (const form of ["phone", "tablet", "desk"] as const) {
	describe(`a card as one zooms, on a ${form}`, { skip: BROWSER_SKIP }, () => {
		let d: Desk;
		let h: Hands;
		const looks = async (
			{ at, names }: { readonly at: Point; readonly names: readonly string[] },
			some: readonly number[],
		) => {
			const seen = await h.js<readonly (readonly Seen[])[]>(
				`lookAt(${JSON.stringify(names)}, ${JSON.stringify(at)}, ${JSON.stringify(some)})`,
			);
			return new Map(names.map((name, n) => [name as string, seen[n] as readonly Seen[]]));
		};
		/** On a desk this is about what a card says from afar. Near, what it holds is drawn at the grid's own size. */
		const isAsked = ({ step }: Pick<Seen, "step">) => form === "phone" || step !== "near";
		const zooms = form === "phone" ? ZOOMS : ZOOMS.filter((zoom) => zoom < 0.9);
		const faultsIn = async (some: readonly number[]) => {
			const all: string[] = [];
			await inTurn(Object.values(CROWDS), async (crowd) => {
				for (const [name, seen] of await looks(crowd, some)) {
					all.push(...faultsOf(name, seen.filter(isAsked)));
				}
			});
			return all;
		};

		before(async () => {
			d = await desk({ [form]: true });
			({ h } = d);
			const { w } = d;
			const ann = await w.add("Ann", [LONG], { x: -430, y: -530, role: "Engineer" });
			await w.add("Boss", ["ok"], { x: 10, y: -350, h: 340, operator: true, role: "Operator" });
			const bob = await w.add("Bob", [LONG], { x: 4010, y: 10, h: 340, role: "Tester" });
			let cell = "";
			await w.as(async ({ edit }, ctx) => {
				await edit.addNote({ name: "Plan", text: `# Plan\n\n${LONG}`, x: -350, y: 10, w: 340, h: 300 }, ctx);
				const notes: string[] = [];
				await inTurn(NOTES, async (name) => {
					notes.push(
						(await edit.addNote({ name, text: `# ${name}\n\n${LONG}`, x: 10, y: 10, w: 340, h: 300 }, ctx)).id,
					);
				});
				const { id: group } = await edit.groupNotes({ notes, name: "Reference" }, ctx);
				const low: string[] = [];
				await inTurn(NOTES, async (name) => {
					low.push((await edit.addNote({ name, text: "", x: 8000, y: 0, w: 340, h: 300 }, ctx)).id);
				});
				const { id: shelf } = await edit.groupNotes({ notes: low, name: "Shelf" }, ctx);
				const { id } = await edit.makeCell({ name: "Crew", members: [], x: 3650, y: -310 }, ctx);
				cell = id;
				await inTurn(CREW, (name) => edit.addAgent({ name, cell }, ctx));
				const boxes = [
					{ id: group, x: 10, y: 10, w: 620, h: 716 },
					{ id: shelf, x: 8000, y: 0, w: 620, h: 330 },
					{ id: cell, x: 3570, y: -430, w: 420, h: 420 },
				];
				await edit.place({ boxes }, ctx);
			});
			const by = { kind: "person", person: w.owner.person } as const;
			const made = await w.asServer(async (ctx) => {
				const things = await ctx.get(Things, {});
				const board = await makeThing(things, BoardKind, { workspace: w.home, name: "Sketch", input: {}, by }, ctx);
				const input = { html: "<button>Roll</button>" };
				const widget = await makeThing(things, WidgetKind, { workspace: w.home, name: "Dice", input, by }, ctx);
				return { board: board.thing, widget: widget.thing };
			});
			await w.as(async ({ edit }, ctx) => {
				const at = { sector: "core", w: 420, h: 420 };
				await edit.pin({ ...at, thing: made.board, kind: BoardKind.name, name: "Sketch", x: 4010, y: -430 }, ctx);
				await edit.pin({ ...at, thing: made.widget, kind: WidgetKind.name, name: "Dice", x: 3570, y: 10 }, ctx);
			});
			// The last one in it, and the only one at work.
			const kit = await w.add("Kit", [call("bash", { command: "sleep 900" })], { cell });
			await w.tell(kit, "Look after it");
			const eve = await w.add("Eve", [call("ask_person", ASKS), "I wait."], { x: 12_000, y: 0 });
			const vera = await w.add(
				"Vera",
				[call("report_status", { steps: STEPS, done: 1 }), call("bash", { command: "sleep 900" })],
				{
					x: 12_500,
					y: 0,
				},
			);
			const plan = call("report_status", { steps: STEPS, done: 1 });
			const tall = { y: 600, h: 900 };
			const asks = (to: string) => assign([{ to, title: "Measure it", details: "Measure it" }]);
			await w.add("Olu", ["Measured."], { x: 16_000, y: 0 });
			const noa = await w.add("Noa", [plan, asks("Kit"), "Kit measures it."], {
				...tall,
				x: 12_000,
				operator: true,
			});
			const rae = await w.add(
				"Rae",
				[plan, asks("Olu"), "Olu measures it.", call("bash", { command: "sleep 900" })],
				{
					...tall,
					x: 12_500,
					operator: true,
				},
			);
			await w.as(async ({ edit }, ctx) => {
				const at = { y: 0, w: 340, h: 480 };
				const [long, short] = [
					`# Harbour\n\n**Boats** leave from here. They come back at night.\n\n## Hours\n\n${`${LONG}\n\n`.repeat(12)}`,
					"# Piers\n\nTwo of them.\n\n- North\n- [ ] South",
				];
				await edit.addNote({ ...at, name: "Harbour", text: long, x: 13_650 }, ctx);
				await edit.addNote({ ...at, name: "Piers", text: short, x: 14_010 }, ctx);
			});
			const ulf = await w.add(
				"Ulf",
				[call("ask_person", { ...ASKS, meanwhile: "The door" }), call("bash", { command: "sleep 900" })],
				{ x: 18_000, y: 0 },
			);
			await w.tell(ulf, "Close the window");
			await w.tell(noa, "Close the window");
			await w.tell(rae, "Close the window");
			await w.tell(eve, "Close the window");
			await w.tell(vera, "Close the window");
			await w.tell(ann, "Close the window");
			await w.tell(bob, "Close the window");
			await w.heard(ann, /a test says so/u);
			await w.heard(bob, /a test says so/u);
			await h.there(`${STAGE} [data-kurowire-card]`);
			// A face that hops would come nearer to the edge than it stands.
			const features = [{ name: "prefers-reduced-motion", value: "reduce" }];
			await h.page.browser.call("Emulation.setEmulatedMedia", { features });
			await h.js(LOOKS);
			// Once near each: what is read of a card near is there then.
			await inTurn([CROWDS.second, CROWDS.first], async (crowd) => {
				await looks(crowd, [1]);
				await h.says(`${STAGE} [data-kurowire-name="${crowd.talks}"]`, "a test says so");
			});
		});
		after(() => d?.close());

		/** Each card on its way near and away again, by its zooms from the furthest on. Gone through once. */
		let both: Promise<(readonly [string, Record<"near" | "away", readonly Seen[]>])[]> | undefined;
		const there = () => {
			both ??= (async () => {
				const way = [...zooms, ...zooms.toReversed()];
				const all = [...(await looks(CROWDS.first, way)), ...(await looks(CROWDS.second, way))];
				const half = zooms.length;
				return all.map(([name, seen]) => [
					name,
					{ near: seen.slice(0, half), away: seen.slice(half).toReversed() },
				]);
			})();
			return both;
		};
		const isSound = (faults: readonly string[]) => assert.equal(faults.length, 0, `\n${faults.join("\n")}\n`);
		it(
			"has letters that never shrink as it comes nearer, a corner that goes along, and nothing in that",
			AS_LONG_AS_IT_TAKES,
			async () => {
				isSound((await there()).flatMap(([name, { near }]) => faultsOf(name, near.filter(isAsked))));
				await noErrors(h);
			},
		);
		it("is as even on its way away, and says as much for a little longer", async () => {
			isSound(
				(await there()).flatMap(([name, { near, away }]) => {
					const later = near.filter(({ step }, n) => step !== away[n]?.step).length;
					const isLater = later > 0 && later <= 6;
					const same = isLater ? [] : [`${name}: at ${later} zooms it is another one on its way away`];
					return [...same, ...faultsOf(name, away.filter(isAsked))];
				}),
			);
		});
		it("keeps what is on it out of its corner, be that square or very round", AS_LONG_AS_IT_TAKES, async () => {
			const some = zooms.filter((_, n) => n % 3 === 0);
			try {
				await inTurn([SQUARE, ROUND], async (theme) => {
					await h.js(wears(theme));
					isSound(await faultsIn(some));
				});
			} finally {
				await h.js(wears(undefined));
			}
		});

		it("shows of what a card holds whole rows only, and says how many more there are", async () => {
			const [[, seen]] = [...(await looks(SHELF, zooms))] as [[string, readonly Seen[]]];
			const some = seen.filter(isAsked).filter(({ rows }) => rows > 0);
			for (const one of some) {
				assert.equal(one.rows + one.more, NOTES.length, where(one));
				assert.notEqual(one.more, 1, `one more ${where(one)}`);
			}
			assert.ok(some.some(({ more }) => more > 0) && some.some(({ more }) => more === 0));
			// Too low for any: how many they are stands beside its sign.
			await looks(SHELF, [137 / 620]);
			assert.match(await h.js<string>(`cardOf("Shelf").textContent`), /4 notes/u);
		});
		/** What stands below the names of what card `name` holds. */
		const saidOn = (name: string) =>
			`[...cardOf("${name}").querySelectorAll("[data-row] p")].map((each) => each.textContent)`;
		it("says what each note of a group begins with", async () => {
			await looks(CROWDS.first, [280 / 620]);
			const begun = `${saidOn("Reference")}.filter((each) => each.startsWith("The window was held"))`;
			await h.see(`${begun}.length === ${NOTES.length}`);
		});
		it("says what a note begins with, and on an agent what it answered, asks or has done of its plan", async () => {
			const says = (name: string, words: string) => h.see(`cardOf("${name}").textContent.includes("${words}")`);
			await looks(CROWDS.first, [160 / 420]);
			await says("Ann", LONG.slice(0, 40));
			await says("Plan", LONG.slice(0, 40));
			await looks(TALKS, [150 / 420]);
			await says("Eve", "Shall it stay open at night?");
			await h.see(`cardOf("Vera").querySelector('[data-step="next"]')?.textContent === "${STEPS[1]}"`);
			// Who needs one says it in that colour, whatever else is said around it.
			const colour = (name: string) =>
				h.js<string>(
					`getComputedStyle(cardOf("${name}").querySelector("[data-comes][data-tone], [data-kurowire-answer]")).color`,
				);
			assert.notEqual(
				await colour("Eve"),
				await h.js(`getComputedStyle(cardOf("Eve").querySelector("strong")).color`),
			);
		});
		it("has what an agent said last below its plan while it waits, and on its way while it works", async () => {
			await looks(SAY, [180 / 420]);
			const below = (name: string) => `cardOf("${name}").querySelector("ol ~ [data-kurowire-said]")?.textContent`;
			await h.see(`${below("Noa")} === "Kit measures it."`);
			await h.see(`${below("Rae")} === "Olu measures it."`);
			await h.see(`cardOf("Rae").textContent.includes("$ sleep 900")`);
			assert.match(await h.js<string>(`cardOf("Noa").textContent`), /Waiting on Crew/u);
		});
		it("says what an agent asks while it goes on with something else, in the place of what it was asked", async () => {
			await looks(CALLS, [180 / 420]);
			await h.see(`cardOf("Ulf").querySelector("[data-kurowire-job]")?.textContent === "Asks you: The window"`);
			await h.see(`cardOf("Ulf").textContent.includes("$ sleep 900")`);
			// On a desk it is pressed right there. On a phone the card is one press.
			const OPEN = "[data-kurowire-here]";
			if (form !== "phone") {
				await h.click(`[data-kurowire-name="Ulf"] [data-kurowire-job] [data-kurowire-answer]`);
				await h.says(OPEN, "Shall it stay open at night?");
				await h.key("Escape");
				await h.gone(OPEN);
			}
		});
		it("sets a note as it is written, and fades out where that goes on, there alone", async () => {
			await looks(PAGES, [180 / 420]);
			const blocks = (name: string) =>
				`[...cardOf("${name}").querySelectorAll("[data-kurowire-beginning] [data-kind]")].map((each) => each.dataset.kind + ": " + each.textContent)`;
			await h.see(`${blocks("Harbour")}.length > 3 && ${blocks("Piers")}.length === 3`);
			assert.deepEqual(await h.js(blocks("Piers")), ["text: Two of them.", "entry: North", "open: South"]);
			assert.deepEqual((await h.js<string[]>(blocks("Harbour"))).slice(0, 3), [
				"text: Boats leave from here. They come back at night.",
				"heading: Hours",
				`text: ${LONG}`,
			]);
			// What fades is a sheet over the end, as high as all of it where the text goes on beyond that.
			const fades = (name: string) =>
				h.js<boolean>(`(() => {
					const all = cardOf("${name}").querySelector("[data-kurowire-beginning]");
					return parseFloat(getComputedStyle(all, "::after").height) > parseFloat(getComputedStyle(all).height) - 1;
				})()`);
			assert.deepEqual([await fades("Harbour"), await fades("Piers")], [true, false]);
		});
		it("asks in its own words from wherever one looks, once there is room for them", async () => {
			const words = "Shall it stay open at night?";
			// On a desk its card is read from half of the grid's own size on, and has the form there.
			for (const zoom of form === "phone"
				? [110 / 420, 150 / 420, 210 / 420, 1]
				: [110 / 420, 150 / 420, 195 / 420]) {
				await looks(TALKS, [zoom]);
				await h.see(`cardOf("Eve").textContent.includes(${JSON.stringify(words)})`);
			}
		});
		it("has who is in a cell in the order it has near, and who is at work among them where not all have room", async () => {
			/** Until it shows as many of them as `some` says, by their names or by their faces: who that is. */
			const shows = async (zoom: number, some: string) => {
				const names = `[...cardOf("Crew").querySelectorAll("li[title]")].map((each) => each.title)`;
				await looks(CROWDS.second, [zoom]);
				await h.see(`(({ length }) => ${some})(${names})`);
				return await h.js<string[]>(names);
			};
			assert.deepEqual(await shows(200 / 420, "length === 5"), [...CREW, "Kit"]);
			assert.equal((await shows(96 / 340, "length > 0 && length < 5")).at(-1), "Kit");
		});
		if (form !== "phone") {
			return;
		}
		/** The middle of the row or the name on the map that says `words`. */
		const onCard = async (selector: string, words: string): Promise<Point> =>
			h.at(text(`${STAGE} ${selector}`, words));
		it("says what each agent of a cell does, or what it is", async () => {
			await looks(CROWDS.second, [1]);
			await h.see(`${saidOn("Crew")}.at(-1) === "$ sleep 900"`);
			assert.deepEqual(
				(await h.js<string[]>(saidOn("Crew"))).slice(0, -1),
				CREW.map(() => "Agent"),
			);
		});
		it("opens the note whose row one taps in a group, all of them by its name, and those from a row too low for a finger", async () => {
			const [, second] = NOTES;
			const row = sure(second);
			const isOpen = "[data-kurowire-page]:not([inert]) [data-kurowire-trail]";
			const list = text("[data-kurowire-page]:not([inert]) button", row);
			const back = async () => {
				await h.js("history.back()");
				await h.gone("[data-kurowire-page]");
			};
			await looks(CROWDS.first, [300 / 620]);
			await h.tap(await onCard("[data-row] strong", row));
			await h.says(isOpen, row);
			// One that was tapped on the map leads back to that, not to the list one never saw.
			await h.tap(await h.at("[data-kurowire-back]"));
			await h.gone("[data-kurowire-page]");
			await h.tap(await onCard("[data-kurowire-group] header strong", "Reference"));
			await h.there(list);
			assert.equal(await h.has(isOpen), false);
			await back();
			await looks(CROWDS.first, [150 / 620]);
			await h.tap(await onCard("[data-row] strong", row));
			await h.there(list);
			assert.equal(await h.has(isOpen), false);
			// The same rows inside, each with what it begins with.
			await h.see(
				`document.querySelectorAll("[data-kurowire-page]:not([inert]) button small").length === ${NOTES.length}`,
			);
			await h.says("[data-kurowire-page]:not([inert]) button small", "The window was held");
			await back();
			await noErrors(h);
		});
		it("is as even with letters half as large again, and says less then", async () => {
			const larger = (by: string) => h.js(`document.documentElement.style.setProperty("font-size", "${by}")`);
			const some = ZOOMS.filter((_, n) => n % 2 === 0);
			try {
				await larger("24px");
				const seen = await looks(CROWDS.first, some);
				isSound([...seen].flatMap(([name, all]) => faultsOf(name, all)));
				const named = seen.get("Ann")?.find(({ step }) => step === "name");
				assert.ok(named !== undefined && named.wide > 65 && named.name > 15, JSON.stringify(named));
			} finally {
				await larger("");
			}
		});
		it("fades in what is new at a step, and not its head; at once for who wants less motion", async () => {
			const motion = (value: string) =>
				h.page.browser.call("Emulation.setEmulatedMedia", {
					features: [{ name: "prefers-reduced-motion", value }],
				});
			/** What moves on Ann's card as one comes near enough to read, and for how long. */
			const moves = async () => {
				await looks(CROWDS.first, [0.4]);
				// What came there has faded in by then.
				await nap(200);
				return h.js<{ what: string; ms: number }[]>(`(async () => {
					const camera = studioKept((one) => typeof one.zoomBy === "function");
					const { width, height } = camera.size;
					camera.jump({ x: -width / 1.4, y: -height / 1.4, zoom: 0.7 });
					for (let n = 0; n < 30; n++) {
						await new Promise((done) => requestAnimationFrame(done));
						const all = document.getAnimations().filter(({ effect }) => cardOf("Ann").contains(effect.target) && effect.getKeyframes().some((each) => "opacity" in each) && effect.target.closest("[data-kurowire-mood]") === null);
						if (all.length > 0) return all.map(({ effect }) => ({ what: effect.target.closest("header") ? "head" : effect.target.dataset.comes === "" ? "new" : effect.target.className, ms: effect.getTiming().duration }));
					}
					return [];
				})()`);
			};
			try {
				await motion("no-preference");
				assert.deepEqual(await moves(), [{ what: "new", ms: 120 }]);
				await motion("reduce");
				assert.deepEqual(await moves(), []);
			} finally {
				await motion("reduce");
			}
		});
	});
}
