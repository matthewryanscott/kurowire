// A session or a thing the project has already, put on the grid.

import { Checkbox, Input } from "@earendil-works/elanor-react";
import {
	PI_WORKSPACE,
	RolePlaces,
	type SessionId,
	sessionOf,
	type ThingId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, useKindIcon, useNames, useThings, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, useState } from "react";
import { Does } from "../action-icons.tsx";
import { folded } from "../board/names.ts";
import { useIsInSession } from "../in-session.tsx";
import shared from "../kurowire.module.css";
import { type Dialog, useKurowire } from "../kurowire.ts";
import { STEPS } from "../roles/list.tsx";
import { SHOWN_KINDS } from "../shapes.ts";
import { VIEW_KIND } from "../view-card.ts";
import { counted } from "../words.ts";
import styles from "./dialogs.module.css";
import { Actions, Frame, Submit, useCalls, useCaretFirst } from "./frame.tsx";
import { useOnGrid } from "./on-grid.ts";
import { PickRow } from "./pick-row.tsx";
import { PutOn } from "./put-on.tsx";
import { type Picked, PutSeveral } from "./put-several.tsx";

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
	const hasCaret = useCaretFirst();
	const { grid, sector, workspace } = useKurowire();
	const { error, run } = useCalls(onClose);
	const [picked, setPicked] = useState<SessionId>();
	/** Those ticked to go on together, in the order they were, whatever one searches meanwhile. */
	const [ticked, setTicked] = useState<readonly Picked[]>([]);
	const [isSeveral, setSeveral] = useState(false);
	const icon = useKindIcon();
	const [query, setQuery] = useState("");
	const isInSession = useIsInSession();
	const { sessions, elsewhere, things, name: project } = useFound(query, !isInSession);
	const Session = icon(SessionWorkspace.name);
	const pin = ({ thing, kind, name }: (typeof things)[number]) =>
		run((edit, ctx) => edit.pin({ thing: thing as ThingId, kind, name, sector, ...SIZE, ...at }, ctx));
	const onto = { which: { workspace, thing: grid as ThingId, name: "", place: project }, sector, at };
	if (picked !== undefined) {
		return <PutOn onClose={onClose} onto={onto} session={picked} />;
	}
	if (isSeveral) {
		return <PutSeveral onClose={onClose} onto={onto} picked={ticked} />;
	}
	const found = [...sessions, ...elsewhere].map(
		({ workspace: id, name }): Picked => ({ session: sessionOf(id), name }),
	);
	const isTicked = (session: SessionId) => ticked.some((one) => one.session === session);
	const tick = (one: Picked) =>
		setTicked(isTicked(one.session) ? ticked.filter(({ session }) => session !== one.session) : [...ticked, one]);
	const hasAll = found.every(({ session }) => isTicked(session));
	const tickAll = () =>
		setTicked(
			hasAll
				? ticked.filter(({ session }) => !found.some((one) => one.session === session))
				: [...ticked, ...found.filter(({ session }) => !isTicked(session))],
		);
	/** One goes on at a press, as long as none is ticked: then a press ticks another. */
	const row = (id: WorkspaceId, name: string, place?: string) => {
		const session = sessionOf(id);
		return (
			<div className={styles.tickRow} key={id}>
				<Checkbox.Root
					aria-label={`Pick ${name}`}
					checked={isTicked(session)}
					data-kurowire-tick={name}
					onCheckedChange={() => tick({ session, name })}
				>
					<Checkbox.Indicator />
				</Checkbox.Root>
				<PickRow onPick={() => (ticked.length === 0 ? setPicked(session) : tick({ session, name }))}>
					<Session />
					<span>{name}</span>
					{place === undefined ? null : <small>{place}</small>}
				</PickRow>
			</div>
		);
	};
	const next = () => {
		const [first] = ticked;
		if (ticked.length === 1) {
			setPicked(first?.session);
		} else {
			setSeveral(true);
		}
	};
	return (
		<Frame name="existing" onClose={onClose} title="Add something already here">
			<Input
				aria-label="Search"
				autoFocus={hasCaret}
				onKeyDown={stepInList}
				onValueChange={setQuery}
				placeholder={isInSession ? "Search" : "Search this project, and sessions in others"}
				value={query}
			/>
			{found.length < 2 ? null : (
				<div className={styles.tickAll}>
					<span className={shared.muted}>
						{counted(found.length, "session")}. Tick several to add them together.
					</span>
					<button className={shared.textButton} data-kurowire-tick-all="" onClick={tickAll} type="button">
						{hasAll ? "Untick all" : `Tick all ${found.length}`}
					</button>
				</div>
			)}
			{/* biome-ignore lint/a11y/noStaticElementInteractions: the arrows go from one of its rows to the next. */}
			{/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: as above. */}
			<div className={styles.pickList} onKeyDown={stepInList}>
				{sessions.length === 0 ? null : <h3>Sessions</h3>}
				{sessions.map(({ workspace: id, name }) => row(id, name))}
				{elsewhere.length === 0 ? null : <h3>Sessions in other places</h3>}
				{elsewhere.map(({ workspace: id, name, path }) => row(id, name, path.at(-2)?.name))}
				{things.length === 0 ? null : <h3>Things</h3>}
				{things.map((thing) => {
					const Icon = icon(thing.kind);
					return (
						<PickRow key={thing.thing} onPick={() => void pin(thing)}>
							<Icon />
							<span>{thing.name}</span>
							{thing.kind === VIEW_KIND ? <small>View</small> : null}
						</PickRow>
					);
				})}
				{isInSession ? (
					<p className={shared.muted}>No session can be on this grid: it is in one, which holds no others.</p>
				) : null}
				{isInSession || sessions.length + elsewhere.length + things.length > 0 ? null : (
					<p className={shared.muted}>
						{query === ""
							? "Nothing else in this project. Search for a session in another one."
							: "Nothing by that name."}
					</p>
				)}
			</div>
			<Actions error={error} onClose={onClose}>
				{ticked.length === 0 ? null : (
					<Submit icon={<Does.PutOnGrid />} onClick={next}>
						{`Put ${ticked.length} on the grid…`}
					</Submit>
				)}
			</Actions>
		</Frame>
	);
}

