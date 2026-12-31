// How much a card says, by how large it is on the screen. All of it stands here, for the desk and for the phone, so that each step
// ends where the next one begins: nothing on a card gets smaller as one comes nearer, or larger as one goes away. How large its
// letters, its corner and its edge are between two steps is said in the stylesheets, by the same numbers. Pure, in pixels of the
// screen for letters of the usual size.

import type { Box } from "../geometry.ts";

/** `near`: what it holds; from afar, `glance`: who it is and what that does; `name`: that alone; `mark`: nothing but its colour. */
export type Level = "near" | "glance" | "name" | "mark";
type Size = Pick<Box, "w" | "h">;

/** How large a card is on the screen from which on it says so much. */
const FROM = {
	/** A finger hits it, and a name has room for five letters. */
	name: { w: 46, h: 22 },
	/** What it does has room for a dozen letters in a line. */
	glance: { w: 90, h: 44 },
	/** Thirty letters in a line: one can read what was said last. */
	near: { w: 200, h: 0 },
} as const satisfies Readonly<Record<Exclude<Level, "mark">, Size>>;
/** Letters larger than so much take no more room to be read: the screen of a phone isn't wider. */
const LARGEST = 1.6;
/** From so wide on a name stands beside its sign, and what a card holds in rows below that. */
const WIDE = 130;
/**
 * From how much of the grid's own size on a desk shows what a card holds, however large that is: from where that has letters as large
 * as the card had until then. In rows they are smaller. A picture is seen from half of that size on, a board or a widget; and so
 * does the one that is chosen show it: one writes there.
 */
const HOLDS_FROM = { one: 0.69, several: 0.8, picture: 0.5, chosen: 0.5 };
/** What a card is for that: with one thing in it or several, or a picture; and whether it is the one that is chosen. */
export type Which = keyof typeof HOLDS_FROM;
export const HALF = HOLDS_FROM.chosen;
/** On its way away a card says as much until it is so much smaller: where a view rests right on a step it would go back and forth. */
const STAYS = 0.94;

const NEARER = ["mark", "name", "glance", "near"] as const satisfies readonly Level[];
const isAsFar = (was: Level | undefined, level: Level): boolean =>
	was !== undefined && NEARER.indexOf(was) >= NEARER.indexOf(level);

/** How far away one looks from: `letters`: how much larger than usual they are; `was`: what the card said last. */
export interface Distance {
	readonly zoom: number;
	readonly letters: number;
	readonly was?: Level | undefined;
}

/** What there is room for on a card of that size. */
export function levelOn({ w, h }: Size, { zoom, letters, was }: Distance): Level {
	const has = (level: keyof typeof FROM): boolean => {
		// Larger letters need more room, as if the card were that much smaller.
		const by = (isAsFar(was, level) ? STAYS : 1) * (level === "near" ? Math.min(letters, LARGEST) : letters);
		return w * zoom >= FROM[level].w * by && h * zoom >= FROM[level].h * by;
	};
	return (["near", "glance", "name"] as const).find(has) ?? "mark";
}

/** The same on a desk. */
export function levelAtDesk(size: Size, from: Distance, which: Which): Level {
	if (from.zoom >= HOLDS_FROM[which] * (from.was === "near" ? STAYS : 1)) {
		return "near";
	}
	const level = levelOn(size, from);
	return level === "near" ? "glance" : level;
}

/** Whether a card is wide enough for a name beside its sign; `was`: whether it was. */
export const isWide = ({ w }: Size, { zoom, letters }: Distance, was: boolean): boolean =>
	(w * zoom) / letters >= WIDE * (was ? STAYS : 1);

/** How high a card is for one line of what it does, and for its role and a second line. */
const HIGH = { line: 68, more: 100 };
/** How much of a glance there is room for by how high a card is: a `flat` one has the least. */
export type Room = "full" | "low" | "flat";
export function roomOn({ h }: Pick<Size, "h">, { zoom, letters }: Distance): Room {
	const high = (h * zoom) / letters;
	if (high < HIGH.line) {
		return "flat";
	}
	return high < HIGH.more ? "low" : "full";
}

