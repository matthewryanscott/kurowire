// A cell from far away: its name, how it does, and who is in it.

import type { PointerEvent } from "react";
import held from "../glance/held.module.css";
import { CellHeld } from "../glance/held.tsx";
import { FromAfar } from "../parts/from-afar.tsx";
import type { Agent, Cell } from "../shapes.ts";
import styles from "./cells.module.css";

export const FarCell = ({
	cell: { id, name },
	members,
	isBrief,
	onGrab,
}: {
	readonly cell: Cell;
	/** Whether there is room for its name alone. */
	readonly isBrief: boolean;
	readonly members: readonly Agent[];
	readonly onGrab: (event: PointerEvent) => void;
}) => (
	<div className={styles.far} onPointerDown={onGrab}>
		<FromAfar className={held.fills} id={id}>
			<CellHeld corner="cell" id={id} isBrief={isBrief} members={members} name={name} />
		</FromAfar>
	</div>
);