/** The arrows go to the row above or below, to its box from a box. */
function stepInList(event: KeyboardEvent<HTMLElement>): void {
	const step = STEPS[event.key];
	const from = event.target as HTMLElement;
	const list = from.closest("[data-kurowire-dialog]");
	if (step === undefined || list === null) {
		return;
	}
	const kind = from.matches("[data-kurowire-tick]") ? "[data-kurowire-tick]" : `.${styles.pickRow}`;
	const all = [...list.querySelectorAll<HTMLElement>(kind)];
	event.preventDefault();
	all[Math.max(0, all.indexOf(from) + step)]?.focus();
}

/** Every session of this Pi the person has a role in. */
const EVERYWHERE = { under: PI_WORKSPACE, kind: SessionWorkspace.name, containers: false, makes: "", activity: false };
const LIST = ["list"] as const;
/** How many of them are listed, and how many looked through for that: who searches says more. */
const ELSEWHERE = { listed: 30, looked: 200 };
const PLACE = ["info", "children"] as const;

/**
 * The project's sessions and things that aren't here yet and have `query` in their names, and once one searches the
 * sessions of other places too; `any`: whether a session can be here at all. One on a grid already is left out.
 */
function useFound(query: string, any: boolean) {
	const { workspace, data, sector } = useKurowire();
	const names = useNames();
	const place = useWorkspace(workspace, PLACE);
	const listed = useThings(workspace);
	const every = useHeld(RolePlaces, any && query.trim() !== "" ? EVERYWHERE : undefined, LIST);
	const has = ({ name }: { readonly name: string }) => name.toLowerCase().includes(folded(query));
	const { info, children } = place.kind === "ready" ? place.held.data : {};
	const rows = children?.rows.filter((row) => any && row.kind === SessionWorkspace.name && has(row)) ?? [];
	const others = every.kind === "ready" ? every.held.data.list.rows : [];
	const away = others.filter((row) => row.path.at(-2)?.workspace !== workspace && has(row)).slice(0, ELSEWHERE.looked);
	const onGrid = useOnGrid([...rows, ...away].map((row) => row.workspace));
	const isFree = ({ workspace: id }: { readonly workspace: string }) => onGrid.has(id) && onGrid.get(id) === undefined;
	const pinned = new Set<string>(data.pins.filter((pin) => pin.sector === sector).map(({ thing }) => thing));
	const all = listed.kind === "ready" ? listed.rows : [];
	return {
		name: info === undefined ? "this project" : names.place(info.kind, info.name),
		sessions: rows.filter(isFree),
		elsewhere: away.filter(isFree).slice(0, ELSEWHERE.listed),
		things: all.filter(
			(row) =>
				row.from === null &&
				SHOWN.has(row.kind) &&
				(row.kind !== VIEW_KIND || row.ticks.includes("read")) &&
				!pinned.has(row.thing) &&
				has(row),
		),
	};
}