/** What is clear at each edge: a part of how wide the card is, from 3 to 6; and how much more of it a round corner takes. */
const EDGE = { part: 0.08, least: 3, most: 6, of: 0.6 };
/** The least a corner is, where the theme has one. */
const CORNER = 3;
const edgeAt = (corner: number, w: number, { zoom, letters }: Distance): number => {
	const clear = Math.min(EDGE.most, Math.max(EDGE.least, ((w * zoom) / letters) * EDGE.part));
	return clear + EDGE.of * Math.min(corner, Math.max(CORNER, corner * zoom));
};

/** How wide a letter of a glance is, more or less: lines are counted before they are drawn, never measured. */
const LETTER = 5.7;
const linesOf = (letters: number, wide: number, each: number): number =>
	Math.ceil((letters * each) / Math.max(each, wide));

/** What an agent's card says from afar below its head, in letters: what it was asked, and how many lines what came of that may take. */
export interface Said {
	readonly asked: number;
	/** In how many lines that may stand at most. */
	readonly most?: number;
	/** `FULL`: all that is left. */
	readonly came: number;
}
/** More lines of one thing nobody reads from there. */
export const FULL = 24;
/** What it was asked has so many lines where little came of it, and where a lot did: then it has a third of all. */
const ASKED = { most: 6, few: 3 };
/** How `lines` are shared: what came of it has most of them where that is a lot, else what was asked has what it needs. */
function shared(
	lines: number,
	wide: number,
	{ asked, most = ASKED.most, came }: Said,
): readonly [asked: number, came: number] {
	const all = Math.max(0, Math.floor(lines));
	const needs = linesOf(asked, wide, LETTER);
	const third = Math.min(ASKED.few, Math.max(1, Math.floor(all / ASKED.few)));
	const has = Math.min(needs, all, most, Math.max(0, came === FULL ? third : all - came));
	// The first words of a line say nothing: it is there whole, or in two lines at least.
	const first = has === 1 && needs > 1 ? 0 : has;
	return [first, Math.min(came, all - first)];
}

/**
 * What an agent's card on a phone has beside those lines: its head, its name below its face where it is narrow, and its plan; and
 * how high a line is.
 */
const PHONE = { beside: 46, narrow: 21, plan: 9, line: 13.75 };
/**
 * In how many lines an agent's card on a phone says what it was asked, and what came of that, as `2 5`. That comes first there, and
 * is all that has room on a narrow card. `plan`: how far it is stands at the foot.
 */
export function glanceOn(
	{ w, h }: Size,
	{ zoom, letters }: Distance,
	{ corner, plan, asked, came }: Said & { readonly corner: number; readonly plan: boolean },
): string {
	const edges = 2 * edgeAt(corner, w, { zoom, letters });
	const isNarrow = (w * zoom) / letters < WIDE;
	const beside = PHONE.beside + (isNarrow ? PHONE.narrow : 0) + (plan ? PHONE.plan : 0);
	const lines = (h * zoom - edges - beside * letters) / (PHONE.line * letters);
	return shared(lines, (w * zoom - edges) / letters, { asked: isNarrow || lines < 2 ? 0 : asked, came }).join(" ");
}

/**
 * What an agent's card has on a desk beside what it was asked and what came of that, by how large it is: its head and its foot; its head
 * alone; or on a narrow one its face, and its name below that. `beside`: how high that is, with what is clear between them.
 */
const DESK = {
	all: { from: 120, beside: 76 },
	low: { beside: 53 },
	narrow: { beside: 61 },
};
/** How high a line is there, and with what is clear above it one more that says what the agent does this minute. */
const DESK_LINE = 15.6;
const STEP = 22;
/** From so wide on how it does stands beside its name in a word, too. */
const WORDY = 190;
/**
 * Which of these it has, in how many lines what it was asked and what came of that, and whether how it does has room for its word, as
 * `all 2 5 1`. `works`: it says what it does now, too.
 */
