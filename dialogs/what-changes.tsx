// What becomes of a session that is put on a grid, said before it is done: the project it moves to and who has access to
// it then, and the folder it works in.

import {
	idOf,
	type KindName,
	MovePreview,
	type MoveReport,
	type SessionId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import {
	ErrorLine,
	type Hold,
	useHeld,
	useMessageText,
	useNames,
	usePeople,
	useThing,
	useThings,
} from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { useConversationLocation, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import type { Sector } from "../shapes.ts";
import { counted, listed } from "../words.ts";
import styles from "./dialogs.module.css";

const REPORT = ["report"] as const;
const SWITCHES = ["disabled"] as const;

/** Whether session `session` can write to other sessions by itself now: on a grid, it can only there. */
export function useWritesToOthers(session: SessionId): boolean {
	const workspace = session as string as WorkspaceId;
	const things = useThings(workspace, { kind: MessagesKind });
	const nearest = things.kind === "ready" ? things.rows.findLast(({ hidden }) => !hidden) : undefined;
	const thing = nearest === undefined ? undefined : idOf(MessagesKind, nearest);
	const hold = useThing(MessagesKind, workspace, thing, SWITCHES);
	// One of the session's own stays as it is.
	const isAbove = nearest !== undefined && nearest.from !== null;
	return isAbove && hold.kind === "ready" && !hold.held.data.disabled.includes("send");
}

/** The move of a session to the project of a grid: the place it leaves, the one it goes to, and what that takes. */
export interface Move {
	readonly parent: WorkspaceId;
	readonly workspace: WorkspaceId;
	readonly from: string;
	readonly to: string;
	readonly hold: Hold<typeof MovePreview, typeof REPORT>;
}

/** The move session `session`, in the places `above`, needs to be on a grid in `workspace`; none: it is there. */
export function useMove(
	session: SessionId,
	above: readonly { readonly workspace: WorkspaceId; readonly kind: KindName; readonly name: string }[],
	{ workspace, place }: { readonly workspace: WorkspaceId; readonly place: string },
): Move | undefined {
	const names = useNames();
	const parent = above.at(-1);
	const goes = parent !== undefined && above.every((each) => each.workspace !== workspace);
	const hold = useHeld(
		MovePreview,
		goes ? { parent: parent.workspace, workspace: session as string as WorkspaceId, to: workspace } : undefined,
		REPORT,
	);
	return goes
		? { parent: parent.workspace, workspace, from: names.place(parent.kind, parent.name), to: place, hold }
		: undefined;
}

/** The most who get access that are named: of more it is said what they have in common. */
const NAMED = 4;

/** Who gets access to a session by its move: nobody by the place it goes to, everyone there, or those named. */
export type Gains =
	{ readonly kind: "private" | "all" } | { readonly kind: "named"; readonly names: readonly string[] };

export function useGains(session: SessionId, workspace: WorkspaceId, isPrivate: boolean): Gains {
	const there = usePeople(workspace);
	const here = usePeople(session as string as WorkspaceId);
	if (isPrivate) {
		return { kind: "private" };
	}
	if (there.kind !== "ready" || here.kind !== "ready") {
		return { kind: "all" };
	}
	const has = new Set(here.rows.map(({ partyKey }) => partyKey));
	const gain = there.rows.filter(({ partyKey }) => !has.has(partyKey));
	return gain.length > NAMED || gain.some(({ unnamed }) => unnamed)
		? { kind: "all" }
		: { kind: "named", names: gain.map(({ name }) => name) };
}

/** The same in words, of one that moves to `to`. */
function gainsOf(gains: Gains, to: string): string {
	if (gains.kind === "private") {
		return `It is private, so nobody gets access to it because they have access to ${to}.`;
	}
	if (gains.kind !== "named") {
		return `Everyone who has access to ${to} gets access to it.`;
	}
	return gains.names.length === 0
		? "Nobody gets access to it who has none now."
		: `${listed(gains.names)} ${gains.names.length === 1 ? "gets" : "get"} access to it.`;
}

/** Why one can't be moved that Pi doesn't say more of. */
export const NO_MOVE = "You can't move this session: that takes Admin in it, and Editor in both places";

/** Whether all a move changes is on the page: nobody moves a session without having seen it. */
export const isSaid = (move: Move | undefined) => move === undefined || move.hold.kind === "ready";

/** The folder a session works in now, and the one it will; `undefined`: it stays where it is. */
export interface NewFolder {
	readonly from: Location | null;
	readonly to: Location;
}

/** Where session `session` will work in `sector` of a grid in `place`; "loading" until that is known. */
export function useNewFolder(
	session: SessionId,
	place: WorkspaceId | undefined,
	sector: Pick<Sector, "workdir"> | undefined,
): NewFolder | "loading" | undefined {
	const now = useConversationLocation(session, undefined);
	const defaults = useNearestDefaults(place ?? (session as string as WorkspaceId));
	if (now.kind === "loading" || defaults.kind === "loading") {
		return "loading";
	}
	const location = defaults.kind === "ready" ? defaults.defaults?.location : undefined;
	if (location?.kind !== "folder") {
		return undefined;
	}
	const { machine, folder } = location.location;
	const workdir = sector?.workdir ?? "";
	const to = { machine, folder: workdir === "" ? folder : (workdir as Location["folder"]) };
	const from = now.kind === "ready" ? now.chosen : null;
	return from?.machine === to.machine && from.folder === to.folder ? undefined : { from, to };
}

/** What changes for a session that is put on a grid; nothing is shown where nothing does. */
export function WhatChanges({
	session,
	move,
	isPrivate,
	folder,
	isWorking,
	isOperator,
}: {
	readonly session: SessionId;
	readonly move: Move | undefined;
	readonly isPrivate: boolean;
	readonly folder: NewFolder | undefined;
	readonly isWorking: boolean;
	readonly isOperator: boolean;
}) {
	const writes = useWritesToOthers(session);
	if (move === undefined && folder === undefined && !writes) {
		return null;
	}
	return (
		<section aria-label="What changes" className={styles.block} data-kurowire-changes="">
			{move === undefined ? null : <Moves isPrivate={isPrivate} move={move} session={session} />}
			{folder === undefined ? null : <Folder folder={folder} isWorking={isWorking} session={session} />}
			{writes ? (
				<p className={styles.explained} data-kurowire-reach="">
					While it is on the grid it writes to{" "}
					{isOperator ? "the agents there" : "those agents there it has an uplink to"}, and to no other session.
				</p>
			) : null}
		</section>
	);
}

function Moves({
	session,
	move,
	isPrivate,
}: {
	readonly session: SessionId;
	readonly move: Move;
	readonly isPrivate: boolean;
}) {
	const { from, to, hold } = move;
	const gains = gainsOf(useGains(session, move.workspace, isPrivate), to);
	return (
		<div className={styles.explained} data-kurowire-moves="">
			<b>
				It moves from {from} to {to}
			</b>
			<p>{gains}</p>
			{hold.kind === "ready" ? <Taken from={from} report={hold.held.data.report} /> : null}
			{hold.kind === "failed" ? <ErrorLine text={hold.error} /> : null}
			{hold.kind === "unavailable" ? <ErrorLine text={NO_MOVE} /> : null}
		</div>
	);
}

/** How many names are said before the rest is counted. */
const NAMES = 5;
/** The first of `names`, and how many more there are, with those the person may not see. */
function firstOf(names: readonly string[], unseen: number): string {
	const more = Math.max(0, names.length - NAMES) + unseen;
	return [...names.slice(0, NAMES), ...(more > 0 ? [`${more} more`] : [])].join(", ");
}

/** Who and what a session doesn't have any more once it left the place `from`. */
function Taken({ report, from }: { readonly report: MoveReport; readonly from: string }) {
	const text = useMessageText();
	const { things, unseenThings, parties, unseenParties, choices, groupUses } = report;
	const people = firstOf(
		parties.map(({ name }) => name || "an agent"),
		unseenParties,
	);
	const lost = firstOf(
		things.map(({ name }) => name),
		unseenThings,
	);
	const uses = groupUses.roles + groupUses.invites;
	const lines = [
		people === "" ? "" : `Lose access to it: ${people}`,
		lost === "" ? "" : `Stay in ${from}, out of its reach: ${lost}`,
		uses > 0 ? `${counted(uses, "role or invite")} through a group of ${from} no longer counts` : "",
		...choices.map(({ what, thing }) => {
			const name = things.find((each) => each.thing === thing)?.name ?? "something you can't see";
			return `To be chosen again: ${text(what)} (${name})`;
		}),
	].filter((line) => line !== "");
	return lines.length === 0 ? null : (
		<ul data-kurowire-taken="">
			{lines.map((line) => (
				<li key={line}>{line}</li>
			))}
		</ul>
	);
}

function Folder({
	folder: { from, to },
	isWorking,
	session,
}: {
	readonly folder: NewFolder;
	readonly isWorking: boolean;
	readonly session: SessionId;
}) {
	const machines = useMachines(session as string as WorkspaceId);
	const isElsewhere = from !== null && from.machine !== to.machine;
	const said = ({ machine, folder }: Location) => {
		const name = machines.kind === "ready" ? machines.rows.find((row) => row.machine === machine)?.name : undefined;
		return (
			<>
				<code className={styles.path}>{folder}</code>
				{isElsewhere ? ` on ${name ?? "another machine"}` : ""}
			</>
		);
	};
	const words = [
		isWorking
			? "It is at work: the step it is on is finished where it is now, and the next one is done in the new folder."
			: "",
		from === null ? "" : "What it changed stays where it is, and it works there again once it is off the grid.",
	].filter((each) => each !== "");
	return (
		<div className={styles.explained} data-kurowire-works-in="">
			<b>It works in another folder from its next step</b>
			<ul>
				{from === null ? null : <li>Now: {said(from)}</li>}
				<li>Then: {said(to)}</li>
			</ul>
			{words.length === 0 ? null : <p>{words.join(" ")}</p>}
		</div>
	);
}
