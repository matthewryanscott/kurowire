// A grid in a session, where nobody can be: before 0.15 one could be made there. It says so, and how to be rid of it.

import { Button } from "@earendil-works/elanor-react";
import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ConfirmSheet, useLinks, useLocate, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useMemo, useState } from "react";
import { KuroWaiting } from "./kuro.tsx";
import { useKurowire } from "./kurowire.ts";
import styles from "./welcome.module.css";

/** Whether the grid shown is in a session. */
export function useIsInSession(): boolean {
	const { workspace, grid } = useKurowire();
	const at = useLocate(
		useMemo(() => ({ kind: "thing", workspace, thing: grid as ThingId }) as const, [workspace, grid]),
	);
	return at.kind === "ready" && at.placement === "here" && at.path.at(-1)?.kind === SessionWorkspace.name;
}

export const InSession = () => (
	<div className={styles.welcome} data-kurowire-in-session="">
		<KuroWaiting />
		<h2>Nobody can be on this grid</h2>
		<p>
			It is in a session. Agents are sessions of their own, and a session holds no others. A grid in the project has
			room for them, and for this session: “Put on a grid…” in its menu in the sidebar does that.
		</p>
		<Delete />
	</div>
);

const NOTHING = [] as const;

/** Deletes the grid, for who may. */
function Delete() {
	const { workspace, grid } = useKurowire();
	const place = useWorkspace(workspace, NOTHING);
	const links = useLinks();
	const [asking, setAsking] = useState(false);
	const move = place.kind === "ready" ? place.held.can.move : undefined;
	const remove = async (context: Parameters<NonNullable<typeof move>["removeThing"]>[1]) => {
		await move?.removeThing({ thing: grid as ThingId }, context);
		links.open({ kind: "workspace", workspace: workspace as WorkspaceId });
	};
	return move === undefined ? null : (
		<>
			<Button data-kurowire-delete-grid="" hierarchy="secondary" onClick={() => setAsking(true)} semantic="negative">
				Delete this grid…
			</Button>
			{asking ? (
				<ConfirmSheet
					act="Delete grid"
					data={{ "data-kurowire-confirm": "" }}
					onClose={() => setAsking(false)}
					onConfirm={remove}
					text="The session stays, with all that was said in it and its notes."
					title="Delete this grid?"
				/>
			) : null}
		</>
	);
}
