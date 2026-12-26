// A session or a thing the project has already, put on the grid.

import { Input } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, RolePlaces, type SessionId, sessionOf, type ThingId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, useKindIcon, useThings, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { folded } from "../board/names.ts";
import { folders } from "../folders.ts";
import shared from "../kurowire.module.css";
import { type Dialog, useKurowire } from "../kurowire.ts";
import { SHOWN_KINDS } from "../shapes.ts";
import styles from "./dialogs.module.css";
import { Actions, Frame, useCalls } from "./frame.tsx";
import { PickRow } from "./pick-row.tsx";
import { PutOn } from "./put-on.tsx";

/** The project's things that show something worth a place on a grid. */
const SHOWN = new Set(Object.keys(SHOWN_KINDS));
/** How large one of them is there. */
const SIZE = { w: 420, h: 360 };

export function ExistingDialog({
	dialog: { at },
	onClose,
}: {
	readonly dialog: Extract<Dialog, { kind: "existing" }>;
	readonly onClose: () => void;
}) {
	const { grid, sector, workspace } = useKurowire();
	const { error, run } = useCalls(onClose);
	const [picked, setPicked] = useState<SessionId>();
	const icon = useKindIcon();
	const [query, setQuery] = useState("");
	const { sessions, elsewhere, things } = useFound(query);
	const Session = icon(SessionWorkspace.name);
	const pin = ({ thing, kind, name }: (typeof things)[number]) =>
		run((edit, ctx) => edit.pin({ thing: thing as ThingId, kind, name, sector, ...SIZE, ...at }, ctx));
	if (picked !== undefined) {
		const which = { workspace, thing: grid as ThingId, name: "", place: "this project" };
		return <PutOn onClose={onClose} onto={{ which, sector, at }} session={picked} />;
	}
	return (
		<Frame name="existing" onClose={onClose} title="Add something already here">
			<Input
				aria-label="Search"
				autoFocus={true}
				onValueChange={setQuery}
				placeholder="Search this project, and sessions in others"
				value={query}
			/>
			<div className={styles.pickList}>
				{sessions.length === 0 ? null : <h3>Sessions</h3>}
				{sessions.map((row) => (
					<PickRow key={row.workspace} onPick={() => setPicked(sessionOf(row.workspace))}>
						<Session />
						<span>{row.name}</span>
					</PickRow>
				))}
				{elsewhere.length === 0 ? null : <h3>Sessions in other places</h3>}
				{elsewhere.map(({ workspace: at_, name, path }) => (
					<PickRow key={at_} onPick={() => setPicked(sessionOf(at_))}>
						<Session />
						<span>{name}</span>
						<small>{path.at(-2)?.name}</small>
					</PickRow>
				))}
				{things.length === 0 ? null : <h3>Things</h3>}
				{things.map((row) => {
					const Icon = icon(row.kind);
					return (
						<PickRow key={row.thing} onPick={() => void pin(row)}>
							<Icon />
							<span>{row.name}</span>
						</PickRow>
					);
				})}
				{sessions.length + elsewhere.length + things.length === 0 ? (
					<p className={shared.muted}>
						{query === ""
							? "Nothing else in this project. Search for a session in another one."
							: "Nothing by that name."}
					</p>
				) : null}
			</div>
			<Actions error={error} onClose={onClose} />
		</Frame>
	);
}

/** Every session of this Pi the person has a role in. */
const EVERYWHERE = { under: PI_WORKSPACE, kind: SessionWorkspace.name, containers: false, makes: "", activity: false };
const LIST = ["list"] as const;
/** How many of them are listed: who searches says more. */
const ELSEWHERE_MAX = 30;

/**
 * The project's sessions and things that aren't here yet and have `query` in their names, and once one searches the
 * sessions of other places too. Those the sidebar knows to be on a grid are left out.
 */
function useFound(query: string) {
	const { workspace, data, sector } = useKurowire();
	const place = useWorkspace(workspace, ["children"] as const);
	const listed = useThings(workspace);
	const has = ({ name }: { readonly name: string }) => name.toLowerCase().includes(folded(query));
	const agents = new Set<string>(data.agents.map(({ id }) => id));
	const pinned = new Set<string>(data.pins.filter((pin) => pin.sector === sector).map(({ thing }) => thing));
	const rows = place.kind === "ready" ? place.held.data.children.rows : [];
	const all = listed.kind === "ready" ? listed.rows : [];
	const every = useHeld(RolePlaces, query.trim() === "" ? undefined : EVERYWHERE, LIST);
	const others = every.kind === "ready" ? every.held.data.list.rows : [];
	const onSome = new Set(folders.listed);
	const isFree = (session: string) => !(agents.has(session) || onSome.has(session));
	return {
		sessions: rows.filter((row) => row.kind === SessionWorkspace.name && isFree(row.workspace) && has(row)),
		elsewhere: others
			.filter((row) => row.path.at(-2)?.workspace !== workspace && isFree(row.workspace) && has(row))
			.slice(0, ELSEWHERE_MAX),
		things: all.filter((row) => row.from === null && SHOWN.has(row.kind) && !pinned.has(row.thing) && has(row)),
	};
}
