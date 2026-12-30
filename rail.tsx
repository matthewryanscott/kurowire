// The sectors, down the grid's side: each with where its work stands, who is on it and how its branch does. A press
// shows one; a card dropped on one moves there, and a link held over one goes on there.

import { IconButton } from "@earendil-works/elanor-react";
import { AddIcon, DockToRightIcon } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Hint } from "./controls/hint.tsx";
import { type MarkStore, useMark } from "./grid/marks.tsx";
import { keyOf } from "./kept-key.ts";
import { useKurowire } from "./kurowire.ts";
import { Keys } from "./menus.tsx";
import styles from "./rail/rail.module.css";
import { SectorRow } from "./rail/sector-row.tsx";

/** From this width of the page on the sectors are open until somebody folds them: on a narrower one the grid needs the room. */
const WIDE = 700;
/** Whether the sectors are folded: as the person left them. */
function wasFolded(): boolean {
	const kept = localStorage.getItem(keyOf("rail"));
	return kept === null ? innerWidth < WIDE : kept === "folded";
}

export function Rail({ marks }: { readonly marks: MarkStore }) {
	const { data, mayEdit } = useKurowire();
	/** The sector a drag is over. */
	const over = useMark(marks, ({ overSector }) => overSector);
	const [folded, setFolded] = useState(wasFolded);
	const onFold = () => {
		localStorage.setItem(keyOf("rail"), folded ? "" : "folded");
		setFolded(!folded);
	};
	return (
		<nav aria-label="Sectors" className={styles.rail} data-folded={folded ? "" : undefined} data-kurowire-rail="">
			<header className={styles.railHead}>
				{folded ? null : (
					<h2 title="Each is a grid of its own in this project. It can have a git worktree: a branch in a folder of its own: what agents change there touches nothing of yours until you merge">
						Sectors
					</h2>
				)}
				<Hint label={folded ? "Show the sectors" : "Fold the sectors"} soon={true}>
					<IconButton
						aria-expanded={!folded}
						aria-label={folded ? "Show the sectors" : "Fold the sectors"}
						onClick={onFold}
					>
						<DockToRightIcon />
					</IconButton>
				</Hint>
			</header>
			<ul className={styles.sectors}>
				{data.sectors.map((sector) => (
					<SectorRow folded={folded} key={sector.id} over={over === sector.id} sector={sector} />
				))}
			</ul>
			{mayEdit ? <NewSector folded={folded} /> : null}
		</nav>
	);
}

function NewSector({ folded }: { readonly folded: boolean }) {
	const { acts } = useKurowire();
	const onClick = () => acts.open({ kind: "sector" });
	return folded ? (
		<Hint label="New sector…" of="openSector" soon={true}>
			<IconButton aria-label="New sector" className={styles.newSector} onClick={onClick}>
				<AddIcon />
			</IconButton>
		</Hint>
	) : (
		<button className={styles.newRow} data-kurowire-new-sector="" onClick={onClick} type="button">
			<span className={styles.sectorIcon}>
				<AddIcon />
			</span>
			<span className={styles.goes}>New sector…</span>
			<Keys of="openSector" />
		</button>
	);
}
