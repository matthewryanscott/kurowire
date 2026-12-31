// The map: all of a sector on a phone. One sees who is where and who needs one, and steps into a card by a tap.

import { memo, useEffect, useRef, useState } from "react";
import type { Hands } from "../grid/acts.ts";
import { NO_INTENT } from "../grid/focus.ts";
import { type MarkStore, NO_MARKS } from "../grid/marks.tsx";
import { useStillPage } from "../grid/pinch.ts";
import type { Scene } from "../grid/scene.ts";
import { AgentOnMap, CellOnMap, GroupOnMap, NoteOnMap } from "./card.tsx";
import { Hand } from "./hand.ts";
import { type HeldStore, landing } from "./in-hand.tsx";
import { Links } from "./links.tsx";
import styles from "./map.module.css";
import type { Page } from "./order.ts";
import { useMap } from "./world.ts";

/** Drawn for who stands on it: stepping into a card and out of it is nothing to the map. */
export const MapView = memo(function MapViewView({
	scene,
	hands,
	marks,
	held,
	order,
}: {
	readonly scene: Scene;
	readonly hands: Hands;
	readonly marks: MarkStore;
	readonly held: HeldStore;
	/** All there is in the sector, in the order one goes through it: so it is read out, too. */
	readonly order: readonly Page[];
}) {
	const { stage } = scene;
	const world = useRef<HTMLDivElement>(null);
	const ground = useRef<HTMLDivElement>(null);
	const [hand] = useState(
		() =>
			new Hand(scene, {
				open: (id, inIt) => {
					if (scene.now().isPicking) {
						hands.acts.select([id], true);
						return;
					}
					// The keyboard comes with a tap on the box, never with the one that opens.
					scene.intent.current = NO_INTENT;
					hands.acts.focus(inIt ?? id);
				},
				lift: hands.lift,
				hold: held.hold,
				land: (id, end) => {
					const { into, go } = landing(scene, marks, id);
					end();
					scene.mark(NO_MARKS);
					held.hold(undefined, into);
					go();
				},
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
				<Cards order={order} />
			</div>
		</section>
	);
});

/** Drawn for the cards themselves, never for a move. */
const Cards = memo(function CardsView({ order }: { readonly order: readonly Page[] }) {
	return order.map((page) => <CardOf key={page.id} page={page} />);
});

function CardOf({ page }: { readonly page: Page }) {
	switch (page.kind) {
		case "agent":
			// One in a cell is seen on that.
			return page.agent.cell === null ? <AgentOnMap agent={page.agent} /> : null;
		case "cell":
			return <CellOnMap {...page.view} />;
		case "note":
			return <NoteOnMap pin={page.pin} />;
		case "group":
			return <GroupOnMap {...page.view} />;
	}
}
