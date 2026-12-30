// The ways out of a window one writes in: what isn't saved isn't lost without a question.

import { useState } from "react";
import { listed } from "../words.ts";
import { Ask } from "./ask.tsx";

export function useLeaving({
	unsaved,
	drop,
	onClose,
}: {
	/** What has something in it that isn't saved, by name. */
	readonly unsaved: () => readonly string[];
	/** Forgets what isn't saved. */
	readonly drop: () => void;
	readonly onClose: () => void;
}) {
	const [asked, setAsked] = useState<{ readonly names: readonly string[]; readonly then: () => void }>();
	const go = (then: () => void) => {
		drop();
		then();
	};
	/** Leaves for `then`; left out: closes the window. Whether it did: `false`, it asks first. */
	const leave = (then: () => void = onClose): boolean => {
		const names = unsaved();
		if (names.length > 0) {
			setAsked({ names, then });
			return false;
		}
		// Some fields save as one goes on from them, and Escape alone doesn't.
		if (document.activeElement instanceof HTMLElement) {
			document.activeElement.blur();
		}
		go(then);
		return true;
	};
	const question =
		asked === undefined ? null : (
			<Ask
				name="leave"
				onClose={() => setAsked(undefined)}
				onYes={() => {
					setAsked(undefined);
					go(asked.then);
				}}
				title="Leave without saving?"
				yes="Leave without saving"
			>
				<p>What you wrote in {listed(asked.names)} isn't saved, and is lost.</p>
			</Ask>
		);
	return { leave, question };
}
