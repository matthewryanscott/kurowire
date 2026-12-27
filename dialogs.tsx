// The grid's dialogs, one at a time. Each asks for what can't be guessed and offers the rest filled in; what they are made
// of is in `dialogs/frame.tsx`.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { AgentDialog } from "./dialogs/agent.tsx";
import { BackDialog } from "./dialogs/back.tsx";
import { CellDialog } from "./dialogs/cell.tsx";
import { CloseDialog } from "./dialogs/close.tsx";
import { DaemonsDialog } from "./dialogs/daemons.tsx";
import { DeleteGrid } from "./dialogs/delete.tsx";
import { ExistingDialog } from "./dialogs/existing.tsx";
import { FindDialog } from "./dialogs/find.tsx";
import { MergeDialog } from "./dialogs/merge.tsx";
import { MoveDialog } from "./dialogs/move.tsx";
import { NoteDialog, ScopeDialog } from "./dialogs/note.tsx";
import { ProtocolsDialog } from "./dialogs/protocols.tsx";
import { DissolveDialog, RemoveDialog } from "./dialogs/remove.tsx";
import { RolesDialog } from "./dialogs/roles.tsx";
import { SectorDialog } from "./dialogs/sector.tsx";
import { SettingsDialog } from "./dialogs/settings.tsx";
import { StopDialog } from "./dialogs/stop.tsx";
import { TakeBackDialog } from "./dialogs/take-back.tsx";
import { WriteDialog } from "./dialogs/write.tsx";
import type { Dialog } from "./kurowire.ts";
import type { RolesHeld } from "./roles/held.ts";
import type { Protocol } from "./shapes.ts";

export function Dialogs({
	dialog,
	onClose,
	roles,
	protocols,
	removeProtocol,
	write,
}: {
	readonly dialog: Dialog;
	readonly onClose: () => void;
	readonly roles: RolesHeld;
	readonly protocols: readonly Protocol[];
	readonly removeProtocol: ((id: string) => void) | undefined;
	/** Sends the person's own words to agents. */
	readonly write: (ids: readonly SessionId[], text: string) => Promise<void>;
}) {
	switch (dialog.kind) {
		case "agent":
			return <AgentDialog dialog={dialog} key={dialog.id ?? "new"} onClose={onClose} roles={roles} write={write} />;
		case "note":
			return <NoteDialog dialog={dialog} onClose={onClose} />;
		case "scope":
			return <ScopeDialog dialog={dialog} onClose={onClose} />;
		case "sector":
			return <SectorDialog protocols={protocols} onClose={onClose} />;
		case "merge":
			return <MergeDialog onClose={onClose} sector={dialog.sector} />;
		case "close":
			return <CloseDialog onClose={onClose} sector={dialog.sector} />;
		case "takeBack":
			return <TakeBackDialog onClose={onClose} task={dialog.task} />;
		case "stop":
			return <StopDialog ids={dialog.ids} onClose={onClose} />;
		case "remove":
			return <RemoveDialog {...dialog} onClose={onClose} />;
		case "dissolve":
			return <DissolveDialog {...dialog} onClose={onClose} />;
		case "move":
			return <MoveDialog {...dialog} onClose={onClose} />;
		case "back":
			return <BackDialog {...dialog} onClose={onClose} />;
		case "protocols":
			return (
				<ProtocolsDialog
					protocols={protocols}
					onClose={onClose}
					onRemove={removeProtocol}
					saving={dialog.saving === true}
				/>
			);
		case "daemons":
			return <DaemonsDialog onClose={onClose} to={dialog.to} />;
		case "settings":
			return <SettingsDialog onClose={onClose} />;
		case "deleteGrid":
			return <DeleteGrid onClose={onClose} />;
		case "write":
			return <WriteDialog cell={dialog.cell} ids={dialog.ids} onClose={onClose} write={write} />;
		case "cell":
			return <CellDialog dialog={dialog} onClose={onClose} roles={roles} />;
		case "roles":
			return <RolesDialog name={dialog.name} onClose={onClose} roles={roles} />;
		case "existing":
			return <ExistingDialog dialog={dialog} onClose={onClose} />;
		case "find":
			return <FindDialog onClose={onClose} />;
	}
}
