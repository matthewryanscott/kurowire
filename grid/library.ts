// The Pi's library, as the grid's page offers it.

import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { LibraryKind } from "../contract.ts";
import { PROTOCOLS } from "../library.ts";
import type { RolesHeld } from "../roles/held.ts";
import type { LibraryHeld } from "../settings/gallery.tsx";

const LIBRARY = ["protocols", "away"] as const;

/** Who may not open the library is offered the defaults that are left (`roles`). */
export function useLibrary({ protocols: left }: RolesHeld): LibraryHeld {
	const listed = useThings(PI_WORKSPACE, { kind: LibraryKind });
	const row = listed.kind === "ready" ? listed.rows.at(-1) : undefined;
	const hold = useThing(LibraryKind, PI_WORKSPACE, row?.thing as never, LIBRARY);
	const held = hold.kind === "ready" ? hold.held : undefined;
	return {
		protocols: held?.data.protocols ?? PROTOCOLS.filter(({ id }) => left.includes(id)),
		away: held?.data.away ?? false,
		edit: held?.can.edit,
	};
}
