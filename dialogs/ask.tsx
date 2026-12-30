// Asks before something leaves the grid, or is done that no undo brings back in full: what it does, in plain words, and
// the way out. It
// opens with the keys on Cancel. What it asks may be settled meanwhile, by somebody else or by itself: then it says so, and
// there is only the way out.

import { Button } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";
import styles from "./dialogs.module.css";
import { Actions, Frame, Submit, Ways } from "./frame.tsx";

export function Ask({
	name,
	title,
	yes,
	icon,
	ends = true,
	over,
	looking = false,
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
	/** The one of what it does; left out: it only leaves. */
	readonly icon?: ReactNode;
	/** Whether it ends something: its button is red. */
	readonly ends?: boolean;
	/** Why there is nothing left to do; `undefined`: there is. Its own doing isn't meant (`pending`). */
	readonly over?: string | undefined;
	/** Whether something is still being read that one should know first. */
	readonly looking?: boolean;
	readonly pending?: boolean;
	readonly error?: string | undefined;
	readonly onYes: () => void;
	readonly onClose: () => void;
	/** What it does. */
	readonly children: ReactNode;
}) {
	if (over !== undefined && !pending) {
		return <Over name={name} onClose={onClose} title={title} words={over} />;
	}
	return (
		<Frame low={true} name={name} onClose={onClose} title={title}>
			<div className={styles.form}>
				<div className={styles.explained}>{children}</div>
				<Actions asks={true} error={error} holds={true} onClose={onClose}>
					<Submit
						disabled={looking}
						icon={icon}
						// The second press of a double click was meant for what opened this.
						onClick={({ detail }) => (detail > 1 ? undefined : onYes())}
						pending={pending}
						{...(ends ? { semantic: "negative" } : {})}
					>
						{yes}
					</Submit>
				</Actions>
			</div>
		</Frame>
	);
}

/** A dialog with nothing left to do, and why. */
export const Over = ({
	name,
	title,
	words,
	onClose,
}: {
	readonly name: string;
	readonly title: string;
	readonly words: string;
	readonly onClose: () => void;
}) => (
	<Frame low={true} name={name} onClose={onClose} title={title}>
		<div className={styles.form}>
			<p data-kurowire-over="">{words}</p>
			<Ways>
				<Button hierarchy="primary" onClick={onClose}>
					Close
				</Button>
			</Ways>
		</div>
	</Frame>
);
