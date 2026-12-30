// The grid's dialogs, one at a time. Each asks for what can't be guessed and offers the rest filled in; what they are made
// of is in `dialogs/frame.tsx`.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ActivitySheet } from "./activity.tsx";
import { AgentDialog } from "./dialogs/agent.tsx";
import { BackDialog } from "./dialogs/back.tsx";
import { CellDialog } from "./dialogs/cell.tsx";
import { CloseDialog } from "./dialogs/close.tsx";
import { DaemonsDialog } from "./dialogs/daemons.tsx";
import { DeleteNotesDialog } from "./dialogs/delete-notes.tsx";
import { ExistingDialog } from "./dialogs/existing.tsx";
import { ExportDialog } from "./dialogs/export.tsx";
import { FindDialog } from "./dialogs/find.tsx";
import { GroupWithDialog } from "./dialogs/group-with.tsx";
import { MergeDialog } from "./dialogs/merge.tsx";
import { MoveDialog } from "./dialogs/move.tsx";
import { NoteDialog, ScopeDialog } from "./dialogs/note.tsx";
import { DissolveDialog, RemoveDialog } from "./dialogs/remove.tsx";
import { RenameGroupDialog, RenameSectorDialog } from "./dialogs/rename-group.tsx";
import { SaveProtocolDialog } from "./dialogs/save-protocol.tsx";
import { SectorDialog } from "./dialogs/sector.tsx";
import { StopDialog } from "./dialogs/stop.tsx";
import { TakeBackDialog } from "./dialogs/take-back.tsx";
import { WriteDialog } from "./dialogs/write.tsx";
import type { Dialog } from "./kurowire.ts";
import { usePhone } from "./phone/form.ts";
import type { RolesHeld } from "./roles/held.ts";
import { RunsDialog } from "./runs/dialog.tsx";
import type { LibraryHeld } from "./settings/gallery.tsx";
import { SettingsWindow } from "./settings/window.tsx";
import { CardSheet } from "./sheets/card.tsx";
import { Keeps } from "./sheets/kept.tsx";
import { MoreSheet } from "./sheets/more.tsx";
import { NewSheet } from "./sheets/new.tsx";
import { PlanSheet } from "./sheets/plan.tsx";
import { RunningSheet } from "./sheets/running.tsx";
import { RunsSheet } from "./sheets/runs.tsx";
import { ToSectorSheet } from "./sheets/to-sector.tsx";
import { UplinksSheet } from "./sheets/uplinks.tsx";
import { WhereSheet } from "./sheets/where.tsx";
import { PartWindow, ThingWindow } from "./shown/window.tsx";

export function Dialogs({
	dialog,
	at,
	onClose,
	roles,
	library,
	write,
}: {
	readonly dialog: Dialog;
	/** Whose card is open over the grid. */
	readonly at: string | undefined;
	readonly onClose: () => void;
	readonly roles: RolesHeld;
	readonly library: LibraryHeld;
	/** Sends the person's own words to agents. */
	readonly write: (ids: readonly SessionId[], text: string) => Promise<void>;
}) {
	const isPhone = usePhone();
	switch (dialog.kind) {
		case "agent":
			return <AgentDialog dialog={dialog} key={dialog.id ?? "new"} onClose={onClose} roles={roles} write={write} />;
		case "note":
			return <NoteDialog dialog={dialog} onClose={onClose} />;
		case "scope":
			return <ScopeDialog dialog={dialog} onClose={onClose} />;
		case "sector":
			return (
				<Keeps of="sector">
					<SectorDialog onClose={onClose} protocols={library.protocols} />
				</Keeps>
			);
		case "merge":
			return <MergeDialog onClose={onClose} sector={dialog.sector} />;
		case "close":
			return <CloseDialog onClose={onClose} sector={dialog.sector} />;
		case "takeBack":
			return <TakeBackDialog onClose={onClose} task={dialog.task} />;
		case "stop":
			return <StopDialog ids={dialog.ids} onClose={onClose} />;
		case "runs":
			return isPhone ? (
				<RunsSheet of={dialog.of} onClose={onClose} />
			) : (
				<RunsDialog of={dialog.of} onClose={onClose} />
			);
		case "remove":
			return <RemoveDialog {...dialog} onClose={onClose} />;
		case "dissolve":
			return <DissolveDialog {...dialog} onClose={onClose} />;
		case "move":
			return <MoveDialog {...dialog} onClose={onClose} />;
		case "back":
			return <BackDialog {...dialog} onClose={onClose} />;
		case "deleteNotes":
			return <DeleteNotesDialog ids={dialog.ids} onClose={onClose} />;
		case "groupWith":
			return <GroupWithDialog ids={dialog.ids} onClose={onClose} />;
		case "renameGroup":
			return <RenameGroupDialog id={dialog.id} onClose={onClose} />;
		case "renameSector":
			return <RenameSectorDialog id={dialog.id} onClose={onClose} />;
		case "export":
			return <ExportDialog ids={dialog.ids} onClose={onClose} />;
		case "saveProtocol":
			return <SaveProtocolDialog onClose={onClose} protocols={library.protocols} />;
		case "daemons":
			return <DaemonsDialog onClose={onClose} to={dialog.to} />;
		case "settings":
			return (
				<SettingsWindow at={dialog.at} library={library} newRole={dialog.newRole} onClose={onClose} roles={roles} />
			);
		case "write":
			return <WriteDialog cell={dialog.cell} ids={dialog.ids} onClose={onClose} write={write} />;
		case "cell":
			return <CellDialog dialog={dialog} onClose={onClose} roles={roles} />;
		case "existing":
			return <ExistingDialog dialog={dialog} onClose={onClose} />;
		case "find":
			return <FindDialog onClose={onClose} />;
		case "part":
			return <PartWindow dialog={dialog} onClose={onClose} />;
		case "thing":
			return <ThingWindow dialog={dialog} onClose={onClose} />;
		case "new":
			return <NewSheet dialog={dialog} onClose={onClose} roles={roles} write={write} />;
		case "where":
			return <WhereSheet at={at} onClose={onClose} part={dialog.part} />;
		case "more":
			return <MoreSheet onClose={onClose} />;
		case "card":
			return <CardSheet at={at} id={dialog.id} onClose={onClose} />;
		case "plan":
			return <PlanSheet id={dialog.id} onClose={onClose} />;
		case "uplinks":
			return <UplinksSheet id={dialog.id} onClose={onClose} />;
		case "toSector":
			return <ToSectorSheet ids={dialog.ids} onClose={onClose} />;
		case "running":
			return <RunningSheet onClose={onClose} />;
		case "activity":
			return <ActivitySheet onClose={onClose} />;
	}
}
