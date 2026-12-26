// Asks before something is done that no undo brings back in full: what it does, in plain words, and the way out. It
// opens with the keys on Cancel.

import type { ReactNode } from "react";
import styles from "./dialogs.module.css";
import { Actions, Frame, Submit } from "./frame.tsx";

export function Ask({
	name,
	title,
	yes,
	ends = true,
	pending = false,
	error,
	onYes,
	onClose,
	children,
}: {
	readonly name: string;
	readonly title: string;
	/** What the button that does it says: what it does, to whom. */
	readonly yes: string;
	/** Whether it ends something: its button is red. */
	readonly ends?: boolean;
	readonly pending?: boolean;
	readonly error?: string | undefined;
	readonly onYes: () => void;
	readonly onClose: () => void;
	/** What it does. */
	readonly children: ReactNode;
}) {
	return (
		<Frame name={name} onClose={onClose} title={title}>
			<div className={styles.form}>
				<div className={styles.explained}>{children}</div>
				<Actions error={error} onClose={onClose}>
					<Submit onClick={onYes} pending={pending} {...(ends ? { semantic: "negative" } : {})}>
						{yes}
					</Submit>
				</Actions>
			</div>
		</Frame>
	);
}
