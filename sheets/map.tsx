// The sector as a map: a press goes there. It is one drawing, a shape for each state, however many cards there are.

import { type MouseEvent, useState } from "react";
import { type Box, boundsOf, type Placed } from "../geometry.ts";
import { doing, type Kurowire, useKurowire } from "../kurowire.ts";
import styles from "./more.module.css";

/** The room around the cards, in the grid's own units. */
const AROUND = 60;
/** How round their corners are. */
const ROUND = 24;
/** What one sees is framed, so far inside the edge of the drawing at least, and so round. */
const FRAME = { inside: 10, round: 36 };

/** The part of `view` that is in `all`: always a whole frame, never two lines of one. */
function framed(view: Box, all: Box): Box | undefined {
	const x = Math.max(view.x, all.x + FRAME.inside);
	const y = Math.max(view.y, all.y + FRAME.inside);
	const w = Math.min(view.x + view.w, all.x + all.w - FRAME.inside) - x;
	const h = Math.min(view.y + view.h, all.y + all.h - FRAME.inside) - y;
	return w > 0 && h > 0 ? { x, y, w, h } : undefined;
}

/** Card `box` as a piece of a shape. */
function pieceOf({ x, y, w, h }: Box): string {
	const [across, down] = [Math.max(0, w - 2 * ROUND), Math.max(0, h - 2 * ROUND)];
	const turn = (dx: number, dy: number) => `a${ROUND} ${ROUND} 0 0 1 ${dx * ROUND} ${dy * ROUND}`;
	return `M${x + ROUND} ${y}h${across}${turn(1, 1)}v${down}${turn(-1, 1)}h${-across}${turn(-1, -1)}v${-down}${turn(1, -1)}z`;
}

/** The cards of one state each as one shape. */
function shapesOf(kurowire: Kurowire, all: readonly Placed[]): readonly (readonly [tone: string, path: string])[] {
	const agents = new Set<string>(kurowire.data.agents.map(({ id }) => id));
	const cells = new Set<string>(kurowire.data.cells.map(({ id }) => id));
	const toneOf = ({ id }: Placed): string => {
		if (agents.has(id)) {
			return doing(kurowire, id).tone;
		}
		return cells.has(id) ? "cell" : "note";
	};
	return [...Map.groupBy(all, toneOf)].map(([tone, those]) => [tone, those.map(pieceOf).join("")]);
}

export function SectorMap({ onGo }: { readonly onGo: () => void }) {
	const kurowire = useKurowire();
	const { boxes, camera } = kurowire;
	// As it was when it was asked for: nothing of it moves under a finger.
	const [{ all, shapes, view }] = useState(() => {
		const now = boxes.all();
		return { all: now, shapes: shapesOf(kurowire, now), view: camera.view() };
	});
	const bounds = boundsOf(all);
	if (bounds === undefined) {
		return null;
	}
	const go = ({ clientX, clientY, currentTarget }: MouseEvent) => {
		const svg = currentTarget.querySelector("svg");
		const at = svg && new DOMPoint(clientX, clientY).matrixTransform(svg.getScreenCTM()?.inverse());
		if (at) {
			const { zoom } = camera.value;
			const { width, height } = camera.size;
			onGo();
			camera.glide({ x: at.x - width / 2 / zoom, y: at.y - height / 2 / zoom, zoom });
		}
	};
	const drawn = {
		x: bounds.x - AROUND,
		y: bounds.y - AROUND,
		w: bounds.w + 2 * AROUND,
		h: bounds.h + 2 * AROUND,
	};
	const frame = framed(view, drawn);
	return (
		<button
			aria-label="Go somewhere on the map"
			className={styles.map}
			data-kurowire-map=""
			onClick={go}
			type="button"
		>
			<svg
				aria-hidden="true"
				preserveAspectRatio="xMidYMid meet"
				viewBox={`${drawn.x} ${drawn.y} ${drawn.w} ${drawn.h}`}
			>
				{shapes.map(([tone, path]) => (
					<path d={path} data-tone={tone} key={tone} />
				))}
				{frame === undefined ? null : (
					<rect
						className={styles.view}
						height={frame.h}
						rx={FRAME.round}
						width={frame.w}
						x={frame.x}
						y={frame.y}
					/>
				)}
			</svg>
		</button>
	);
}
