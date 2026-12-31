// The two sheets a group lies on. Their edges look out behind its card, so one sees from far away that several lie here. The card
// is as much lower in its place (`STACK` in `stores/levels.ts`): nothing of it is drawn beyond that.

import type { PointerEvent } from "react";
import styles from "./stack.module.css";

/** `onGrab`: takes the group along by them. */
export const Stack = ({ onGrab }: { readonly onGrab?: ((event: PointerEvent) => void) | undefined }) => (
	<div aria-hidden="true" className={styles.stack} data-kurowire-stack="" onPointerDown={onGrab}>
		<i />
		<i />
	</div>
);
