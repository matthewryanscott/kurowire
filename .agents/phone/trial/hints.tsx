// What the fingers can do, shown the first time it is of use: a finger of light does it, and the map or the page goes along.
//
// Three, and no more: one finger moves the map and two zoom it; a swipe goes to the next one; a card that is held comes off the
// ground. Each comes once, when nobody has touched anything for a moment, and stands in nobody's way: any touch goes through
// it, and ends it, and it doesn't come again until one is back there another time. Who has seen it once from its beginning to its
// end has seen it, and who does by himself what it would show never does. That is kept on the device.

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { asked } from "./asked.ts";
import type { Inside } from "./inside.tsx";
import { note } from "./measure.ts";
import styles from "./phone.module.css";
import type { Stage } from "./stage.ts";
import type { Item } from "./world.ts";

export type Hint = "move" | "swipe" | "hold";
const KEY = "phone.hints";
const isFirst = asked.has("first");
if (isFirst) {
	localStorage.removeItem(KEY);
}
/** For a test nothing moves by itself, unless that is what is tested. */
const isOff = asked.has("quiet") && !isFirst;
const known = new Set<Hint>(JSON.parse(localStorage.getItem(KEY) ?? "[]") as Hint[]);
/** How long nobody touches anything before one comes: on the map, and inside, where one begins to read. */
const CALM: Readonly<Record<Hint, number>> = { move: 900, swipe: 1600, hold: 900 };
/** How often it is shown, and how long it stands where nothing moves by itself. */
const ROUNDS = 2;
const STANDS = 5000;

const listeners = new Set<(hint: Hint) => void>();
/** The person has done it: the hint for it goes, or never comes. */
export function did(hint: Hint): void {
	if (!known.has(hint)) {
		learn(hint, "done");
	}
}
function learn(hint: Hint, how: "done" | "seen"): void {
	known.add(hint);
	localStorage.setItem(KEY, JSON.stringify([...known]));
	note("hint", { hint, how });
	for (const told of listeners) {
		told(hint);
	}
}

const WORDS: Readonly<Record<Hint, (next: string) => readonly [string, string]>> = {
	move: () => ["One finger moves, two zoom", " the map. Each card is a button, too, and opens."],
	swipe: (next) => [`Swipe: ${next} is next`, ". Or press the name at the top, for all of them."],
	hold: () => ["Hold a card to lift it", ", or for what one can do with it."],
};

interface Beat {
	readonly ms: number;
	/** `part`: how far it is through, 0 to 1, slow at both ends. */
	readonly draw: (part: number) => void;
}
const smooth = (part: number) => (part < 0.5 ? 2 * part * part : 1 - (2 - 2 * part) ** 2 / 2);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Plays `beats` one after the other, `rounds` times; answers how to end it. */
function play(beats: readonly Beat[], rounds: number, onRound: (round: number) => void): () => void {
	let frame = 0;
	let [round, at] = [0, 0];
	let began = performance.now();
	const step = (now: number) => {
		const beat = beats[at];
		if (beat === undefined) {
			round += 1;
			onRound(round);
			if (round === rounds) {
				return;
			}
			[at, began] = [0, now];
		} else {
			const part = Math.min(1, Math.max(0, now - began) / beat.ms);
			beat.draw(smooth(part));
			if (part === 1) {
				at += 1;
				began = now;
			}
		}
		frame = requestAnimationFrame(step);
	};
	frame = requestAnimationFrame(step);
	return () => cancelAnimationFrame(frame);
}

