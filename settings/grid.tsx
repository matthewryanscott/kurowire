// What holds on this grid: how far its agents may go by themselves, and the way to delete it.

import { Button, Input } from "@earendil-works/elanor-react";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { useDeleteGrid } from "../deleting.ts";
import { DeleteGrid } from "../dialogs/delete.tsx";
import styles from "../dialogs/dialogs.module.css";
import { Refusal, Toggle, useCalls } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { usePhone } from "../phone/form.ts";
import type { Settings } from "../shapes.ts";
import { Row, Rows } from "../sheets/row.tsx";

export function GridSection() {
	const { data } = useKurowire();
	const { error, run } = useCalls();
	const [isDeleting, setDeleting] = useState(false);
	const mayDelete = useDeleteGrid() !== undefined;
	const isPhone = usePhone();
	return (
		<div>
			<Guardrails
				onChange={(change) => void run((edit, ctx) => edit.setSettings(change, ctx), { stay: true })}
				settings={data.settings}
			/>
			<Refusal error={error} />
			{mayDelete && isPhone ? (
				<Rows>
					<Row
						ends={true}
						handle={{ "data-kurowire-delete-grid": "" }}
						icon={<Does.Delete />}
						name="Delete this grid…"
						onPress={() => setDeleting(true)}
					/>
				</Rows>
			) : null}
			{mayDelete && !isPhone ? (
				<section className={styles.settings}>
					<Button
						data-kurowire-delete-grid=""
						iconStart={<Does.Delete />}
						hierarchy="secondary"
						onClick={() => setDeleting(true)}
						semantic="negative"
					>
						Delete this grid…
					</Button>
				</section>
			) : null}
			{isDeleting ? <DeleteGrid onClose={() => setDeleting(false)} /> : null}
		</div>
	);
}

interface Rail {
	readonly name: string;
	readonly label: string;
	readonly hint: string;
	/** The same in a few words, for a phone. */
	readonly short: string;
}
type Switches = { readonly [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
type Limits = { readonly [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
type Guardrail =
	| (Rail & { readonly kind: "switch"; readonly of: Switches })
	| (Rail & { readonly kind: "limit"; readonly of: Limits });

const RAILS: readonly Guardrail[] = [
	{
		kind: "switch",
		of: "operatorsSpawn",
		name: "operators-spawn",
		label: "Operators may spawn agents",
		hint: "They can add agents to the grid without you. Off: they can ask you to.",
		short: "Off: they can ask you to",
	},
	{
		kind: "limit",
		of: "maxAgents",
		name: "agents",
		label: "Most agents on the grid",
		hint: "Operators add no more once there are so many. You still can.",
		short: "You still can add more",
	},
	{
		kind: "switch",
		of: "operatorsMerge",
		name: "operators-merge",
		label: "Operators may merge sectors",
		hint: "They can merge a sector whose work is committed, without conflicts, into the project's branch. Off: only you can.",
		short: "Off: only you can",
	},
	{
		kind: "switch",
		of: "agentsPush",
		name: "agents-push",
		label: "Agents may push",
		hint: "They can push branches and open pull requests, with your git sign-in. Off: they are told to leave that to you.",
		short: "With your git sign-in",
	},
	{
		kind: "switch",
		of: "agentsEditGlobals",
		name: "agents-edit-globals",
		label: "Agents may edit global notes",
		hint: "They can change what agents in every project read. Off: they read it, and only you edit it.",
		short: "Off: they read them",
	},
	{
		kind: "limit",
		of: "hourly",
		name: "hourly",
		label: "Most messages an hour",
		hint: "Messages and tasks between agents. A stop for those that keep each other busy.",
		short: "A stop for those that keep each other busy",
	},
	{
		kind: "switch",
		of: "frozen",
		name: "frozen",
		label: "Frozen",
		hint: "Holds messages, tasks and daemons. You can still write to every agent.",
		short: "Holds what agents send each other",
	},
];
/** For a thumb: all one turns first, then what one writes a number in. */
const ON_PHONE = RAILS.toSorted((one, other) => Number(one.kind === "limit") - Number(other.kind === "limit"));

/** Who may only look sees how each is set, and can't press it. */
function Guardrails({
	settings,
	onChange,
}: {
	readonly settings: Settings;
	readonly onChange: (change: Partial<Settings>) => void;
}) {
	const { mayEdit } = useKurowire();
	const isPhone = usePhone();
	return (
		<section className={styles.settings}>
			{/* A phone's list of the sections says that already. */}
			{isPhone ? null : (
				<>
					<h3>Guardrails</h3>
					<p className={shared.muted}>What agents may do without asking you.</p>
				</>
			)}
			{(isPhone ? ON_PHONE : RAILS).map(({ hint, short, ...rail }) => {
				const { name, label } = rail;
				const its = { name, label, hint: isPhone ? short : hint, disabled: !mayEdit };
				return rail.kind === "switch" ? (
					<Toggle {...its} checked={settings[rail.of]} key={name} onChange={(is) => onChange({ [rail.of]: is })} />
				) : (
					<Limit
						{...its}
						key={name}
						onChange={(most) => onChange({ [rail.of]: most })}
						value={settings[rail.of]}
					/>
				);
			})}
		</section>
	);
}

/** A number as its field shows it: none is no limit. */
const shown = (value: number): string => (value === 0 ? "" : String(value));

/** A number a person may set, or leave open: written once they leave the field. */
function Limit({
	label,
	hint,
	name,
	value,
	disabled,
	onChange,
}: {
	readonly label: string;
	readonly hint: string;
	readonly name: string;
	readonly value: number;
	readonly disabled: boolean;
	readonly onChange: (value: number) => void;
}) {
	const [text, setText] = useState(shown(value));
	const onBlur = () => {
		const said = Math.max(0, Math.round(Number(text)));
		// What isn't a number changes nothing.
		const next = Number.isFinite(said) ? said : value;
		setText(shown(next));
		if (next !== value) {
			onChange(next);
		}
	};
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the field inside is the control.
		<label className={styles.toggle} data-kurowire-limit={name}>
			<span>
				{label}
				<small>{hint}</small>
			</span>
			<Input
				className={styles.limit}
				disabled={disabled}
				inputMode="numeric"
				onBlur={onBlur}
				onValueChange={setText}
				placeholder="No limit"
				value={text}
			/>
		</label>
	);
}
