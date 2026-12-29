// A protocol's shape: its cards and links, small.

import { cellSize } from "./board/spots.ts";
import { boundsOf, centreOf, type Placed, type Point } from "./geometry.ts";
import styles from "./protocols.module.css";
import type { Hue, Protocol } from "./shapes.ts";

/** One card of a sketch; `members`: how many are in it, for a cell. */
interface Card extends Placed {
	readonly name: string;
	readonly members: number;
	readonly hue?: Hue;
	readonly operator?: boolean;
	readonly note?: boolean;
}

/** The cards of `plan`: a cell is one, its agents in it. */
function cardsOf({ agents, cells, notes }: Protocol): readonly Card[] {
	const inCells = cells.map(({ key, name, hue, goal, x = 0, y = 0 }): Card => {
		const members = agents.filter(({ cell }) => cell === key).length;
		return { id: key, name, hue, members, x, y, ...cellSize(members, goal !== undefined) };
	});
	const loose = agents
		.filter(({ cell }) => !cells.some(({ key }) => key === cell))
		// By their roles: their names say nothing before they are there.
		.map(
			({ key, name, role, operator, x, y, w, h }): Card => ({
				id: key,
				name: role || name,
				operator,
				members: 0,
				x,
				y,
				w,
				h,
			}),
		);
	return [
		...loose,
		...notes.map(({ key, name, x, y, w, h }): Card => ({ id: key, name, note: true, members: 0, x, y, w, h })),
		...inCells,
	];
}

/** The room around it, in the grid's own units. */
const EDGE = 60;

export function Sketch({ plan }: { readonly plan: Protocol }) {
	const cards = cardsOf(plan);
	const bounds = boundsOf(cards);
	if (bounds === undefined) {
		return null;
	}
	const cellOf = new Map(plan.agents.map(({ key, cell }) => [key, cell]));
	/** Where a link's end is: at its card, or at the cell it is in. */
	const middleOf = (key: string): Point | undefined => {
		const card = cards.find(({ id }) => id === key) ?? cards.find(({ id }) => id === cellOf.get(key));
		return card === undefined ? undefined : centreOf(card);
	};
	const { x, y, w, h } = bounds;
	return (
		<svg
			aria-hidden="true"
			className={styles.sketch}
			viewBox={`${x - EDGE} ${y - EDGE} ${w + 2 * EDGE} ${h + 2 * EDGE}`}
		>
			{plan.links.map(({ a, b }) => {
				const [from, to] = [middleOf(a), middleOf(b)];
				return from === undefined || to === undefined ? null : (
					<path d={`M ${from.x} ${from.y} H ${(from.x + to.x) / 2} V ${to.y} H ${to.x}`} key={`${a} ${b}`} />
				);
			})}
			{cards.map((card) => (
				<SketchCard card={card} key={card.id} />
			))}
		</svg>
	);
}

/** How who is in a cell is drawn: at most so many, so far apart, below its name. */
const DOTS = { most: 5, apart: 62, below: 62, r: 20 };
/**
 * How a name is written: as large as `most`, smaller where it is long, down to `least`, and what is still too wide ends
 * in dots; `letter`: how wide one is at most as a rule, of its size; `edge`: what stays free at both sides; `above`: how
 * far it moves up for the dots of a cell.
 */
const NAME = { most: 62, least: 44, letter: 0.64, edge: 22, above: 22, line: 1.3 };

function SketchCard({ card }: { readonly card: Card }) {
	const { hue, members, name, note = false, operator = false, x, y, w, h } = card;
	const dots = Math.min(members, DOTS.most);
	const room = w - 2 * NAME.edge;
	const size = Math.max(NAME.least, Math.min(NAME.most, room / (NAME.letter * name.length)));
	const line = size * NAME.line;
	return (
		<g transform={`translate(${x} ${y})`}>
			<rect
				data-hue={hue}
				data-note={note ? "" : undefined}
				data-operator={operator ? "" : undefined}
				height={h}
				rx="26"
				width={w}
			/>
			{Array.from({ length: dots }, (_, at) => w / 2 + (at - (dots - 1) / 2) * DOTS.apart).map((at) => (
				<circle cx={at} cy={h / 2 + DOTS.below} data-hue={hue} key={at} r={DOTS.r} />
			))}
			{/* As HTML: the browser cuts it where it ends, whatever the theme's letters are. */}
			<foreignObject height={line} width={room} x={NAME.edge} y={(h - line) / 2 - (members > 0 ? NAME.above : 0)}>
				<div data-kurowire-sketch-name="" style={{ fontSize: size, lineHeight: `${line}px` }}>
					{name}
				</div>
			</foreignObject>
		</g>
	);
}
