// What agents are told, their system prompt, behind a row in the grid's settings: Kurowire's own text to read, and the person's to write. Kurowire's can't be
// changed by anybody: agents work together by it, and it is another one with another version.

import { Button, Modal, TextArea } from "@earendil-works/elanor-react";
import { agentKind } from "@earendil-works/pi-roam/v1";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { mayOf } from "../board/desk.ts";
import { COMMON, operatorText } from "../briefing.ts";
import { GridKind } from "../contract.ts";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { OWN_WORDS_MAX } from "../shapes.ts";
import settings from "./dialogs.module.css";
import { Frame, Refusal, type useCalls } from "./frame.tsx";
import styles from "./told.module.css";

type Run = ReturnType<typeof useCalls>["run"];

const OWN = ["ownWords"] as const;

interface Writes {
	readonly run: Run;
	/** Why the last of its calls was refused. */
	readonly error: string | undefined;
	/** What the person wrote and didn't save yet; `undefined`: nothing. */
	readonly draft: string | undefined;
	readonly onDraft: (draft: string | undefined) => void;
}

/** A row in the settings that says whether something of the person's own is in it, and opens it over them. */
export function ToldRow(writes: Writes) {
	const { grid, workspace } = useKurowire();
	const [isOpen, setOpen] = useState(false);
	// Read here alone: the grid itself has no use for it.
	const hold = useThing(GridKind, workspace, grid as never, OWN);
	if (hold.kind !== "ready") {
		return null;
	}
	const { ownWords } = hold.held.data;
	const own = ownWords === "" ? "Nothing of yours yet" : "With your text";
	return (
		<section className={settings.settings}>
			<button className={styles.row} data-kurowire-told="" onClick={() => setOpen(true)} type="button">
				<span>
					What agents are told…
					<small>Their system prompt. You can add a text of your own.</small>
				</span>
				<span className={styles.tag} data-has-own={ownWords === "" ? undefined : ""}>
					{writes.draft === undefined ? own : "Not saved yet"}
				</span>
			</button>
			{isOpen ? <Told {...writes} onClose={() => setOpen(false)} saved={ownWords} /> : null}
		</section>
	);
}

/** The three parts of it, in the order agents read them. What is typed stays with the settings, under it. */
function Told({ onClose, ...own }: Writes & { readonly saved: string; readonly onClose: () => void }) {
	return (
		<Frame name="told" onClose={onClose} title="What agents are told">
			<div className={settings.form}>
				<p className={shared.muted}>
					The system prompt of every agent on this grid. It is made of three texts, in this order.
				</p>
				<ol className={styles.parts}>
					<Part name="Kurowire's text" tag="Read only">
						<p>
							How the grid works and what the tools do. Agents need it to work together, so nobody can change it.
						</p>
						<KurowireText />
					</Part>
					<Part name="The agent's role">
						<p>Each agent's own. You pick or write it where you spawn or edit the agent.</p>
					</Part>
					<Part name="Yours" tag="For every agent here">
						<Own {...own} />
					</Part>
				</ol>
				<Refusal error={own.error} />
				<Modal.Actions>
					<Button hierarchy="primary" onClick={onClose}>
						Back
					</Button>
				</Modal.Actions>
			</div>
		</Frame>
	);
}

function Part({ name, tag, children }: { readonly name: string; readonly tag?: string; readonly children: ReactNode }) {
	return (
		<li>
			<b>{name}</b>
			{tag === undefined ? null : <span className={styles.tag}>{tag}</span>}
			{children}
		</li>
	);
}

/** Kurowire's own, as agents get it with this grid's guardrails. */
function KurowireText() {
	const { data } = useKurowire();
	return (
		<details className={styles.read} data-kurowire-text="">
			<summary>Read it</summary>
			<div className={styles.text}>
				<h4>Every agent</h4>
				{COMMON}
				<h4>Only operators</h4>
				{operatorText(mayOf(data.settings), agentKind(GridKind.name))}
			</div>
			<p>
				Each also reads what holds for it now: its name, its cell and sector, whom it reaches and which notes it
				sees. An operator reads the list of sectors too.
			</p>
		</details>
	);
}

/** The person's own, written once they say so: every agent here reads it. */
function Own({ saved, run, draft, onDraft }: Omit<Writes, "error"> & { readonly saved: string }) {
	const { mayEdit } = useKurowire();
	/** What it was before it was saved here. */
	const [before, setBefore] = useState<string>();
	const isChanged = draft !== undefined;
	const text = draft ?? saved;
	const write = (next: string) => onDraft(next === saved ? undefined : next);
	const save = async (next: string, undo: string | undefined) => {
		if (await run((edit, ctx) => edit.setOwnWords({ text: next }, ctx), { stay: true })) {
			onDraft(undefined);
			setBefore(undo);
		}
	};
	return (
		<>
			<TextArea
				aria-label="Your text for every agent on this grid"
				data-kurowire-own-words=""
				maxLength={OWN_WORDS_MAX}
				onValueChange={write}
				placeholder={
					mayEdit
						? "For example: Answer in German. Run the tests before you say that something is done."
						: "Nothing"
				}
				readOnly={!mayEdit}
				rows={4}
				value={text}
			/>
			<p>Tools, limits and guardrails stay as they are, whatever you write here. Leave it empty to add nothing.</p>
			{mayEdit ? (
				<div className={styles.foot}>
					<Button
						data-kurowire-save-words=""
						disabled={!isChanged}
						hierarchy="secondary"
						onClick={() => void save(text.trim(), saved)}
					>
						Save
					</Button>
					<output>
						{isChanged ? "Not saved yet" : null}
						{!isChanged && before !== undefined ? "Saved. Agents read it from their next step." : null}
					</output>
					{!isChanged && before !== undefined ? (
						<Button
							data-kurowire-undo-words=""
							hierarchy="secondary"
							onClick={() => void save(before, undefined)}
						>
							Undo
						</Button>
					) : null}
					<small>
						{text.length} of {OWN_WORDS_MAX}
					</small>
				</div>
			) : null}
		</>
	);
}
