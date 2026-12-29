// How far something is, in as many parts as it has steps.

import type { CSSProperties } from "react";
import styles from "./steps-bar.module.css";

/** The most steps that are parts of their own: more of them would be too narrow to be told apart. */
const PARTS = 12;

export const StepsBar = ({ done, of }: { readonly done: number; readonly of: number }) => (
	<span aria-hidden="true" className={styles.bar}>
		{of > PARTS ? (
			<span className={styles.part} style={{ "--share": done / of } as CSSProperties} />
		) : (
			Array.from({ length: of }, (_, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a step is known by its place alone.
				<span className={styles.part} data-done={index < done ? "" : undefined} key={index} />
			))
		)}
	</span>
);
