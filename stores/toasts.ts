// What the grid says for a moment. A message stays where it came for as long as it shows: whoever is about to press its
// button would press another one's. One that is over leaves its room empty, for the next one. One that is pointed at isn't
// over before the pointer left it, and nothing comes in its place, or in one above it, before that.

import { Signal } from "./signal.ts";
import type { Step } from "./undo.ts";

export interface Toast {
	readonly id: number;
	readonly text: string;
	/** The step it is about, which its button takes back. */
	readonly step?: Step | undefined;
	/** What its button does otherwise, and says. */
	readonly undo?: (() => void) | undefined;
	readonly act?: string | undefined;
	/** Whether it says that something went wrong. */
	readonly bad?: boolean;
	/** Of those about one thing only the last shows, in the place of the one before it. */
	readonly about?: string;
	/** How long it stays, in milliseconds, where that isn't as usual. */
	readonly stays?: number;
	/** Whether it stays until it is closed: what it says is nowhere else. */
	readonly kept?: boolean;
	/** Over: its room is kept. */
	readonly gone?: boolean;
}
export type Say = (text: string, more?: Omit<Toast, "id" | "text" | "gone">) => void;

/** The most that show at once. */
const MOST = 3;
/** How long one stays: longer where there is something to press, or to understand. */
const STAYS = { short: 3200, long: 8000 };

export class ToastStore extends Signal {
	toasts: readonly Toast[] = [];
	#ids = 0;
	/** The one pointed at. */
	#held: number | undefined;
	/** Those whose time is up while they are pointed at. */
	readonly #due = new Set<number>();

	readonly say: Say = (text, more = {}) => {
		this.#ids += 1;
		const id = this.#ids;
		const showing = this.toasts.filter(({ gone, kept }) => !(gone === true || kept === true));
		const { about } = more;
		const before = showing.find((toast) => about !== undefined && toast.about === about && toast.id !== this.#held);
		const first =
			showing.length < MOST || before !== undefined
				? undefined
				: showing.reduce((a, b) => (this.#goesBefore(b, a) ? b : a));
		const all = this.toasts.map((toast) => (toast === first ? over(toast) : toast));
		const room = this.#held === undefined ? all.findIndex(({ gone }) => gone === true) : -1;
		const free = before === undefined ? room : all.indexOf(before);
		const said = { id, text, ...more };
		this.#set(free < 0 ? [...all, said] : all.with(free, said));
		if (more.kept === true) {
			return;
		}
		const usual = hasMore(more) ? STAYS.long : STAYS.short;
		setTimeout(() => {
			if (this.#held === id) {
				this.#due.add(id);
			} else {
				this.close(id);
			}
		}, more.stays ?? usual);
	};

	readonly close = (id: number): void =>
		this.#set(this.toasts.map((toast) => (toast.id === id ? over(toast) : toast)));

	/** The pointer is on message `id`; `undefined`: on none. */
	readonly hold = (id: number | undefined): void => {
		const left = this.#held;
		this.#held = id;
		if (left !== undefined && left !== id && this.#due.delete(left)) {
			this.close(left);
		} else {
			this.#set(this.toasts);
		}
	};

	/**
	 * Whether `a` goes before `b` where there is no room for both: the older one, but one that only says that something was
	 * done before one with something to press, and the one pointed at last.
	 */
	#goesBefore(a: Toast, b: Toast): boolean {
		if (a.id === this.#held || b.id === this.#held) {
			return b.id === this.#held;
		}
		return hasMore(a) === hasMore(b) ? a.id < b.id : hasMore(b);
	}

	/** Rooms that nothing is below are given up. */
	#set(all: readonly Toast[]): void {
		this.toasts = all.slice(0, all.findLastIndex(({ id, gone }) => gone !== true || id === this.#held) + 1);
		this.tell();
	}
}

/** Whether there is something to press in a message, or to understand. */
const hasMore = ({ step, undo, bad }: Pick<Toast, "step" | "undo" | "bad">): boolean =>
	step !== undefined || undo !== undefined || bad === true;

const over = (toast: Toast): Toast => ({ ...toast, gone: true });
