// The grids a session can be put on: every one the person may change, its own project's first, and which sector of it.

import { PI_WORKSPACE, type ThingId, ThingsList, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeldEach, useNames, useRolePlaces } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { GridKind } from "../contract.ts";
import type { Sector } from "../shapes.ts";
import styles from "./dialogs.module.css";

/** A grid, or with no `thing` one to be made, and the place it is in. */
export interface Which {
	readonly thing: ThingId | undefined;
	readonly name: string;
	readonly workspace: WorkspaceId;
	readonly place: string;
}

const LIST = ["list"] as const;
const PLACES = { containers: true } as const;
const MAY_CHANGE: ReadonlySet<string> = new Set(["editor", "admin"]);

/** The grids for a session whose places are `path`, from Pi down: those above it first; `undefined`: not known yet. */
export function useGrids(path: readonly WorkspaceId[]): readonly Which[] | undefined {
	const names = useNames();
	const listed = useRolePlaces(PI_WORKSPACE, PLACES);
	const places = useMemo(
		() => (listed.kind === "ready" ? listed.rows.filter(({ role }) => MAY_CHANGE.has(role)) : []),
		[listed],
	);
	const asked = useMemo(
		() => places.map(({ workspace }) => ({ workspace, kind: GridKind.name, from: "here" as const })),
		[places],
	);
	const holds = useHeldEach(ThingsList, asked, LIST);
	if (listed.kind === "loading" || holds.some(({ kind }) => kind === "loading")) {
		return undefined;
	}
	const all = places.flatMap(({ workspace, kind, name }, at) => {
		const hold = holds[at];
		const grids = hold?.kind === "ready" ? hold.held.data.list.rows : [];
		const place = names.place(kind, name);
		return grids.map((grid): Which => ({ thing: grid.thing, name: grid.name, workspace, place }));
	});
	const own = places.find(({ workspace }) => workspace === path.at(-1));
	// The nearest first, and those in other projects last.
	const nearest = all.toSorted((a, b) => path.lastIndexOf(b.workspace) - path.lastIndexOf(a.workspace));
	if (own === undefined || nearest.some(({ workspace }) => path.includes(workspace))) {
		return nearest;
	}
	const place = names.place(own.kind, own.name);
	return [{ thing: undefined, name: "New grid", workspace: own.workspace, place }, ...nearest];
}

export function WhichGrid({
	grids,
	picked,
	near,
	onPick,
}: {
	readonly grids: readonly Which[];
	readonly picked: Which;
	/** The places the session is in: a grid elsewhere says where. */
	readonly near: readonly WorkspaceId[];
	readonly onPick: (which: Which) => void;
}) {
	return (
		<Picks label="Grid">
			{grids.map((which) => (
				<button
					aria-pressed={which.workspace === picked.workspace && which.thing === picked.thing}
					className={styles.chip}
					data-kurowire-which={which.name}
					key={which.thing ?? "new"}
					onClick={() => onPick(which)}
					type="button"
				>
					{which.name}
					{which.thing !== undefined && near.includes(which.workspace) ? "" : ` in ${which.place}`}
				</button>
			))}
		</Picks>
	);
}

/** The sectors of a grid with more than Core that agents can work in now, and where the one picked is none of them. */
export function WhichSector({
	sectors,
	picked,
	onPick,
}: {
	readonly sectors: readonly Sector[];
	readonly picked: string;
	readonly onPick: (sector: string) => void;
}) {
	const ready = sectors.filter(({ state }) => state === "ready");
	if (ready.length === 0 || (ready.length === 1 && ready[0]?.id === picked)) {
		return null;
	}
	return (
		<Picks label="Sector">
			{ready.map(({ id, name }) => (
				<button
					aria-pressed={id === picked}
					className={styles.chip}
					data-kurowire-into={name}
					key={id}
					onClick={() => onPick(id)}
					type="button"
				>
					{name}
				</button>
			))}
		</Picks>
	);
}

const Picks = ({ label, children }: { readonly label: string; readonly children: React.ReactNode }) => (
	<section className={styles.pick}>
		<b>{label}</b>
		<fieldset aria-label={label} className={styles.chips}>
			{children}
		</fieldset>
	</section>
);
