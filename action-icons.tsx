// Which icon stands for what one does, everywhere in Kurowire: beside its words, in their colour, and never instead of
// them. Cancel, Close and Done do nothing and have none.

import {
	AddIcon,
	ArrowUpwardIcon,
	CallSplitIcon,
	CloseIcon,
	DeleteIcon,
	EditIcon,
	LanIcon,
	OpenInFullIcon,
	OpenInNewIcon,
	PersonIcon,
	PublicIcon,
	PublishedWithChangesIcon,
	RestartAltIcon,
	StopCircleIcon,
	UndoIcon,
	ViewAgendaIcon,
	VisibilityIcon,
	VisibilityOffIcon,
} from "@earendil-works/pi-roam/v1/web";
import type { ComponentType } from "react";
import { CommitIcon, CopyIcon, FreezeIcon, PlayIcon, RestoreIcon, SaveIcon, SavePlanIcon } from "./icons.tsx";

export const Does = {
	/** Something new: an agent, a role, a sector. */
	Make: AddIcon,
	Save: SaveIcon,
	/** What is on the grid, as a protocol. */
	SavePlan: SavePlanIcon,
	PutOnGrid: LanIcon,
	Copy: CopyIcon,
	/** Its name, or all that can be written about it. */
	Edit: EditIcon,
	Delete: DeleteIcon,
	/** Off the grid, out of a cell, a sector closed, an uplink cut: nothing is deleted. */
	TakeOff: CloseIcon,
	/** What was deleted is there again. */
	Restore: RestoreIcon,
	/** As Kurowire has it, or as it was saved. */
	SetBack: RestartAltIcon,
	/** What one did last, or gave to somebody. */
	Undo: UndoIcon,
	Commit: CommitIcon,
	/** To another sector. */
	Move: CallSplitIcon,
	/** For every project. */
	MakeGlobal: PublicIcon,
	Merge: PublishedWithChangesIcon,
	OpenLarge: OpenInFullIcon,
	GoTo: OpenInNewIcon,
	Send: ArrowUpwardIcon,
	Run: PlayIcon,
	Stop: StopCircleIcon,
	Freeze: FreezeIcon,
	/** What runs in the background, as something that is waited for or as something that is there to stay. */
	Count: VisibilityIcon,
	DontCount: VisibilityOffIcon,
	/** The roles and the protocols there are. */
	Roles: PersonIcon,
	Protocols: ViewAgendaIcon,
} as const satisfies Readonly<Record<string, ComponentType>>;
