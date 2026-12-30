// The map: all of a sector on a phone. One sees who is where and who needs one, and steps into a card by a tap.

import { memo, useEffect, useRef, useState } from "react";
import type { CellView } from "../cells/cell-card.tsx";
import type { Hands } from "../grid/acts.ts";
import { NO_INTENT } from "../grid/focus.ts";
import { useStillPage } from "../grid/pinch.ts";
import type { Scene } from "../grid/scene.ts";
import type { Card } from "../grid/shown.ts";
import type { GroupView } from "../groups/group-card.tsx";
import { AgentOnMap, CellOnMap, GroupOnMap, NoteOnMap } from "./card.tsx";
import { Hand } from "./hand.ts";
import { Links } from "./links.tsx";
import styles from "./map.module.css";
import { useMap } from "./world.ts";

/** What stands in the sector shown. */
export interface OnMap {
	readonly cards: readonly Card[];
	readonly cells: readonly CellView[];
	readonly groups: readonly GroupView[];
}

export function MapView({ scene, hands, ...on }: OnMap & { readonly scene: Scene; readonly hands: Hands }) {
	const { stage } = scene;
	const world = useRef<HTMLDivElement>(null);
	const ground = useRef<HTMLDivElement>(null);
	const [hand] = useState(
		() =>
			new Hand(scene, {
				open: (id) => {
					if (scene.now().isPicking) {
						hands.acts.select([id], true);
						return;
					}
					// The keyboard comes with a tap on the box, never with the one that opens.
					scene.intent.current = NO_INTENT;
					hands.acts.focus(id);
				},
				lift: hands.lift,
				menu: (id, at) => hands.acts.open(id === undefined ? { kind: "new", at } : { kind: "card", id }),
			}),
	);
	useMap(world, ground, scene);
	useStillPage();
	useEffect(() => (stage.current === null ? undefined : hand.attach(stage.current)), [hand, stage]);
	return (
		// biome-ignore lint/a11y/noNoninteractiveTabindex: it takes the grid's keys, where a phone has some.
		<section aria-label="The grid" className={styles.stage} data-kurowire-stage="" ref={stage} tabIndex={0}>
			<div className={styles.ground} ref={ground} />
			<div className={styles.world} ref={world}>
				<Links />
				<Cards {...on} />
			</div>
		</section>
	);
}

/** Drawn for the cards themselves, never for a move. */
const Cards = memo(function CardsView({ cards, cells, groups }: OnMap) {
	return (
		<>
			{cells.map((view) => (
				<CellOnMap {...view} key={view.cell.id} />
			))}
			{cards.map((card) =>
				"thing" in card ? <NoteOnMap key={card.id} pin={card} /> : <AgentOnMap agent={card} key={card.id} />,
			)}
			{groups.map((view) => (
				<GroupOnMap {...view} key={view.group.id} />
			))}
		</>
	);
});
