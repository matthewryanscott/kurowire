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
import { folded, freeName } from "../board/names.ts";
import { GridKind } from "../contract.ts";
import { folders } from "../folders.ts";
import type { Point } from "../geometry.ts";
import { useLibrary } from "../grid/library.ts";
import type { Edit } from "../kurowire.ts";
import { puttingOn } from "../putting-on.ts";
import { CORE, NAME_MAX } from "../shapes.ts";
import { sure } from "../sure.ts";
import { worded } from "../words.ts";
import { Actions, Form, Frame, Submit } from "./frame.tsx";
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
		isWorking: markOf({ attention, summary, marks: {} }) === "working",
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
			title={`Put ${known?.name || "a session"} on ${onto === undefined ? "a" : "the"} grid`}
		>
			{known === undefined ? null : <Choose known={known} onClose={onClose} onto={onto} session={session} />}
		</Frame>
	);
}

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
		return (
			<>
				{found === undefined ? null : <p>There is no grid you may change, and no place to make one in.</p>}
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

const GRID = ["agents", "sectors"] as const;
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
		sectors: grid?.data.sectors ?? [],
	};
}

/** Who the session is to be there: what the person says, and else its own name and nothing more. */
function useWho(name: string, taken: readonly string[]) {
	const [typed, setTyped] = useState<Partial<Draft>>({});
	const called = freeName(taken, name.slice(0, NAME_MAX - NUMBERED).trim() || "Session");
	const draft: Draft = { name: called, role: "", brief: "", operator: false, ...typed };
	return {
		draft,
		said: { ...draft, name: draft.name.trim(), role: draft.role.trim() },
		change: (some: Partial<Draft>) => setTyped({ ...typed, ...some }),
	};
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
	const { roles } = useLibrary();
	const links = useLinks();
	const grid = useGrid(which);
	const [wanted, setSector] = useState(onto?.sector ?? CORE);
	const sector = grid.sectors.find(({ id }) => id === wanted) ?? grid.sectors[0];
	const into = sector?.id ?? CORE;
	const { draft, said, change } = useWho(
		known.name,
		grid.agents.map(({ name }) => name),
	);
	const move = useMove(session, known.above, which);
	const folder = useNewFolder(session, which.workspace, sector);
	const { pending, error, send } = usePutOn(session, which, move);
	const problem = problemWith(grid, session, said.name);
	const ready = grid.isKnown && folder !== "loading" && problem === undefined && said.name !== "" && isSaid(move);
	const put = async () => {
		const thing = await send({ ...said, ...onto?.at, sector: into }, (made) =>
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
				folder={folder === "loading" ? undefined : folder}
				isPrivate={known.isPrivate}
				isWorking={known.isWorking}
				move={move}
				session={session}
			/>
			<Fields
				cell={undefined}
				draft={draft}
				onChange={change}
				onPick={({ name, brief, operator }) => change({ role: name, brief, operator })}
				roles={roles}
			/>
			<Actions error={error ?? problem} onClose={onClose}>
				<Submit disabled={!ready} pending={pending}>
					{move === undefined ? "Put on grid" : "Move and put on grid"}
				</Submit>
			</Actions>
		</Form>
	);
}

/** Why session `session` can't be put on `grid` as `name`; `undefined`: it can. */
function problemWith({ mayChange, agents }: ReturnType<typeof useGrid>, session: SessionId, name: string) {
	if (!mayChange) {
		return NOT_YOURS;
	}
	if (agents.some(({ id }) => id === session)) {
		return "It is on this grid already";
	}
	return agents.some((agent) => folded(agent.name) === folded(name))
		? `There is an agent named ${name} on this grid already`
		: undefined;
}
const NOT_YOURS = "You can look at this grid, not change it";

type Adopt = Omit<Parameters<Edit["adopt"]>[0], "session">;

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
				// Asked for before the move: a grid one may not change is no reason for one.
				const edit = withTicks(await ctx.get(GridKind.contract, { workspace, thing: grid as never }), "edit");
				if (edit === undefined) {
					throw new Error(NOT_YOURS);
				}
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
