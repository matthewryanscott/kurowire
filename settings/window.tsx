// All of Kurowire's settings in one window: its sections on the left, or above where there is little room, and the one
// that is open. On a phone the sections are a list, and each opens in its place.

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
import { usePhone } from "../phone/form.ts";
import { asNew, startNew, useDrafts } from "../roles/drafts.ts";
import type { RolesHeld } from "../roles/held.ts";
import { RolesPanel } from "../roles/window.tsx";
import { SheetStep } from "../sheets/frame.tsx";
import { Row, Rows } from "../sheets/row.tsx";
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
	/** What it is about, where one sees nothing of it yet. */
	readonly about: string;
}
const SECTIONS: readonly Section[] = [
	{
		id: "grid",
		name: "This grid",
		Icon: LanIcon,
		to: "For this grid alone, whoever opens it.",
		about: "What agents may do without asking you",
	},
	{
		id: "roles",
		name: "Roles",
		Icon: Does.Roles,
		to: "Each is for this project or for every project. It says which.",
		about: "What agents do, and how they go about it",
	},
	{
		id: "protocols",
		name: "Protocols",
		Icon: Does.Protocols,
		to: "For every project: each grid offers them.",
		about: "Crews to put on a grid at once",
	},
	{
		id: "prompt",
		name: "System prompt",
		Icon: TerminalIcon,
		to: "For every agent on this grid, and no other grid.",
		about: "What every agent here is told",
	},
	{
		id: "look",
		name: "Look",
		Icon: ThemeIcon,
		to: "Only for you, on this device.",
		about: "The theme, on this device",
	},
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
	at,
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
	const isPhone = usePhone();
	/** On a phone none at first: they are a list then. */
	const [picked, setSection] = useState(at);
	const section = picked ?? "grid";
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
	if (isPhone) {
		const open = SECTIONS.find(({ id }) => id === picked);
		return (
			<Frame name="settings" onClose={() => leave()} title="Settings">
				{open === undefined ? (
					<SectionRows onPick={setSection} unsaved={unsaved} />
				) : (
					<div className={styles.panel} data-kurowire-panel={open.id}>
						<SheetStep onBack={() => setSection(undefined)} title={open.name} />
						{SAYS_ITSELF.has(open.id) ? null : (
							<p className={shared.muted} data-kurowire-applies="">
								{open.to}
							</p>
						)}
						{panels[open.id]()}
					</div>
				)}
				{question}
			</Frame>
		);
	}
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

/** What is in these says on a phone itself what it is, in a sentence or in what it lists. */
const SAYS_ITSELF: ReadonlySet<SettingsSection> = new Set(["protocols", "roles"]);

/** The sections as a list. What is written and not saved in one is still there as one comes back to it. */
const SectionRows = ({
	unsaved,
	onPick,
}: {
	readonly unsaved: ReadonlySet<SettingsSection>;
	readonly onPick: (section: SettingsSection) => void;
}) => (
	<Rows>
		{SECTIONS.map(({ id, name, about, Icon }) => (
			<Row
				end={unsaved.has(id) ? "Not saved" : undefined}
				handle={{ "data-kurowire-section": id }}
				icon={<Icon />}
				key={id}
				leads={true}
				line={about}
				name={name}
				onPress={() => onPick(id)}
			/>
		))}
	</Rows>
);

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