export function saysOn(
	{ w, h }: Size,
	{ zoom, letters }: Distance,
	{ corner, works, ...said }: Said & { readonly corner: number; readonly works: boolean },
): string {
	const [high, wide] = [(h * zoom) / letters, (w * zoom) / letters];
	const edges = (2 * edgeAt(corner, w, { zoom, letters })) / letters;
	const isAll = high >= DESK.all.from && wide >= WIDE;
	const has = (isAll && "all") || (wide < WIDE ? "narrow" : "low");
	const lines = (high - edges - DESK[has].beside - (works && isAll ? STEP : 0)) / DESK_LINE;
	return [has, ...shared(lines, wide - edges, said), Number(wide >= WORDY)].join(" ");
}

/**
 * A question on a desk with its answers below it as buttons, in pixels: a button is so much wider than its letters, and more where it
 * is suggested; how far it is to the next, how high a line of them is with what is clear above it, and how much higher for each
 * further line of its own; and the line that sends.
 */
const ANSWERS = { beside: 17, hint: 15, apart: 5, line: 28, more: 14, foot: 31 };
/** For a finger each of these lines is so much higher. */
const FINGER = 15;
/** A line ends before the word that has no room in it: so words take that much more than their letters. */
const BREAKS = 1.12;
/** A question with something to pick, in letters; `more`: what else one should know before one answers. */
export interface Asking {
	readonly question: number;
	readonly more: number;
	readonly choices: readonly { readonly letters: number; readonly isSuggested: boolean }[];
}
/**
 * In how many lines a question may stand on its card where all of it has room together with each of its answers, and what else one
 * should know: that is there whole, or left out. `[0, 0]`: one can't answer there. `lines`: how many have room.
 */
export function answersOn(
	{ w }: Size,
	{ zoom, letters }: Distance,
	{
		corner,
		lines,
		question,
		more,
		choices,
		isFinger = false,
	}: Asking & { readonly corner: number; readonly lines: number; readonly isFinger?: boolean },
): readonly [asks: number, tells: number] {
	const wide = (w * zoom - 2 * edgeAt(corner, w, { zoom, letters })) / letters;
	const takes = (count: number, within = wide): number => Math.ceil((count * LETTER * BREAKS) / Math.max(1, within));
	const [line, foot] = [ANSWERS.line, ANSWERS.foot].map((each) => each + (isFinger ? FINGER : 0)) as [number, number];
	let [high, at] = [line + foot, 0];
	for (const { letters: many, isSuggested } of choices) {
		const beside = ANSWERS.beside + (isSuggested ? ANSWERS.hint : 0);
		const width = Math.min(wide, many * LETTER + beside);
		if (at > 0 && at + width > wide) {
			high += line;
			at = 0;
		}
		at += width + ANSWERS.apart;
		high += (takes(many, wide - beside) - 1) * ANSWERS.more;
	}
	const room = Math.floor(lines - high / DESK_LINE);
	const [asks, tells] = [takes(question), takes(more)];
	if (asks > room) {
		return [0, 0];
	}
	return asks + tells > room ? [room, 0] : [room - tells, tells];
}

/**
 * What stands beside a name: its sign and what is at its end, or its `sign` alone; or on a narrow card above it. How many lines it goes
 * on for at most, how high a line is for its size, and its sign with what is clear below that. `small`: how large it is up to 90 wide.
 */
