// All of Kurowire's settings in one window: its sections on the left, or above where there is little room, and the one
// that is open.

import { Button } from "@earendil-works/elanor-react";
import { LanIcon, TerminalIcon } from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { Does } from "../action-icons.tsx";
import { Frame } from "../dialogs/frame.tsx";
import { useHaving } from "../dialogs/having.ts";
import { useLeaving } from "../dialogs/leaving.tsx";
import { ThemeIcon } from "../icons.tsx";
import shared from "../kurowire.module.css";
import { type SettingsSection, useKurowire } from "../kurowire.ts";
import { asNew, startNew, useDrafts } from "../roles/drafts.ts";
import type { RolesHeld } from "../roles/held.ts";
import { RolesPanel } from "../roles/window.tsx";
import type { LibraryHeld } from "./gallery.tsx";
import { GridSection } from "./grid.tsx";
import { LookSection } from "./look.tsx";
import { PromptSection, type Words } from "./prompt.tsx";
import { ProtocolsSection } from "./protocols.tsx";
import styles from "./settings.module.css";

interface Section {
	readonly id: SettingsSection;
	readonly name: string;
	readonly Icon: ComponentType;
	/** Whom it applies to. */
	readonly to: string;
}
const SECTIONS: readonly Section[] = [
	{ id: "grid", name: "This grid", Icon: LanIcon, to: "For this grid alone, whoever opens it." },
	{
		id: "roles",
		name: "Roles",
		Icon: Does.Roles,
		to: "Each is for this project or for every project. It says which.",
	},
	{ id: "protocols", name: "Protocols", Icon: Does.Protocols, to: "For every project: each grid offers them." },
	{ id: "prompt", name: "System prompt", Icon: TerminalIcon, to: "For every agent on this grid, and no other grid." },
	{ id: "look", name: "Look", Icon: ThemeIcon, to: "Only for you, on this device." },
];
/** What a key does in the list of sections. */
const STEPS: Readonly<Record<string, (at: number) => number>> = {
	ArrowDown: (at) => at + 1,
	ArrowRight: (at) => at + 1,
	ArrowUp: (at) => at - 1,
	ArrowLeft: (at) => at - 1,
	Home: () => 0,
	End: () => -1,
};

export function SettingsWindow({
	at = "grid",
	newRole,
	roles,
	library,
	onClose,
}: {
	/** The section it opens at. */
	readonly at?: SettingsSection | undefined;
	/** What a new role is to be called; left out: one looks at those there are. */
	readonly newRole?: string | undefined;
	readonly roles: RolesHeld;
	readonly library: LibraryHeld;
	readonly onClose: () => void;
}) {
	const { mayEdit } = useKurowire();
	const having = useHaving();
	const panel = useId();
	const [section, setSection] = useState(at);
	const [start] = useState(() => (newRole === undefined ? undefined : startNew(asNew({ name: newRole }, roles))));
	// What is written is kept here, so that it is there when one comes back to its section.
	const drafts = useDrafts(roles, start);
	const [written, setWords] = useState<Words>();
	const words = mayEdit ? written : undefined;
	const inRoles = drafts.unsaved();
	const { leave, question } = useLeaving({
		unsaved: () => [
			...inRoles.map((name) => name || "a new role"),
			...(words === undefined ? [] : ["the system prompt"]),
		],
		drop: () => {
			drafts.dropAll();
			setWords(undefined);
		},
		onClose,
	});
	const unsaved = new Set<SettingsSection>([
		...(inRoles.length > 0 ? (["roles"] as const) : []),
		...(words === undefined ? [] : (["prompt"] as const)),
	]);
	const panels: Readonly<Record<SettingsSection, () => ReactNode>> = {
		grid: () => <GridSection />,
		roles: () => <RolesPanel drafts={drafts} having={having} onClose={() => leave()} roles={roles} start={start} />,
		protocols: () => <ProtocolsSection leave={leave} library={library} onClose={onClose} />,
		prompt: () => <PromptSection onWords={setWords} words={words} />,
		look: () => <LookSection />,
	};
	return (
		<Frame className={styles.window} name="settings" onClose={() => leave()} title="Kurowire settings">
			<div className={styles.sides}>
				<Sections panel={panel} onPick={setSection} section={section} unsaved={unsaved} />
				<div
					aria-labelledby={`${panel}-${section}`}
					className={styles.panel}
					data-kurowire-panel={section}
					id={panel}
					role="tabpanel"
				>
					<p className={shared.muted} data-kurowire-applies="">
						{SECTIONS.find(({ id }) => id === section)?.to}
					</p>
					{panels[section]()}
					{/* A role has the way out beside what one does with it. */}
					{section === "roles" ? null : (
						<div className={styles.foot}>
							<Button data-kurowire-done="" hierarchy="primary" onClick={() => leave()}>
								Done
							</Button>
						</div>
					)}
				</div>
			</div>
			{question}
		</Frame>
	);
}

function Sections({
	panel,
	section,
	unsaved,
	onPick,
}: {
	/** The id of what shows the open one. */
	readonly panel: string;
	readonly section: SettingsSection;
	readonly unsaved: ReadonlySet<SettingsSection>;
	readonly onPick: (section: SettingsSection) => void;
}) {
	const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		const step = STEPS[event.key];
		const next = step && SECTIONS.at(step(SECTIONS.findIndex(({ id }) => id === section)) % SECTIONS.length);
		if (next) {
			event.preventDefault();
			onPick(next.id);
			event.currentTarget.querySelector<HTMLElement>(`[data-kurowire-section="${next.id}"]`)?.focus();
		}
	};
	return (
		<div aria-label="Sections" className={styles.sections} onKeyDown={onKeyDown} role="tablist" tabIndex={-1}>
			{SECTIONS.map(({ id, name, Icon }) => (
				<button
					aria-controls={panel}
					aria-selected={id === section}
					data-kurowire-section={id}
					id={`${panel}-${id}`}
					key={id}
					onClick={() => onPick(id)}
					role="tab"
					// Tab goes on from the open one to what is in it, and the arrows to the others.
					tabIndex={id === section ? 0 : -1}
					type="button"
				>
					<Icon />
					<span>{name}</span>
					{unsaved.has(id) ? <small>Not saved</small> : null}
				</button>
			))}
		</div>
	);
}
