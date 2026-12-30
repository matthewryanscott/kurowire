// The sector as a map: a press goes there. It is one drawing, a shape for each state, however many cards there are.

import { type MouseEvent, useState } from "react";
import { type Box, boundsOf, type Placed } from "../geometry.ts";
import { doing, type Kurowire, useKurowire } from "../kurowire.ts";
import styles from "./more.module.css";

/** The room around the cards, in the grid's own units. */
const AROUND = 60;
/** How round their corners are: the edge that is drawn around each in its own colour is as wide. */
const ROUND = 40;

/** Card `box` as a piece of a shape, smaller by the edge that is drawn around it. */
const pieceOf = ({ x, y, w, h }: Box): string => {
	const [left, top] = [x + ROUND / 2, y + ROUND / 2];
	return `M${left} ${top}h${Math.max(1, w - ROUND)}v${Math.max(1, h - ROUND)}h${-Math.max(1, w - ROUND)}z`;
};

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
	const { x, y, w, h } = bounds;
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
				viewBox={`${x - AROUND} ${y - AROUND} ${w + 2 * AROUND} ${h + 2 * AROUND}`}
			>
				{shapes.map(([tone, path]) => (
					<path d={path} data-tone={tone} key={tone} strokeWidth={ROUND} />
				))}
				<rect className={styles.view} height={view.h} width={view.w} x={view.x} y={view.y} />
			</svg>
		</button>
	);
}
