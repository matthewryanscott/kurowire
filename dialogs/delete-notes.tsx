// Asks before notes are deleted with what they show, or says why this person may not. Unlike a card that is taken off,
// nothing brings that back.

import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { type Edit, useKurowire } from "../kurowire.ts";
import type { NoteEnd } from "../seen.ts";
import type { Pin } from "../shapes.ts";
import { counted, firstOf, listed, wordFor } from "../words.ts";
import { Ask } from "./ask.tsx";
import { useAsked } from "./ends.tsx";
import { type Context, useCalls } from "./frame.tsx";

const endsOf = (edit: Edit, ids: string[], ctx: Context) => edit.noteEnds({ ids }, ctx);

export function DeleteNotesDialog({ ids, onClose }: { readonly ids: readonly string[]; readonly onClose: () => void }) {
	const { data } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const now = data.pins.filter(({ id }) => ids.includes(id));
	const [asked] = useState(now);
	const pins = now.length === 0 ? asked : now;
	const ends = useAsked<NoteEnd>(now, endsOf);
	const mayNot = ends?.filter(({ why }) => why !== "") ?? [];
	const [no] = mayNot;
	const going = pins.filter(({ id }) => !mayNot.some((end) => end.id === id));
	const isNone = going.length === 0;
	const { title, button, said, it, isOne } = wordsOf(isNone ? pins : going);
	const settled = isNone && no !== undefined ? `${no.why}.` : undefined;
	return (
		<Ask
			error={error}
			looking={ends === undefined}
			icon={<Does.Delete />}
			name="delete-notes"
			onClose={onClose}
			onYes={() =>
				void run((edit, ctx) => edit.deleteNotes({ ids: going.map(({ id }) => id), everywhere: true }, ctx), {
					say: said,
				})
			}
			over={now.length === 0 ? "It isn't on the grid any more." : settled}
			pending={pending}
			title={title}
			yes={button}
		>
			{isOne ? null : <p>{firstOf(going.map((pin) => pin.name))}.</p>}
			<ul>
				<li>
					{isOne ? "It goes" : "They go"} for everyone, with all that is in {it}, and for every agent that reads{" "}
					{it}.
				</li>
				{ends === undefined ? <li>Looking where else {isOne ? "it is" : "they are"} shown…</li> : null}
				{going.map(({ id, name }) => (
					<Elsewhere end={ends?.find((end) => end.id === id)} key={id} name={isOne ? "It" : name} />
				))}
				{mayNot.map(({ id, why }) => (
					<li key={id}>
						{pins.find((pin) => pin.id === id)?.name} stays. {why}.
					</li>
				))}
			</ul>
			<p>Pi can't bring {it} back, and there is no undo.</p>
		</Ask>
	);
}

/** How `pins` are spoken of: one by its name, several by how many. */
function wordsOf(pins: readonly Pin[]) {
	const word = wordFor(pins);
	const [only] = pins;
	if (pins.length === 1 && only !== undefined) {
		const name = `the ${word} “${only.name}”`;
		return {
			title: `Delete ${name}?`,
			button: `Delete ${word}`,
			said: `${only.name} deleted`,
			it: "it",
			isOne: true,
		};
	}
	const those = counted(pins.length, word);
	return { title: `Delete ${those}?`, button: `Delete ${those}`, said: `${those} deleted`, it: "them", isOne: false };
}

/** Who loses a note that isn't on this grid alone. */
function Elsewhere({ end, name }: { readonly end: NoteEnd | undefined; readonly name: string }) {
	const { alsoOn = [], others = 0, isGlobal = false } = end ?? {};
	const where = [...alsoOn, ...(others === 0 ? [] : [`${counted(others, "grid")} you can't see`])];
	return (
		<>
			{isGlobal ? <li>{name} is global: agents in every project read it.</li> : null}
			{where.length === 0 ? null : (
				<li>
					{name} is on {listed(where)} too, and goes from there.
				</li>
			)}
		</>
	);
}
