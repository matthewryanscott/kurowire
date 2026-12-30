// A long list in a sheet. As it comes up only so many rows are drawn as fit on the screen. The rest is added once it stands,
// some in each picture, so that nothing stops while it moves.

import { useEffect, useState } from "react";

/** How many rows there are at first, and how many come with each picture. */
const FIRST = 16;
const MORE = 12;
/** How long a sheet takes to come up, in milliseconds. */
const COMES = 500;

/** How many of `all` rows are drawn now; `least`: so many it takes to show where one is. */
export function useGrowing(all: number, least = 0): number {
	const [many, setMany] = useState(Math.max(FIRST, least));
	const isWhole = many >= all;
	useEffect(() => {
		if (isWhole) {
			return;
		}
		let frame = 0;
		const grow = () => {
			setMany((now) => now + MORE);
			frame = requestAnimationFrame(grow);
		};
		const timer = setTimeout(() => {
			frame = requestAnimationFrame(grow);
		}, COMES);
		return () => {
			clearTimeout(timer);
			cancelAnimationFrame(frame);
		};
	}, [isWhole]);
	return Math.min(many, all);
}
