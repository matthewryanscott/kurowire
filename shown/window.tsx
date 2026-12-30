// A part of Pi's own that a conversation opened, over the grid and as large as there is room: a file, a folder, steps.

import { IconButton } from "@earendil-works/elanor-react";
import { ThingPlace } from "@earendil-works/pi-roam/v1";
import {
	CloseIcon,
	locatedThing,
	useHeld,
	useLocate,
	useMessageText,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { SessionParts, SessionSideProvider } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useRef } from "react";
import { Frame } from "../dialogs/frame.tsx";
import { type Dialog, useKurowire } from "../kurowire.ts";
import { Hosted } from "../parts/hosted.tsx";
import { usePhone } from "../phone/form.ts";
import { useSide } from "./side.ts";
import styles from "./window.module.css";

type Of<Kind> = Extract<Dialog, { readonly kind: Kind }>;

export function PartWindow({ dialog, onClose }: { readonly dialog: Of<"part">; readonly onClose: () => void }) {
	const { acts } = useKurowire();
	const text = useMessageText();
	const { session, conversation, part, piece } = dialog;
	const entry = useRegistry(SessionParts)?.find((each) => each.slot === "side" && each.part === part);
	if (entry?.slot !== "side") {
		return null;
	}
	return (
		<Over dialog={dialog} onClose={onClose} title={entry.tabTitle(piece) ?? text(entry.title)}>
			<entry.component
				conversation={conversation}
				onPiece={(next) => acts.open({ ...dialog, piece: next })}
				piece={piece}
				session={session}
			/>
		</Over>
	);
}

const PLACE = ["workspace"] as const;

export function ThingWindow({ dialog, onClose }: { readonly dialog: Of<"thing">; readonly onClose: () => void }) {
	const { acts } = useKurowire();
	const { session, thing, piece } = dialog;
	const place = useHeld(ThingPlace, { thing }, PLACE);
	const home = place.kind === "ready" ? place.held.data.workspace : "";
	// One who isn't let in where it lives may see it from the session.
	const workspace = home === "" ? session : home;
	const found = useLocate(place.kind === "loading" ? undefined : { kind: "thing", workspace, thing });
	return (
		<Over dialog={dialog} onClose={onClose} title={locatedThing(found)?.name ?? ""}>
			{place.kind === "loading" ? null : (
				<Hosted
					onPiece={(next) => acts.open({ ...dialog, piece: next })}
					piece={piece}
					thing={thing}
					workspace={workspace}
				/>
			)}
		</Over>
	);
}

/** The window itself. What is opened from it takes its place. */
function Over({
	dialog: { session, conversation, back },
	title,
	onClose,
	children,
}: {
	readonly dialog: Of<"part"> | Of<"thing">;
	readonly title: string;
	readonly onClose: () => void;
	readonly children: ReactNode;
}) {
	const { acts } = useKurowire();
	/** A sheet has its own Close. */
	const isPhone = usePhone();
	return (
		<Frame back={back} bare={true} className={styles.window} name="shown" onClose={onClose} title={title}>
			{isPhone ? null : (
				<IconButton aria-label="Close" className={styles.close} onClick={onClose}>
					<CloseIcon />
				</IconButton>
			)}
			<SessionSideProvider value={useSide(acts, session, conversation, useRef(back))}>
				<div className={styles.part}>{children}</div>
			</SessionSideProvider>
		</Frame>
	);
}
