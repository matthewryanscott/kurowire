// The note that is open in a group.

import { IconButton } from "@earendil-works/elanor-react";
import { ArrowBackIcon, OpenInFullIcon } from "@earendil-works/pi-roam/v1/web";
import { memo, type PointerEvent, useEffect } from "react";
import cards from "../cards/cards.module.css";
import cells from "../cells/cells.module.css";
import { Hint } from "../controls/hint.tsx";
import { useStill } from "../kurowire.ts";
import { NotePlace } from "../parts/note-place.tsx";
import type { Pin } from "../shapes.ts";
import { useLive } from "../stores/live.ts";
import { plainWords } from "../words.ts";
import styles from "./groups.module.css";

export const OpenNote = memo(function OpenNoteView({
	note,
	isFar,
	reads,
	back,
	onGrab,
}: {
	readonly note: Pin;
	readonly isFar: boolean;
	/** Whether it can be read from here. */
	readonly reads: boolean;
	/** Goes back to the list, where there is no room for both. */
	readonly back: (() => void) | undefined;
	readonly onGrab: (event: PointerEvent) => void;
}) {
	const { acts, live } = useStill();
	const { id, name, tint } = note;
	const shows = useLive(live, id);
	useEffect(() => live.want(id, reads), [live, id, reads]);
	useEffect(() => () => live.drop(id), [live, id]);
	return (
		<div
			className={`${cells.reader} ${styles.reader}`}
			data-far={isFar ? "" : undefined}
			data-kurowire-card={id}
			data-kurowire-name={name}
			data-kurowire-note-id={id}
			data-kurowire-open-note={name}
			data-tint={tint}
		>
			<header className={`${cells.readerHead} ${styles.readerHead}`} onPointerDown={onGrab}>
				{back === undefined ? null : (
					<span onPointerDown={(event) => event.stopPropagation()}>
						<Hint label="All notes of the group" soon={true}>
							<IconButton aria-label="Back to the list" data-kurowire-group-back="" onClick={back}>
								<ArrowBackIcon />
							</IconButton>
						</Hint>
					</span>
				)}
				<strong>{plainWords(name)}</strong>
				<i />
				<span onPointerDown={(event) => event.stopPropagation()}>
					<Hint label="Open large" of="focus" soon={true}>
						<IconButton aria-label={`Open ${name} large`} onClick={() => acts.focus(id)}>
							<OpenInFullIcon />
						</IconButton>
					</Hint>
				</span>
			</header>
			<div className={cards.body} data-kurowire-scrolls="" data-shows={shows}>
				{shows === "none" ? null : <NotePlace pin={note} />}
			</div>
		</div>
	);
});
