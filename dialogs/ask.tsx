// Asks before something is done that no undo brings back: what it does, in plain words, and the way out.

import type { ReactNode } from "react";
import type { Edit } from "../kurowire.ts";
import styles from "./dialogs.module.css";
import { Actions, type Context, Frame, Submit, useCalls } from "./frame.tsx";

export function Ask({
	name,
	title,
	yes,
	call,
	done,
	onClose,
	children,
}: {
	readonly name: string;
	readonly title: string;
	/** The words on the button that does it. */
	readonly yes: string;
	readonly call: (edit: Edit, context: Context) => Promise<unknown>;
	/** What the grid says once it is done. */
	readonly done: string;
	readonly onClose: () => void;
	/** What it does. */
	readonly children: ReactNode;
}) {
	const { pending, error, run } = useCalls(onClose);
	return (
		<Frame name={name} onClose={onClose} title={title}>
			<div className={styles.form}>
				{children}
				<Actions error={error} onClose={onClose}>
					<Submit onClick={() => void run(call, { say: done })} pending={pending} semantic="negative">
						{yes}
					</Submit>
				</Actions>
			</div>
		</Frame>
	);
}
