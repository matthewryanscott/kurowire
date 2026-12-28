// What one can do said by its icon alone: where the same stands in every row, or where everybody knows the sign. Its name
// comes at once as it is pointed at or has the focus, and is read out. What it does to whom, a screen reader is told.

import { IconButton } from "@earendil-works/elanor-react";
import type { ComponentType } from "react";
import { Hint } from "../controls/hint.tsx";
import styles from "./sign.module.css";

export function Sign({
	Icon,
	label,
	of,
	ends = false,
	...more
}: {
	readonly Icon: ComponentType;
	/** What it does; with "…" where it asks first. */
	readonly label: string;
	/** To whom or to what: many stand in one list. */
	readonly of: string;
	/** Whether it ends something: it is red as one is about to press it. */
	readonly ends?: boolean;
	readonly onClick: () => void;
	readonly disabled?: boolean;
	readonly type?: "button";
	readonly [handle: `data-kurowire-${string}`]: string | undefined;
}) {
	const asks = label.endsWith("…");
	const plain = asks ? label.slice(0, -1) : label;
	return (
		<Hint label={label} soon={true}>
			<IconButton
				aria-label={`${plain}: ${of}${asks ? "…" : ""}`}
				className={styles.sign}
				data-ends={ends ? "" : undefined}
				{...more}
			>
				<Icon />
			</IconButton>
		</Hint>
	);
}
