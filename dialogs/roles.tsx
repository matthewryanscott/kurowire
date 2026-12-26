// The roles there are, opened from the grid itself: from the dock, from a new cell, by the command.

import { asNew, NEW } from "../roles/drafts.ts";
import type { RolesHeld } from "../roles/held.ts";
import { RolesWindow } from "../roles/window.tsx";
import { useHaving } from "./having.ts";

export function RolesDialog({
	name,
	roles,
	onClose,
}: {
	/** What a new one is to be called; left out: one looks at those there are. */
	readonly name: string | undefined;
	readonly roles: RolesHeld;
	readonly onClose: () => void;
}) {
	const having = useHaving();
	const start = name === undefined ? undefined : { id: NEW, draft: asNew({ name }, roles) };
	return <RolesWindow having={having} onClose={onClose} roles={roles} start={start} />;
}