const NAME = { beside: 44, sign: 24, above: 1.55, most: 2, high: 1.25, small: 11 };
/** How wide a letter of a name is for its size, more or less: narrow ones and the space between words, wide ones, capitals, the others. */
const NARROW = /[\s.,:;'’!|()[\]fijlrtI1-]/u;
const BROAD = /[mwMW@%—]/u;
const CAPITAL = /\p{Lu}/u;
const WIDTHS = { narrow: 0.35, broad: 0.95, capital: 0.71, usual: 0.6 };
const widthOf = (letter: string): number =>
	(NARROW.test(letter) && WIDTHS.narrow) ||
	(BROAD.test(letter) && WIDTHS.broad) ||
	(CAPITAL.test(letter) ? WIDTHS.capital : WIDTHS.usual);
const wordWidth = (word: string): number => word.split("").reduce((all, letter) => all + widthOf(letter), 0);
/** In how many lines `name` stands in so much room, that many times as wide as its letters are large. No word is broken. */
function wrapped(name: string, room: number): number {
	let [lines, at] = [1, 0];
	for (const width of name.split(" ").map((word) => Math.min(room, wordWidth(word)))) {
		const next = at === 0 ? width : at + WIDTHS.narrow + width;
		if (next > room) {
			lines += 1;
		}
		at = next > room ? width : next;
	}
	return lines;
}
/** So much smaller a name may be for its longest word, and how wide the dots are that stand for the rest of one. */
const SMALLER = 0.86;
const DOTS = 0.9;
/** As many of the letters of `word` as have so much room, with dots for the others. */
function shortenedTo(room: number, word: string): string {
	if (wordWidth(word) <= room) {
		return word;
	}
	let at = DOTS;
	const letters = word.split("").findIndex((letter) => {
		at += widthOf(letter);
		return at > room;
	});
	return `${word.slice(0, letters)}…`;
}
/**
 * How `name` stands in `wide` with letters of `size`, with no word broken: they are a little smaller where its longest word has no
 * room (`by`), and what has none even so ends with dots.
 */
function inWords(name: string, size: number, wide: number): { readonly by: number; readonly said: string } {
	const words = name.split(" ");
	const by = Math.min(1, Math.max(SMALLER, wide / size / Math.max(...words.map(wordWidth))));
	return { by, said: words.map((word) => shortenedTo(wide / size / by, word)).join(" ") };
}
/** The same for the name of a card from how far one sees it, as `0.9 Timetables…`. `beside`: what stands beside it, in pixels. */
export function nameOn(
	{ w }: Size,
	{ zoom, letters }: Distance,
	{
		corner,
		name,
		how,
	}: { readonly corner: number; readonly name: string; readonly how: "alone" | "below" | "beside" | "beside both" },
): string {
	const [wide, edge] = [(w * zoom) / letters, edgeAt(corner, w, { zoom, letters }) / letters];
	const isBeside = how === "beside" || how === "beside both";
	const taken = isBeside ? NAME[how === "beside" ? "sign" : "beside"] : 0;
	const { by, said } = inWords(name, sizeAt(wide), wide - (how === "alone" ? BRIEF.beside : 2) * edge - taken - RIM);
	return `${by.toFixed(2)} ${said}`;
}
/** In how many lines a name has room, `size` pixels large, in `wide`. */
const namedIn = (name: string, size: number, wide: number): number => Math.min(NAME.most, wrapped(name, wide / size));
/** What is clear between the name of what holds several, on a narrow card, and its first row. */
const AIR = 3;
/** How large a name is where it stands below its sign: 11 up to 90 wide, and evenly to 13 at 130, as the stylesheets have it. */
const sizeAt = (wide: number): number =>
	NAME.small + 2 * Math.min(1, Math.max(0, (wide - FROM.glance.w) / (WIDE - FROM.glance.w)));
/** How high its sign is with what is clear below it, and a name of so many lines below that. */
const headAt = (wide: number, named: number): number => sizeAt(wide) * (NAME.above + named * NAME.high);
/**
 * A name where there is room for no more than that: how high a line of it is for its size, how many it goes on for at most, what its
 * sign or its face takes above it, and what is clear below the last line, and on both sides of it as a part of an edge.
 */
const BRIEF = { high: 1.15, most: 3, sign: 1.2, face: 1.65, below: 2.5, beside: 1.5 };
/** What a card's own two edges take of its width. */
const RIM = 2;
/**
 * In how many lines a name has room there, below its `above`. 0: it goes beside that. Less than 0: in so many
 * without it, as it would be cut else and its sign `yields`, with nothing beside that.
 */
export function briefOn(
	{ w, h }: Size,
	{ zoom, letters }: Distance,
	{
		corner,
		name,
		above,
		yields = false,
	}: { readonly corner: number; readonly name: string; readonly above: "sign" | "face"; readonly yields?: boolean },
): number {
	const [wide, edge] = [(w * zoom) / letters, edgeAt(corner, w, { zoom, letters }) / letters];
	const size = sizeAt(wide);
	const room = ((h * zoom) / letters - edge - BRIEF.below) / size;
	const linesIn = (high: number): number => Math.min(BRIEF.most, Math.max(0, Math.floor(high / BRIEF.high)));
	const [below, alone] = [linesIn(room - BRIEF[above]), linesIn(room)];
	const needs = wrapped(name, (wide - BRIEF.beside * edge - RIM) / size);
	return yields && needs > below && alone > below ? -alone : below;
}
/** The name of a note, and what is clear between that and its words. */
const NOTE = { name: 13, below: 6 };
/** In how many lines a note's card says its name, and what it begins with. */
export function noteOn(
	{ w, h }: Size,
	{ zoom, letters }: Distance,
	{ corner, name }: { readonly corner: number; readonly name: string },
): { readonly named: number; readonly lines: number } {
	const edges = 2 * edgeAt(corner, w, { zoom, letters });
	const wide = (w * zoom - edges) / letters;
	const part = Math.min(1, Math.max(0, ((w * zoom) / letters - WIDE) / (READ - WIDE)));
	const isNarrow = (w * zoom) / letters < WIDE;
	const size = isNarrow ? sizeAt((w * zoom) / letters) : NOTE.name;
	const named = namedIn(name, size, wide - (isNarrow ? 0 : NAME.beside));
	const line = HOLDS.line.far + (HOLDS.line.near - HOLDS.line.far) * part;
	const head = (isNarrow ? headAt((w * zoom) / letters, named) : named * size * NAME.high) + NOTE.below;
	const room = (h * zoom - edges) / letters - head;
	return { named, lines: Math.min(FULL, Math.max(0, Math.floor(room / line))) };
}

/** From so wide on what a card holds stands there in letters one reads, in rows as high as a finger needs. */
const READ = 260;
/** How much lower than its place a group lies on the grid: above it look out the edges of two more sheets (`groups/stack.tsx`). */
export const STACK = 24;
/**
 * What a card that holds several has, at 130 wide and from 260 on, in pixels: its head, below what is clear at the edge; in a row
 * what is clear, a name, and a line of words; and how high a row is at least. A note's is high enough for a finger, unless all of
 * them have room as they can just be read; an agent's is there to be seen, by its face.
 */
const HOLDS = {
	head: { far: 18, near: 29 },
	/** How large its own name is. */
	called: { far: 13, near: 16.5 },
	clear: { far: 0, near: 6 },
	name: { far: 15, near: 22 },
	line: { far: 15, near: 17 },
};
const FACE = { far: 20, near: 32 };
const ROW = {
	notes: { hit: { far: 22, near: 44 }, read: { far: 18, near: 30 } },
	agents: { hit: FACE, read: FACE },
};
/** A card lower than that at 260 wide has next to no room for rows a finger hits: it has them lower. */
const LOW = 240;
/** What is clear below the last row. */
const BELOW = 5;

/**
 * How far one face is from the next where a cell has those alone, how high a line of them is, how many lines there are, and what is
 * clear above.
 */
const FACES = { apart: 24, high: 22, lines: 2, below: 9 };
/** How many faces have room on a cell that has none for rows. */
export function facesOn({ w, h }: Size, { zoom, letters }: Distance, corner: number): number {
	const edges = 2 * edgeAt(corner, w, { zoom, letters });
	const [wide, high] = [(w * zoom - edges) / letters, (h * zoom - edges) / letters];
	const below = high - headAt((w * zoom) / letters, 1) - FACES.below;
	const lines = Math.min(FACES.lines, Math.max(0, Math.floor(below / FACES.high)));
	return lines * Math.floor(wide / FACES.apart);
}

/** What a card that holds several shows of them. */
export interface Rows {
	/** In how many lines its own name stands. */
	readonly named: number;
	readonly rows: number;
	/** How many lines of words each has below its name. */
	readonly lines: number;
	/** Whether it has them beside its name instead: there is room for one line alone, and that is wide enough. */
	readonly isBeside: boolean;
	/** Whether how many they are has room beside its name. */
	readonly isCounted: boolean;
}
const NO_ROWS: Rows = { named: NAME.most, rows: 0, lines: 0, isBeside: false, isCounted: true };
/** From so wide on, what an agent does has room beside its name. */
const BESIDE = 180;

/**
 * How many of `many` rows a card shows, each whole and all as high, so that they fill it. Where not all have room the last place says
 * how many more there are. `name`: its own, which comes before all of them, in two lines if it needs those;
 * it stands below its sign where the card `isNarrow`. There a cell shows all of its agents or none, as their faces have room.
 * `corner`: the theme's own.
 */
export function rowsOn(
	{ w, h }: Size,
	{ zoom, letters }: Distance,
	{
		corner,
		many,
		name,
		of,
		isNarrow,
	}: {
		readonly corner: number;
		readonly many: number;
		readonly name: string;
		readonly of: "notes" | "agents";
		readonly isNarrow: boolean;
	},
): Rows {
	const wide = (w * zoom) / letters;
	const part = Math.min(1, Math.max(0, (wide - WIDE) / (READ - WIDE)));
	// Larger than the grid has it, all of it goes with the card once it is as large as it gets.
	const by = Math.max(1, Math.min(zoom, wide / READ)) * letters;
	const high = ({ far, near }: typeof FACE): number => (far + (near - far) * part) * by;
	const edge = edgeAt(corner, w, { zoom, letters });
	const called = isNarrow ? sizeAt(wide) * by : high(HOLDS.called);
	const inLines = (beside: number): number =>
		namedIn(name, called, w * zoom - 2 * edge - (isNarrow ? 0 : beside * by));
	// How many notes it has gives way where the name needs that room: its rows say so, too.
	const isCounted = of === "agents" || inLines(NAME.beside) === inLines(NAME.sign);
	const named = inLines(isCounted ? NAME.beside : NAME.sign);
	const sign = isNarrow ? (headAt(wide, 1) + AIR) * by : high(HOLDS.head);
	const front = (h - (of === "notes" ? STACK : 0)) * zoom;
	const room = front - edge - sign - (named - 1) * called * NAME.high - BELOW * by;
	const { hit, read } = ROW[of];
	const isLower = Math.floor(room / high(read)) >= many || (h * READ) / w < LOW;
	const rows = shownOf(many, Math.floor(room / high(isLower ? read : hit)), { of, isNarrow });
	if (rows === 0) {
		return NO_ROWS;
	}
	const each = room / (rows < many ? rows + 1 : rows);
	const fits = Math.floor((each - high(HOLDS.clear) - high(HOLDS.name)) / high(HOLDS.line));
	const lines = Math.min(FULL, Math.max(0, fits));
	return { named, rows, lines, isBeside: lines === 0 && of === "agents" && wide >= BESIDE, isCounted };
}

/** How many of `many` are shown where `fit` have room. Never all but one: that one has the room of the count itself. */
function shownOf(
	many: number,
	fit: number,
	{ of, isNarrow }: { readonly of: "notes" | "agents"; readonly isNarrow: boolean },
): number {
	if (fit >= many) {
		return many;
	}
	if (isNarrow && of === "agents") {
		return 0;
	}
	return fit > 1 ? fit - 1 : 0;
}
