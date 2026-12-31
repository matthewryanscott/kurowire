// The card of a note, or of another thing of the project.

import { Menu } from "@earendil-works/elanor-react";
import { DescriptionIcon, useKindIcon } from "@earendil-works/pi-roam/v1/web";
import { createElement, memo } from "react";
import { useCollapsed } from "../collapsed.ts";
import glances from "../glance/glance.module.css";
import { NotesIcon } from "../icons.tsx";
import { useLook, useStill } from "../kurowire.ts";
import { PinItems } from "../menus.tsx";
import { DotsMenu } from "../parts/dots-menu.tsx";
import { FromAfar } from "../parts/from-afar.tsx";
import { NotePlace } from "../parts/note-place.tsx";
import { ScopeMark, ScopeTag } from "../scope.tsx";
import type { Pin } from "../shapes.ts";
import { useSize } from "../stores/boxes.ts";
import { useLive } from "../stores/live.ts";
import { useNow } from "../stores/now.ts";
import styles from "./cards.module.css";
import afar from "./pin-card.module.css";
import { Afar, Near, Shell } from "./shell.tsx";

export const PinCard = memo(function PinCardView({
	pin,
	isOff = false,
}: {
	readonly pin: Pin;
	/** Taken off the grid by somebody while one writes in it: it is there until one is through. */
	readonly isOff?: boolean;
}) {
	const { boxes, live, mayEdit, now } = useStill();
	const { id, kind, name } = pin;
	const size = useSize(boxes, id);
	const shows = useLive(live, id);
	const look = useLook(id);
	const kept = useNow(now, (value) => value.kept === id);
	// One that is written in is open wherever it comes to stand.
	const collapsed = useCollapsed({ id, kind: "pin" }) && !kept;
	if (size === undefined) {
		return null;
	}
	return (
		<Shell
			afar={(drags) => (
				<Afar drags={drags}>
					<FarPin isBrief={look.level === "name"} pin={pin} />
				</Afar>
			)}
			collapsed={collapsed}
			id={id}
			keeps={shows !== "none"}
			kind="pin"
			look={look}
			name={name}
			near={(drags) => (
				<Near
					collapsed={collapsed}
					cover={null}
					drags={drags}
					head={
						<>
							<span className={styles.pinIcon}>
								<PinIcon kind={kind} />
							</span>
							<strong className={styles.name}>
								<span>{name}</span>
								{isOff ? <small data-kurowire-off="">Off the grid</small> : <ScopeTag pin={pin} />}
							</strong>
						</>
					}
					id={id}
					kind="pin"
					menu={
						mayEdit && !isOff ? (
							<DotsMenu handle="menu" label={`${name}'s menu`}>
								<PinItems menu={Menu} pin={pin} />
							</DotsMenu>
						) : null
					}
					name={name}
					shows={shows}
				>
					{shows === "none" || collapsed ? null : <NotePlace pin={pin} />}
				</Near>
			)}
			says="a note"
			size={size}
			staysAfar={true}
			tint={pin.tint}
			tone="idle"
		/>
	);
});

/** What kind of thing it is: a note's own icon, else the one Pi has for it. */
export function PinIcon({ kind }: { readonly kind: Pin["kind"] }) {
	const iconOf = useKindIcon();
	return kind === "pi.markdown-documents.document" ? <DescriptionIcon /> : createElement(iconOf(kind));
}

/** `isBrief`: there is room for its name alone. */
function FarPin({ pin: { name, scope }, isBrief }: { readonly pin: Pin; readonly isBrief: boolean }) {
	if (isBrief) {
		return (
			<FromAfar className={glances.named}>
				<strong>{name}</strong>
			</FromAfar>
		);
	}
	return (
		<FromAfar className={afar.farPin}>
			<div className={afar.farHead}>
				<span className={afar.farNote}>
					<NotesIcon />
				</span>
				<strong className={afar.farName}>{name}</strong>
			</div>
			<ScopeMark scope={scope} />
		</FromAfar>
	);
}
