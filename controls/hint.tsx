// What a control is called, and its keys, where it is pointed at.

import { Tooltip } from "@earendil-works/elanor-react";
import { useCommandKeys } from "@earendil-works/pi-roam/v1/web";
import type { ReactElement } from "react";
import { COMMANDS } from "../commands.ts";
import styles from "../kurowire.module.css";

/** So long the pointer rests on one, in milliseconds: not on its way over it. */
const SOON = 120;

/** A control with its name and keys on hover. */
export function Hint({
	of,
	label,
	soon = false,
	side = "top",
	children,
}: {
	readonly of?: keyof typeof COMMANDS;
	readonly label: string;
	/** Whether it comes nearly at once: there are no words but these. */
	readonly soon?: boolean;
	/** Where it stands: beside what has something to read above it. */
	readonly side?: "top" | "right";
	readonly children: ReactElement<Record<string, unknown>>;
}) {
	const keys = useCommandKeys(COMMANDS[of ?? "clear"]);
	return (
		<Tooltip.Root>
			<Tooltip.Trigger {...(soon ? { delay: SOON } : {})} render={children} />
			<Tooltip.Portal>
				<Tooltip.Positioner side={side}>
					<Tooltip.Popup data-kurowire-look="">
						{label}
						{of === undefined || keys === null ? null : <kbd className={styles.keys}>{keys}</kbd>}
					</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}
