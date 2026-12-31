// The rim of a card: the dots on its sides an uplink is drawn from, and the corner that sizes it.

import { type ReactNode, useRef } from "react";
import type { Side } from "../geometry.ts";
import { useStill } from "../kurowire.ts";
import { useUnzoom } from "../stores/unzoom.ts";
import styles from "./cards.module.css";

const SIDES: readonly Side[] = ["left", "right", "top", "bottom"];

export function Rim({
	id,
	name,
	lower = 0,
	children,
}: {
	readonly id: string;
	readonly name: string;
	/** How much lower than its place the card is drawn: an uplink ends at the place. */
	readonly lower?: number;
	/** The corner, where it has one. */
	readonly children?: ReactNode;
}) {
	const { acts, camera } = useStill();
	const rim = useRef<HTMLDivElement>(null);
	useUnzoom(camera.resting, rim);
	const dots = SIDES.map((side) => (
		<button
			aria-label={`Uplink ${name} from its ${side} side`}
			className={styles.port}
			data-kurowire-port={side}
			key={side}
			onPointerDown={(event) => acts.grab({ kind: "link", id, side }, event)}
			tabIndex={-1}
			title="Drag to add an uplink"
			type="button"
		/>
	));
	return (
		<div className={styles.rim} ref={rim} style={lower === 0 ? undefined : { insetBlockStart: -lower }}>
			{dots}
			{children}
		</div>
	);
}
