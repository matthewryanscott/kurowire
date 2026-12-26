// What agents are told, in the grid's settings: Kurowire's own text to read, and the person's to write. Kurowire's can't be
// changed by anybody: agents work together by it, and it is another one with another version.

import { Button, TextArea } from "@earendil-works/elanor-react";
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
import type { useCalls } from "./frame.tsx";
import styles from "./told.module.css";

type Run = ReturnType<typeof useCalls>["run"];

const OWN = ["ownWords"] as const;

interface Writes {
	readonly run: Run;
	/** What the person wrote and didn't save yet; `undefined`: nothing. */
	readonly draft: string | undefined;
	readonly onDraft: (draft: string | undefined) => void;
}

/** The three parts of it, in the order agents read them. */
export function Told(writes: Writes) {
	const { grid, workspace } = useKurowire();
	// Read here alone: the grid itself has no use for it.
	const hold = useThing(GridKind, workspace, grid as never, OWN);
	return (
		<section className={settings.settings} data-kurowire-told="">
			<h3>What agents are told</h3>
			<p className={shared.muted}>Every agent on this grid reads three texts, in this order.</p>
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
					{hold.kind === "ready" ? <Own {...writes} saved={hold.held.data.ownWords} /> : null}
				</Part>
			</ol>
		</section>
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
			<h4>Every agent</h4>
			<div className={styles.text}>{COMMON}</div>
			<h4>Only operators</h4>
			<div className={styles.text}>{operatorText(mayOf(data.settings), agentKind(GridKind.name))}</div>
			<p>
				Each also reads what holds for it now: its name, its cell and sector, whom it reaches and which notes it
				sees. An operator reads the list of sectors too.
			</p>
		</details>
	);
}

/** The person's own, written once they say so: every agent here reads it. */
function Own({ saved, run, draft, onDraft }: Writes & { readonly saved: string }) {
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
