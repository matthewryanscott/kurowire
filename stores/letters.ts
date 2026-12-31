// How wide words are, more or less: lines are counted before they are drawn, and never measured. Pure, in parts of how large the letters are.

/** Narrow letters and the space between words, wide ones, capitals, and the others. */
const NARROW = /[\s.,:;'’!|()[\]fijlrtI1-]/u;
const BROAD = /[mwMW@%—]/u;
const CAPITAL = /\p{Lu}/u;
/** As in a name, which is bold. */
const WIDTHS = { narrow: 0.35, broad: 0.95, capital: 0.71, usual: 0.6 };
export const SPACE = WIDTHS.narrow;

export const widthOf = (letter: string): number =>
	(NARROW.test(letter) && WIDTHS.narrow) ||
	(BROAD.test(letter) && WIDTHS.broad) ||
	(CAPITAL.test(letter) ? WIDTHS.capital : WIDTHS.usual);
export const wordWidth = (word: string): number => word.split("").reduce((all, letter) => all + widthOf(letter), 0);
/** How wide each of the words is. */
export const widthsOf = (words: string): readonly number[] => words.split(" ").map(wordWidth);

/** In how many lines words as wide as `widths` stand in so much `room`. No word is broken. */
export function wrapped(widths: readonly number[], room: number): number {
	let [lines, at] = [1, 0];
	for (const each of widths) {
		const width = Math.min(room, each);
		const next = at === 0 ? width : at + SPACE + width;
		if (next > room) {
			lines += 1;
		}
		at = next > room ? width : next;
	}
	return lines;
}
