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
			<Toggle
				disabled={!mayEdit}
				checked={settings.operatorsSpawn}
				hint="They can add agents to the grid without you. Off: they can ask you to."
				label="Operators may spawn agents"
				name="operators-spawn"
				onChange={(operatorsSpawn) => onChange({ operatorsSpawn })}
			/>
			<Limit
				disabled={!mayEdit}
				hint="Operators add no more once there are so many. You still can."
				label="Most agents on the grid"
				name="agents"
				onChange={(maxAgents) => onChange({ maxAgents })}
				value={settings.maxAgents}
			/>
			<Toggle
				disabled={!mayEdit}
				checked={settings.operatorsMerge}
				hint="They can merge a sector whose work is committed, without conflicts, into the project's branch. Off: only you can."
				label="Operators may merge sectors"
				name="operators-merge"
				onChange={(operatorsMerge) => onChange({ operatorsMerge })}
			/>
			<Toggle
				disabled={!mayEdit}
				checked={settings.agentsPush}
				hint="They can push branches and open pull requests, with your git sign-in. Off: they are told to leave that to you."
				label="Agents may push"
				name="agents-push"
				onChange={(agentsPush) => onChange({ agentsPush })}
			/>
			<Toggle
				disabled={!mayEdit}
				checked={settings.agentsEditGlobals}
				hint="They can change what agents in every project read. Off: they read it, and only you edit it."
				label="Agents may edit global notes"
				name="agents-edit-globals"
				onChange={(agentsEditGlobals) => onChange({ agentsEditGlobals })}
			/>
			<Limit
				disabled={!mayEdit}
				hint="Messages and tasks between agents. A stop for those that keep each other busy."
				label="Most messages an hour"
				name="hourly"
				onChange={(hourly) => onChange({ hourly })}
				value={settings.hourly}
			/>
			<Toggle
				disabled={!mayEdit}
				checked={settings.frozen}
				hint="Holds messages, tasks and daemons. You can still write to every agent."
				label="Frozen"
				name="frozen"
				onChange={(frozen) => onChange({ frozen })}
			/>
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
