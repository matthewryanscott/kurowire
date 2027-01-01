// A thing of the project's, as Pi shows it.

import type { ThingId, ViewId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { HostedView } from "@earendil-works/pi-roam/v1/web";
import styles from "./hosted.module.css";

/** `piece`: which part of it is open, where it has several. */
export const Hosted = ({
	view,
	thing,
	workspace,
	piece,
	onPiece,
}: {
	readonly view?: ViewId | undefined;
	readonly thing: ThingId;
	readonly workspace: WorkspaceId;
	readonly piece: readonly string[];
	readonly onPiece: (piece: readonly string[]) => void;
}) => (
	<div className={styles.hosted}>
		<HostedView
			{...(view === undefined ? {} : { view })}
			onPiece={onPiece}
			piece={piece}
			target={{ kind: "thing", workspace, thing }}
		/>
	</div>
);
