// A note on the grid: the place for it on a card, and what is shown there, drawn once for all cards (`stores/bodies.ts`).

import { type PointerEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useStill } from "../kurowire.ts";
import type { Pin } from "../shapes.ts";
import type { Drawn } from "../stores/bodies.ts";
import { PREVIEW, RESULTS, VIEW_KIND } from "../view-card.ts";
import styles from "./hosted.module.css";
import { Hosted } from "./hosted.tsx";

/** Where a card has its note. */
export function NotePlace({ pin: { id, thing, kind } }: { readonly pin: Pin }) {
	const { bodies } = useStill();
	const element = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const place = element.current;
		if (place === null) {
			return;
		}
		bodies.enter(id, thing, place, kind === VIEW_KIND);
		return () => bodies.leave(id, place);
	}, [bodies, id, thing, kind]);
	return <div className={styles.place} ref={element} />;
}

/** All notes that are drawn, each wherever its card is now. */
export function NoteBodies() {
	const { bodies } = useStill();
	const all = useSyncExternalStore(bodies.subscribe, bodies.all);
	return all.map((body) => createPortal(<Body body={body} />, body.element, body.id));
}

function Body({ body: { id, thing, preview } }: { readonly body: Drawn }) {
	const { acts, now, workspace } = useStill();
	const [piece, setPiece] = useState<readonly string[]>([]);
	/** What is drawn from here is none of its card's to React, which doesn't hear of a press in it. */
	const onPress = ({ button, shiftKey }: PointerEvent) => {
		if (button === 0 && !shiftKey && !now.value.selected.has(id)) {
			acts.select([id]);
		}
	};
	return (
		<div className={styles.body} onPointerDownCapture={onPress}>
			<Hosted
				onPiece={setPiece}
				piece={preview ? PREVIEW : piece}
				view={preview ? RESULTS : undefined}
				thing={thing}
				workspace={workspace}
			/>
		</div>
	);
}
