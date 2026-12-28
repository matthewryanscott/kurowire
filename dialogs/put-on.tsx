// A session that is there already, put on a grid in one step: which grid, who it is there, and what that changes for it.
// From the session's menu in the sidebar one picks the grid, from a grid the session (`existing.tsx`).

import { type SessionId, type ThingId, Workspace, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import {
	useAction,
	useHost,
	useLinks,
	useLocate,
	useMakeIn,
	useThing,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useMemo, useState, useSyncExternalStore } from "react";
import { Does } from "../action-icons.tsx";
import { clashOf, freeName, takenOn } from "../board/names.ts";
import { GridKind } from "../contract.ts";
import { folders } from "../folders.ts";
import type { Point } from "../geometry.ts";
import shared from "../kurowire.module.css";
import type { Edit } from "../kurowire.ts";
import { puttingOn } from "../putting-on.ts";
import { useRoles } from "../roles/held.ts";
import { CORE, NAME_MAX, type Sector } from "../shapes.ts";
import { sure } from "../sure.ts";
import { capital, onGridWords, shortened, worded } from "../words.ts";
import { Actions, Form, Frame, Submit } from "./frame.tsx";
import { useOnGrid } from "./on-grid.ts";
import { isSaid, type Move, useMove, useNewFolder, WhatChanges } from "./what-changes.tsx";
import { useGrids, type Which, WhichGrid, WhichSector } from "./which-grid.tsx";
import { type Draft, Fields } from "./who.tsx";

/** Where on a grid it goes, begun there. */
export interface Onto {
	readonly which: Which;
	readonly sector: string;
	readonly at: Point | undefined;
}

/** The dialog a session's menu in the sidebar asked for, drawn beside the page. */
export function PutOnAsked() {
	const session = useSyncExternalStore(puttingOn.subscribe, () => puttingOn.session);
	const onClose = () => puttingOn.ask(undefined);
	return session === undefined ? null : <PutOn key={session} onClose={onClose} session={session} />;
}

interface Asked {
	readonly session: SessionId;
	/** Left out: the person picks the grid. */
	readonly onto?: Onto | undefined;
	readonly onClose: () => void;
}

const FACTS = ["info", "activity"] as const;

/** What the page knows of a session: its name, the places it is in, from Pi down, and whether it works. */
function useSession(session: SessionId) {
	const workspace = session as string as WorkspaceId;
	const hold = useWorkspace(workspace, FACTS);
	const at = useLocate(useMemo(() => ({ kind: "workspace", workspace }) as const, [workspace]));
	if (hold.kind !== "ready" || at.kind !== "ready") {
		return;
	}
	const { data, can } = hold.held;
	const { attention, summary } = data.activity;
	return {
		name: data.info.name,
		isPrivate: data.info.present && data.info.private,
		// One that asks the person something is in the middle of a run, too.
		isWorking: attention === "needs-you" || markOf({ attention, summary, marks: {} }) === "working",
		mayChange: can.rename !== undefined,
		above: at.path.slice(0, -1),
	};
}
type Session = NonNullable<ReturnType<typeof useSession>>;

export function PutOn({ session, onto, onClose }: Asked) {
	const known = useSession(session);
	return (
		<Frame
			name="put-on"
			onClose={onClose}
			title={`Put ${shortened(known?.name || "a session", TITLE_MAX)} on ${onto === undefined ? "a" : "the"} grid`}
		>
			{known === undefined ? <Looking /> : <Choose known={known} onClose={onClose} onto={onto} session={session} />}
		</Frame>
	);
}

/** How much of a session's title the dialog's own has room for. */
const TITLE_MAX = 60;

const Looking = () => <p className={shared.muted}>Looking…</p>;

type Given = Asked & { readonly known: Session };

/** Once the grids are known: a first one is picked, the nearest. */
function Choose(given: Given) {
	const { known, onClose, onto } = given;
	const path = useMemo(() => known.above.map(({ workspace }) => workspace), [known.above]);
	const found = useGrids(path);
	const [picked, setPicked] = useState(onto?.which);
	const which = picked ?? found?.[0];
	if (!known.mayChange) {
		return (
			<>
				<p>You can look at this session, not change it: that takes Editor in it.</p>
				<Actions onClose={onClose} />
			</>
		);
	}
	if (which === undefined) {
		return found === undefined ? (
			<Looking />
		) : (
			<>
				<p>There is no grid you may change, and no place to make one in.</p>
				<Actions onClose={onClose} />
			</>
		);
	}
	const choice =
		onto !== undefined || found === undefined ? null : (
			<WhichGrid grids={found} near={path} onPick={setPicked} picked={which} />
		);
	return <PutOnForm {...given} choice={choice} onMade={setPicked} which={which} />;
}

const GRID = ["agents", "cells", "sectors"] as const;
/** A name that is taken gets a number behind it. */
const NUMBERED = 4;
/** What a grid made here is called. */
const NEW_GRID = "Kurowire";

/** What the page knows of the grid picked; one to be made has nobody on it. */
function useGrid({ workspace, thing }: Which) {
	const hold = useThing(GridKind, workspace, thing as never, GRID);
	const grid = hold.kind === "ready" ? hold.held : undefined;
	return {
		isKnown: thing === undefined || grid !== undefined,
		mayChange: grid === undefined || grid.can.edit !== undefined,
		agents: grid?.data.agents ?? [],
		cells: grid?.data.cells ?? [],
		sectors: grid?.data.sectors ?? [],
	};
}

/** Who the session is to be there: what the person says, and else its own name and nothing more. */
function useWho(name: string, taken: readonly string[]) {
	const [typed, setTyped] = useState<Partial<Draft>>({});
	const draft: Draft = { name: nameFor(name, taken), role: "", brief: "", operator: false, ...typed };
	const said = { ...draft, name: draft.name.trim(), role: draft.role.trim() };
	// Offered another, it is the card's alone: a long title isn't cut for that.
	const renames = typed.name !== undefined && said.name !== name;
	return {
		draft,
		said,
		change: (some: Partial<Draft>) => setTyped({ ...typed, ...some }),
		renames,
		note: noteOf(name, said.name, renames),
	};
}

/** What becomes of a session's title that is called `name` on the grid, where that is another. */
function noteOf(title: string, name: string, renames: boolean): string | undefined {
	if (title === name || name === "") {
		return undefined;
	}
	return renames
		? `Its session is renamed to “${name}” too.`
		: `On the grid it is called “${name}”. Its session keeps its title.`;
}

/** The name offered for a session with title `title`: as much of it as a card's may have, and nobody's there yet. */
function nameFor(title: string, taken: readonly string[]): string {
	const most = NAME_MAX - NUMBERED;
	const short = title.length > most ? title.slice(0, most).replace(CUT_WORD, "") : title;
	return freeName(taken, short.trim() || "Session");
}
const CUT_WORD = /\s\S*$/u;

/** The sector it goes to: the one picked, on the grid it was picked on, though it is closed by now. */
function useSector({ thing }: Which, sectors: readonly Sector[], first = CORE) {
	const [picked, setPicked] = useState({ thing, sector: first });
	const into = picked.thing === thing ? picked.sector : CORE;
	return {
		into,
		sector: sectors.find(({ id }) => id === into),
		setSector: (sector: string) => setPicked({ thing, sector }),
	};
}

/** Why it can't go to `sector`; `undefined`: it can, or the grid isn't known yet. */
function sectorProblem({ sectors }: ReturnType<typeof useGrid>, sector: Sector | undefined): string | undefined {
	if (sectors.length === 0 || sector?.state === "ready") {
		return undefined;
	}
	return sector === undefined || sector.state === "closing"
		? "That sector is closed. Pick another one"
		: `${sector.name} isn't ready yet: its folder is still being prepared`;
}

function PutOnForm({
	session,
	known,
	onto,
	which,
	choice,
	onMade,
	onClose,
}: Given & {
	readonly which: Which;
	/** The grids to pick from. */
	readonly choice: ReactNode;
	readonly onMade: (which: Which) => void;
}) {
	// Those of the project it goes to, wherever it is now.
	const roles = useRoles(which.workspace);
	const links = useLinks();
	const grid = useGrid(which);
	const { into, sector, setSector } = useSector(which, grid.sectors, onto?.sector);
	const { draft, said, change, renames, note } = useWho(known.name, takenOn(grid));
	const move = useMove(session, known.above, which);
	const folder = useNewFolder(session, which.workspace, sector);
	const { pending, error, send } = usePutOn(session, which, move);
	const onGrid = useOnGrid([session]);
	const other = onGrid.get(session);
	const problem =
		other === undefined || grid.agents.some(({ id }) => id === session)
			? (problemWith(grid, session, said.name) ?? sectorProblem(grid, sector))
			: `It is ${onGridWords(other)}`;
	const isKnown = grid.isKnown && onGrid.has(session) && folder !== "loading" && isSaid(move);
	const ready = isKnown && problem === undefined && said.name !== "";
	const put = async () => {
		const thing = await send({ ...said, ...onto?.at, sector: into, rename: renames }, (made) =>
			onMade({ ...which, thing: made, name: NEW_GRID }),
		);
		if (thing === undefined) {
			return;
		}
		folders.ask({ grid: thing, card: session });
		if (onto === undefined) {
			links.open({ kind: "thing", workspace: which.workspace, thing });
		}
		onClose();
	};
	return (
		<Form onSend={() => void put()} ready={ready && !pending}>
			{choice}
			<WhichSector onPick={setSector} picked={into} sectors={grid.sectors} />
			{/* Under what brings it about, and above the first field: Enter there sends it all. */}
			<WhatChanges
				folder={folder === "loading" || sectorProblem(grid, sector) !== undefined ? undefined : folder}
				isOperator={said.operator}
				isPrivate={known.isPrivate}
				isWorking={known.isWorking}
				move={move}
				session={session}
			/>
			<Fields
				cell={undefined}
				draft={draft}
				note={note}
				onChange={change}
				onPick={({ name, brief, operator }) => change({ role: name, brief, operator })}
				roles={roles}
			/>
			<Actions error={error ?? problem} holds={true} onClose={onClose}>
				<Submit icon={<Does.PutOnGrid />} disabled={!ready} pending={pending}>
					{move === undefined ? "Put on grid" : "Move and put on grid"}
				</Submit>
			</Actions>
		</Form>
	);
}

/** Why session `session` can't be put on `grid` as `name`; `undefined`: it can. */
function problemWith(grid: ReturnType<typeof useGrid>, session: SessionId, name: string) {
	if (!grid.mayChange) {
		return NOT_YOURS;
	}
	if (grid.agents.some(({ id }) => id === session)) {
		return "It is on this grid already";
	}
	const clash = clashOf(grid, name);
	return clash && capital(clash);
}
const NOT_YOURS = "You can look at this grid, not change it";

type Adopt = Omit<Parameters<Edit["adopt"]>[0], "session" | "sector"> & { readonly sector: string };

/** Does it: a grid made where there is none, the session moved where it is elsewhere, and then put on. */
function usePutOn(session: SessionId, { thing, workspace, place }: Which, move: Move | undefined) {
	const action = useAction();
	const host = useHost();
	const makeIn = useMakeIn();
	const [hasMoved, setMoved] = useState(false);
	/** The grid it is on then; `undefined`: it was refused, and `error` says why. `onMade`: with a grid made for it. */
	const send = async (as: Adopt, onMade: (grid: ThingId) => void): Promise<ThingId | undefined> => {
		const done = await action.run((context) =>
			host.root(async (ctx) => {
				const grid = thing ?? (await makeIn(workspace, GridKind, { name: NEW_GRID, input: {} }, ctx)).thing;
				if (thing === undefined) {
					onMade(grid);
				}
				// All there is to refuse is asked for before the move, which changes who has access to it.
				const edit = withTicks(await ctx.get(GridKind.contract, { workspace, thing: grid as never }), "edit");
				if (edit === undefined) {
					throw new Error(NOT_YOURS);
				}
				await edit.checkAdopt({ session, sector: as.sector }, ctx);
				if (move !== undefined) {
					const from = withTicks(await ctx.get(Workspace, { workspace: move.parent }), "move");
					await sure(from).moveWorkspace({ workspace: session as string as WorkspaceId, to: workspace }, ctx);
					setMoved(true);
				}
				await edit.adopt({ session, ...as }, ctx);
				return grid;
			}, context),
		);
		return done.kind === "done" ? done.value : undefined;
	};
	const moved = hasMoved ? `It is in ${place} now, but not on the grid. ` : "";
	const error = action.error === undefined ? undefined : `${moved}${worded(action.error)}`;
	return { pending: action.pending, error, send };
}