/** A finger of light: it comes down, it goes along, it leaves. */
class Finger {
	readonly #element: HTMLElement;
	#x = 0;
	#y = 0;
	constructor(element: HTMLElement) {
		this.#element = element;
	}
	at(x: number, y: number): void {
		[this.#x, this.#y] = [x, y];
		this.#draw(1, 1);
	}
	/** Down on the glass, 0 to 1. */
	comes(x: number, y: number, part: number): void {
		[this.#x, this.#y] = [x, y];
		this.#draw(1.4 - 0.4 * part, part);
	}
	leaves(part: number): void {
		this.#draw(1 + 0.3 * part, 1 - part);
	}
	/** How long it has held already, 0 to 1. */
	holds(part: number): void {
		(this.#element.firstElementChild as HTMLElement).style.transform = `scale(${part})`;
	}
	#draw(size: number, light: number): void {
		this.#element.style.transform = `translate(${this.#x}px, ${this.#y}px) scale(${size})`;
		this.#element.style.opacity = String(light);
	}
}

/** One finger moves the map, then two zoom it. */
function moves(stage: Stage, one: Finger, two: Finger): readonly Beat[] {
	const from = stage.camera;
	const { w, h } = stage.size;
	const [x, y] = [w * 0.64, h * 0.56];
	const by = { x: -84, y: -52 };
	const shift = (part: number) =>
		stage.set({ x: from.x - (by.x * part) / from.z, y: from.y - (by.y * part) / from.z, z: from.z });
	/** The two of them, that far from the middle, each to its side. */
	const apart = (px: number) => [
		{ x: w / 2 - px * 0.8, y: h * 0.45 + px * 0.6 },
		{ x: w / 2 + px * 0.8, y: h * 0.45 - px * 0.6 },
	] as const;
	const [near, wide] = [34, 78];
	const zoom = (part: number) => {
		const px = near + (wide - near) * part;
		const [a, b] = apart(px);
		one.at(a.x, a.y);
		two.at(b.x, b.y);
		const z = from.z * (1 + 0.42 * part);
		stage.set({ x: from.x + w / 2 / from.z - w / 2 / z, y: from.y + (h * 0.45) / from.z - (h * 0.45) / z, z });
	};
	const both = (what: (finger: Finger, at: { readonly x: number; readonly y: number }) => void) => {
		const [a, b] = apart(near);
		what(one, a);
		what(two, b);
	};
	return [
		{ ms: 180, draw: (part) => one.comes(x, y, part) },
		{
			ms: 800,
			draw: (part) => {
				one.at(x + by.x * part, y + by.y * part);
				shift(part);
			},
		},
		{ ms: 200, draw: (part) => one.leaves(part) },
		{ ms: 420, draw: (part) => shift(1 - part) },
		{ ms: 180, draw: (part) => both((finger, at) => finger.comes(at.x, at.y, part)) },
		{ ms: 800, draw: zoom },
		{ ms: 700, draw: (part) => zoom(1 - part) },
		{
			ms: 200,
			draw: (part) => {
				one.leaves(part);
				two.leaves(part);
			},
		},
		{ ms: 700, draw: () => undefined },
	];
}
/** The page goes along to the side, so far that one sees who is next, and comes back. */
function swipes(inside: Inside, { w, h }: Stage["size"], finger: Finger): readonly Beat[] {
	const [x, y, by] = [w * 0.76, h * 0.52, 112];
	const go = (part: number) => {
		finger.at(x - by * part, y);
		inside.peek((by * part) / w);
	};
	return [
		{ ms: 180, draw: (part) => finger.comes(x, y, part) },
		{ ms: 750, draw: go },
		{ ms: 160, draw: () => undefined },
		{
			ms: 420,
			draw: (part) => {
				finger.leaves(Math.min(1, part * 2));
				inside.peek((by * (1 - part)) / w);
			},
		},
		{ ms: 900, draw: () => undefined },
	];
}
/** A card under a finger that stays comes off the ground, goes along, and is put back. */
function holds(stage: Stage, card: HTMLElement, id: string, finger: Finger): readonly Beat[] {
	const rect = stage.rect(id) ?? new DOMRectReadOnly();
	const [x, y, by] = [rect.x + rect.width * 0.5, rect.y + rect.height * 0.62, -34];
	const carry = (part: number) => {
		finger.at(x, y + by * part);
		card.style.transform = part === 0 ? "" : `translateY(${by * part}px)`;
	};
	return [
		{ ms: 180, draw: (part) => finger.comes(x, y, part) },
		{ ms: 420, draw: (part) => finger.holds(part) },
		{ ms: 160, draw: () => card.toggleAttribute("data-lifted", true) },
		{ ms: 420, draw: carry },
		{ ms: 140, draw: () => undefined },
		{ ms: 380, draw: (part) => carry(1 - part) },
		{
			ms: 180,
			draw: (part) => {
				card.toggleAttribute("data-lifted", false);
				finger.holds(1 - part);
				finger.leaves(part);
			},
		},
		{ ms: 900, draw: () => undefined },
	];
}

/** Which card is held for it: the one next to the middle that is all in sight. */
function cardOf(stage: Stage): string | undefined {
	const { w, h } = stage.size;
	const far = (id: string) => {
		const rect = stage.rect(id);
		return rect === undefined || rect.left < 4 || rect.right > w - 4 || rect.top < 50 || rect.bottom > h - 70
			? Number.POSITIVE_INFINITY
			: Math.hypot(rect.x + rect.width / 2 - w / 2, rect.y + rect.height / 2 - h / 2);
	};
	const [one] = [...stage.boxes.keys()].toSorted((a, b) => far(a) - far(b));
	return one !== undefined && Number.isFinite(far(one)) ? one : undefined;
}

export function Hints({
	stage,
	inside,
	here,
	next,
	isCalm,
}: {
	readonly stage: Stage;
	readonly inside: RefObject<Inside | null>;
	/** Whom one is with; on the map nobody. */
	readonly here: Item | undefined;
	readonly next: Item | undefined;
	/** Nothing is open over it, and nobody writes. */
	readonly isCalm: boolean;
}) {
	const [hint, setHint] = useState<Hint>();
	/** Whether one has been inside a card: only then one knows the map well enough to put it in order. */
	const wasInside = useRef(false);
	/** Where one was as one came last. */
	const shown = useRef<{ readonly at: string } | undefined>(undefined);
	const fingers = useRef<HTMLDivElement>(null);
	const hereId = here?.id;
	const nextName = next?.name;
	useEffect(() => {
		wasInside.current ||= hereId !== undefined;
		const due = (): Hint | undefined => {
			if (isOff || !isCalm) {
				return undefined;
			}
			if (hereId !== undefined) {
				return known.has("swipe") || nextName === undefined ? undefined : "swipe";
			}
			if (stage.boxes.size === 0) {
				return undefined;
			}
			return known.has("move") ? (known.has("hold") || !wasInside.current ? undefined : "hold") : "move";
		};
		let wait: ReturnType<typeof setTimeout> | undefined;
		/** One for each time one comes here, and once: a second one right after it would be a lesson. */
		const mine = due();
		if (shown.current?.at !== (hereId ?? "")) {
			shown.current = undefined;
		}
		const begin = () => {
			clearTimeout(wait);
			if (mine !== undefined && !known.has(mine) && shown.current === undefined) {
				wait = setTimeout(() => {
					shown.current = { at: hereId ?? "" };
					setHint(mine);
				}, CALM[mine]);
			}
		};
		/** Any touch ends it, and is the map's or the page's at once. */
		const touched = () => {
			setHint(undefined);
			begin();
		};
		const heard = new AbortController();
		const { signal } = heard;
		addEventListener("pointerdown", touched, { capture: true, signal });
		addEventListener("wheel", touched, { capture: true, passive: true, signal });
		listeners.add(touched);
		setHint(undefined);
		begin();
		return () => {
			heard.abort();
			listeners.delete(touched);
			clearTimeout(wait);
		};
	}, [stage, hereId, nextName, isCalm]);

	useLayoutEffect(() => {
		const [first, second] = [...(fingers.current?.children ?? [])] as HTMLElement[];
		if (hint === undefined || first === undefined || second === undefined) {
			return;
		}
		note("hint", { hint, how: "comes" });
		const [one, two] = [new Finger(first), new Finger(second)];
		const id = hint === "hold" ? cardOf(stage) : undefined;
		const card = id === undefined ? null : document.querySelector<HTMLElement>(`[data-card="${id}"]`);
		if (hint === "hold" && (id === undefined || card === null)) {
			return;
		}
		const end = () => {
			learn(hint, "seen");
			setHint(undefined);
		};
		let stop: () => void;
		let isSeen = false;
		if (still()) {
			const wait = setTimeout(end, STANDS);
			const rect = id === undefined ? undefined : stage.rect(id);
			const { w, h } = stage.size;
			one.at(rect ? rect.x + rect.width / 2 : w * 0.5, rect ? rect.y + rect.height * 0.62 : h * 0.5);
			stop = () => clearTimeout(wait);
		} else {
			const beats =
				hint === "move"
					? moves(stage, one, two)
					: hint === "swipe" && inside.current
						? swipes(inside.current, stage.size, one)
						: holds(stage, card as HTMLElement, id as string, one);
			stop = play(beats, ROUNDS, (round) => {
				if (round === ROUNDS) {
					end();
				} else {
					isSeen = true;
				}
			});
		}
		return () => {
			stop();
			if (isSeen && !known.has(hint)) {
				learn(hint, "seen");
			}
			if (hint === "swipe") {
				inside.current?.unpeek();
			}
			card?.removeAttribute("data-lifted");
			if (card && card.style.transform !== "") {
				card.animate([{ transform: card.style.transform }, { transform: "none" }], { duration: 140, easing: "ease-out" });
				card.style.transform = "";
			}
		};
	}, [hint, stage, inside]);

	const [words, more] = hint === undefined ? ["", ""] : WORDS[hint](nextName ?? "");
	return (
		<div className={styles.hints} data-hint={hint} data-inside={here === undefined ? undefined : ""}>
			<div aria-hidden="true" ref={fingers}>
				<i className={styles.finger} hidden={hint === undefined}>
					<b />
				</i>
				<i className={styles.finger} hidden={hint === undefined}>
					<b />
				</i>
			</div>
			<output>
				{hint === undefined ? null : (
					<span className={styles.hintWords}>
						{words}
						<span className={styles.unseen}>{more}</span>
					</span>
				)}
			</output>
		</div>
	);
}
