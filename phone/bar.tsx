// Pi's bar at the top of a phone, with the grid's names in it: there is one bar, never a second below. It stands in for the
// bar of all of Pi, so whatever isn't the grid's goes through as it came. The grid puts into it what it says from where it
// is drawn itself.

import { createPortal, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import type { TitleBarViewProps } from "@earendil-works/pi-roam/v1/web/chrome";
import { type ReactNode, type RefCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { Signal } from "../stores/signal.ts";
import styles from "./bar.module.css";

/** The least the names and their buttons need, in the letters of the page: with less they have a line of their own. */
const LEAST = 10;
const remOf = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

/** The one bar of the page. */
class BarStore extends Signal {
	/** How many grids are shown now: one, or another for a moment as one goes from one to the next. */
	#shown = 0;
	/** Where the names go, and whether there is room for them. */
	slot: HTMLElement | undefined;
	isRoomy = true;
	#sized: ResizeObserver | undefined;

	get isOurs(): boolean {
		return this.#shown > 0;
	}

	/** A grid is shown, until what this answers is called. */
	readonly show = (): (() => void) => {
		this.#shown += 1;
		this.tell();
		return () => {
			this.#shown -= 1;
			this.tell();
		};
	};

	putIn(slot: HTMLElement | null): void {
		this.#sized?.disconnect();
		this.slot = slot ?? undefined;
		if (slot !== null) {
			this.#sized = new ResizeObserver(([entry]) => this.#measure(entry?.contentRect.width ?? 0));
			this.#sized.observe(slot);
			this.#measure(slot.clientWidth);
		}
		this.tell();
	}

	#measure(wide: number): void {
		const isRoomy = wide === 0 || wide >= LEAST * remOf();
		if (isRoomy !== this.isRoomy) {
			this.isRoomy = isRoomy;
			this.tell();
		}
	}
}
const bar = new BarStore();
const hasSlot: RefCallback<HTMLElement> = (slot) => bar.putIn(slot);

export function PhoneBar(model: TitleBarViewProps) {
	const { BuiltIn, form, title } = model;
	const isOurs = useSyncExternalStore(bar.subscribe, () => bar.isOurs) && form === "phone";
	return <BuiltIn {...model} title={isOurs ? <Slot /> : title} />;
}
const Slot = () => <div className={styles.slot} data-kurowire-bar="" data-kurowire-look="" ref={hasSlot} />;

/** Whether the bar has no room for the names, or is a desktop's as the phone is turned: then the grid has a line of its own for them. */
export const useNarrowBar = (): boolean => {
	const isPhones = useNarrowViewport();
	const isTight = useSyncExternalStore(bar.subscribe, () => !bar.isRoomy);
	return isTight || !isPhones;
};

/** Puts `children` into the bar, for as long as it is drawn. */
export function InBar({ children }: { readonly children: ReactNode }) {
	const slot = useSyncExternalStore(bar.subscribe, () => bar.slot);
	useLayoutEffect(() => bar.show(), []);
	return slot === undefined ? null : createPortal(children, slot);
}
