// The foot of a cell: what its work cost and took, the notes all of it reads, and what can be given to it.

import { IconButton, Menu } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, DescriptionIcon, ForumIcon } from "@earendil-works/pi-roam/v1/web";
import type { PointerEvent } from "react";
import { Does } from "../action-icons.tsx";
import { Since } from "../clock.tsx";
import { Hint } from "../controls/hint.tsx";
import { Money } from "../glance/foot.tsx";
import { useSpent } from "../glance/spent.ts";
import { AgentIcon, NotesIcon } from "../icons.tsx";
import shared from "../kurowire.module.css";
import { useStill } from "../kurowire.ts";
import type { Cell, Pin } from "../shapes.ts";
import { useNow } from "../stores/now.ts";
import { lasted, SECOND } from "../time.ts";
import { counted } from "../words.ts";
import styles from "./foot.module.css";

/** The most notes there is room for: beside what can be given to the cell, and without that. */
const NOTES = { beside: 1, alone: 2 };

export function Foot({
	cell,
	ids,
	notes,
	running,
	onGrab,
}: {
	readonly cell: Cell;
	readonly ids: readonly SessionId[];
	readonly notes: readonly Pin[];
	readonly running: readonly SessionId[];
	readonly onGrab: (event: PointerEvent) => void;
}) {
	const { acts, mayEdit } = useStill();
	const { cost, began, ended } = useSpent(ids, running);
	const shown = mayEdit ? NOTES.beside : NOTES.alone;
	return (
		<footer className={styles.foot} data-kurowire-cell-foot="" onPointerDown={onGrab}>
			<span className={styles.spent}>
				<Money dollars={cost} />
				<span className={styles.time}>
					{began > 0 && ended === 0 ? <Since since={began} /> : null}
					{began > 0 && ended > 0 ? lasted(Math.max(SECOND, ended - began)) : null}
				</span>
			</span>
			{notes.slice(0, shown).map((pin) => (
				<button
					className={styles.note}
					data-kurowire-cell-note={pin.name}
					key={pin.id}
					onClick={() => acts.show(pin.sector, pin.id)}
					onPointerDown={(event) => event.stopPropagation()}
					title={`${pin.name}: all of ${cell.name} reads and edits it`}
					type="button"
				>
					<DescriptionIcon />
					<span>{pin.name}</span>
				</button>
			))}
			{notes.length > shown ? <MoreNotes cell={cell} notes={notes.slice(shown)} /> : null}
			{mayEdit ? <Tools cell={cell} ids={ids} notes={notes} /> : null}
		</footer>
	);
}

/** Those of its notes there is no room for: a press goes to one. */
function MoreNotes({ cell, notes }: { readonly cell: Cell; readonly notes: readonly Pin[] }) {
	const { acts } = useStill();
	const words = `${counted(notes.length, "more note")} of ${cell.name}`;
	return (
		<Menu.Root>
			<Menu.Trigger
				render={
					<button
						aria-label={words}
						className={styles.more}
						data-kurowire-cell-more=""
						onPointerDown={(event) => event.stopPropagation()}
						title={words}
						type="button"
					>
						+{notes.length}
					</button>
				}
			/>
			<Menu.Portal>
				<Menu.Positioner>
					<Menu.Popup className={shared.menu} data-kurowire-look="">
						{notes.map(({ id, name, sector }) => (
							<Menu.Item icon={<DescriptionIcon />} key={id} onClick={() => acts.show(sector, id)}>
								{name}
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** What can be given to a cell: another agent, a note, something to do. */
function Tools({
	cell,
	ids,
	notes,
}: {
	readonly cell: Cell;
	readonly ids: readonly SessionId[];
	readonly notes: readonly Pin[];
}) {
	const { acts } = useStill();
	return (
		<div className={styles.tools} onPointerDown={(event) => event.stopPropagation()}>
			<Hint label="Spawn an agent in it…" soon={true}>
				<IconButton
					aria-label={`Spawn an agent in ${cell.name}`}
					data-kurowire-cell-add=""
					onClick={() => acts.open({ kind: "agent", cell: cell.id })}
				>
					<AgentIcon />
				</IconButton>
			</Hint>
			<NotesMenu cell={cell} notes={notes} />
			<Hint label="Give it something to do…" soon={true}>
				<IconButton
					aria-label={`Give ${cell.name} something to do`}
					data-kurowire-cell-write=""
					disabled={ids.length === 0}
					onClick={() => acts.open({ kind: "write", ids, cell: cell.id })}
				>
					<ForumIcon />
				</IconButton>
			</Hint>
		</div>
	);
}

/** Which notes of the sector the whole cell reads: a press gives it one, or takes it. */
function NotesMenu({ cell, notes }: { readonly cell: Cell; readonly notes: readonly Pin[] }) {
	const { acts, now } = useStill();
	const here = useNow(now, ({ data }) => data.pins);
	const all = here.filter((pin) => pin.sector === cell.sector);
	return (
		<Menu.Root>
			<Hint label="Notes it reads and edits" soon={true}>
				<Menu.Trigger
					render={
						<IconButton aria-label={`Notes for ${cell.name}`} data-kurowire-cell-notes="">
							<NotesIcon />
						</IconButton>
					}
				/>
			</Hint>
			<Menu.Portal>
				<Menu.Positioner align="end">
					<Menu.Popup className={shared.menu} data-kurowire-look="">
						{all.length === 0 ? null : (
							<Menu.Group>
								<Menu.GroupLabel>All of it reads and edits</Menu.GroupLabel>
								{all.map((pin) => {
									const given = notes.includes(pin);
									return (
										<Menu.Item
											icon={given ? <CheckIcon /> : <DescriptionIcon />}
											key={pin.id}
											onClick={() => (given ? acts.unlink(pin.id, cell.id) : acts.link(pin.id, cell.id))}
										>
											{pin.name}
										</Menu.Item>
									);
								})}
							</Menu.Group>
						)}
						<Menu.Item icon={<Does.Make />} onClick={() => acts.open({ kind: "note", linkTo: cell.id })}>
							New note for it…
						</Menu.Item>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
