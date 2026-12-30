// A note: a new one, or a global one shown here; and one that stops being global.

import { Field, Input } from "@earendil-works/elanor-react";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { freeName } from "../board/names.ts";
import { NOTE } from "../board/spots.ts";
import { GridKind } from "../contract.ts";
import shared from "../kurowire.module.css";
import { type Dialog, type Edit, useKurowire } from "../kurowire.ts";
import { SCOPE_ORDER, SCOPES, writersOf } from "../scope.tsx";
import { type GlobalNote, NAME_MAX, type NoteScope } from "../shapes.ts";
import { useForget, useKept } from "../sheets/kept.tsx";
import { Ask } from "./ask.tsx";
import styles from "./dialogs.module.css";
import { Actions, Choice, type Context, Form, Frame, Submit, useCalls, useCaretFirst } from "./frame.tsx";

const GLOBALS = ["globals"] as const;
/** The most letters of a note's title. */
const TITLE = 200;

type Asked = Extract<Dialog, { kind: "note" }>;

export function NoteDialog({ dialog, onClose }: { readonly dialog: Asked; readonly onClose: () => void }) {
	const hasCaret = useCaretFirst();
	const { acts, data, sector } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const [written, setName] = useKept("name", () =>
		freeName(
			data.pins.map((pin) => pin.name),
			"Note",
		),
	);
	const name = written.trim();
	// One made for somebody is theirs.
	const [scope, setScope] = useKept<NoteScope>("scope", () => (dialog.linkTo === undefined ? "grid" : "linked"));
	const forget = useForget();
	/** Adds the note `add` makes, for whom it is asked, and shows it. */
	const put = async (add: (edit: Edit, context: Context) => Promise<{ readonly id: string }>) => {
		let made: string | undefined;
		const done = await run(async (edit, ctx) => {
			({ id: made } = await add(edit, ctx));
			if (dialog.linkTo !== undefined) {
				await edit.link({ a: made, b: dialog.linkTo }, ctx);
			}
		});
		if (done && made !== undefined) {
			forget();
			acts.show(sector, made);
		}
	};
	const save = () =>
		put((edit, ctx) => edit.addNote({ name, text: `# ${name}\n\n`, sector, scope, ...dialog.at }, ctx));
	const show = ({ thing, kind, name: called }: GlobalNote) =>
		put((edit, ctx) => edit.pin({ thing, kind, name: called.slice(0, TITLE), sector, ...NOTE, ...dialog.at }, ctx));
	return (
		<Frame name="note" onClose={onClose} title="Add a note">
			<Form onSend={() => void save()} ready={name !== ""}>
				<p className={shared.muted}>
					Something the project should remember: context, a roadmap, tasks, ideas. You and the agents write in it
					together, live.
				</p>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input
						autoFocus={hasCaret}
						maxLength={NAME_MAX}
						onFocus={(event) => event.target.select()}
						onValueChange={setName}
						value={written}
					/>
				</Field.Root>
				<ScopePick onPick={setScope} scope={scope} />
				<GlobalPicks disabled={pending} onPick={(note) => void show(note)} />
				<Actions error={error} onClose={onClose}>
					<Submit icon={<Does.Make />} disabled={name === ""} pending={pending}>
						Add note
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}

/** Who is to see it. */
function ScopePick({ scope, onPick }: { readonly scope: NoteScope; readonly onPick: (scope: NoteScope) => void }) {
	const { data } = useKurowire();
	const where = ` It lives in Pi's Global place, not in this project. ${writersOf(scope, data.settings)}`;
	return (
		<section className={styles.pick}>
			<b>Visible to</b>
			<Choice
				handle="scope-pick"
				label="Visible to"
				of={SCOPE_ORDER.map((each) => [each, SCOPES[each].label])}
				onPick={onPick}
				value={scope}
			/>
			<p className={shared.muted}>
				{SCOPES[scope].hint}.{scope === "global" ? where : ""}
			</p>
		</section>
	);
}

/** The global notes that aren't shown in this sector: a press shows one. */
function GlobalPicks({
	disabled,
	onPick,
}: {
	readonly disabled: boolean;
	readonly onPick: (note: GlobalNote) => void;
}) {
	const { data, grid, sector, workspace } = useKurowire();
	// Read here alone: the grid itself has no use for those it doesn't show.
	const hold = useThing(GridKind, workspace, grid as never, GLOBALS);
	const all: readonly GlobalNote[] = hold.kind === "ready" ? hold.held.data.globals : [];
	const globals = all.filter(({ thing }) => !data.pins.some((pin) => pin.sector === sector && pin.thing === thing));
	if (globals.length === 0) {
		return null;
	}
	return (
		<section className={styles.pick}>
			<b>Or show a global note here</b>
			<div className={styles.chips}>
				{globals.map((note) => (
					<button
						className={styles.chip}
						data-kurowire-global={note.name}
						disabled={disabled}
						key={note.thing}
						onClick={() => onPick(note)}
						type="button"
					>
						{note.name}
					</button>
				))}
			</div>
			<p className={shared.muted}>Every agent on this grid sees them, shown or not.</p>
		</section>
	);
}

/** Before agents of every project see a note, or a global one is this project's again and leaves the grids of others. */
export function ScopeDialog({
	dialog: { id, scope, others, yes },
	onClose,
}: {
	readonly dialog: Extract<Dialog, { kind: "scope" }>;
	readonly onClose: () => void;
}) {
	const { data } = useKurowire();
	const pin = data.pins.find((each) => each.id === id);
	const [name] = useState(pin?.name ?? "This note");
	const [where, those] =
		others === 1 ? ["a grid in another project", "that grid"] : [`${others} grids in other projects`, "those"];
	const isGlobal = scope === "global";
	const done = isGlobal === (pin?.scope === "global") ? "Somebody did that meanwhile." : undefined;
	const ask = {
		name: "scope",
		onClose,
		onYes: () => {
			onClose();
			yes();
		},
		over: pin === undefined ? `Somebody took ${name} off the grid meanwhile.` : done,
	};
	return isGlobal ? (
		<Ask {...ask} ends={false} title={`Make ${name} global?`} icon={<Does.MakeGlobal />} yes="Make it global">
			<ul>
				<li>Every agent on every grid is told of it and can read it, in every project.</li>
				<li>It moves out of this project, to Pi's Global place. {writersOf(scope, data.settings)}</li>
			</ul>
			<p>It can be brought back into this project. What agents read by then, they have read.</p>
		</Ask>
	) : (
		<Ask {...ask} title={`Take ${name} back into this project?`} icon={<Does.Undo />} yes="Take it back">
			<p>
				It is also on {where}. It leaves {those}, and agents there can't open it any more. Its text stays as it is.
			</p>
		</Ask>
	);
}
