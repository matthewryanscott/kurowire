// A library's own page: the roles there are at its place and, on Pi's own, the protocols every grid offers.

import type { ThingViewProps } from "@earendil-works/pi-roam/v1/web";
import type { LibraryKind } from "./contract.ts";
import shared from "./kurowire.module.css";
import styles from "./library.module.css";
import { useRoles } from "./roles/held.ts";
import { RolesPage } from "./roles/window.tsx";
import { Gallery } from "./settings/gallery.tsx";

export const LIBRARY_READ = ["protocols"] as const;

type Props = ThingViewProps<typeof LibraryKind, typeof LIBRARY_READ>;

export function LibraryScreen({ held, workspace }: Props) {
	const roles = useRoles(workspace);
	const { protocols } = held.data;
	const { edit } = held.can;
	return (
		<div className={styles.library} data-kurowire-library="">
			<h2>Roles</h2>
			<RolesPage roles={roles} />
			{roles.project === undefined ? (
				<>
					<h2>Protocols</h2>
					<p className={shared.muted}>
						Crews to start from, on every Kurowire grid. Change anything once it is there, and save your own from
						a grid.
					</p>
					<Gallery
						onRemove={edit === undefined ? undefined : (id, ctx) => edit.removeProtocol({ id }, ctx)}
						protocols={protocols}
					/>
				</>
			) : null}
		</div>
	);
}
