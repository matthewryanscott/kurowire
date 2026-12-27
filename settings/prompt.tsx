// The system prompt of the agents on a grid: Kurowire's own text to read, and the person's to write. Kurowire's can't be
// changed by anybody: agents work together by it, and it is another one with another version.

import { Button, TextArea } from "@earendil-works/elanor-react";
import { agentKind } from "@earendil-works/pi-roam/v1";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { Does } from "../action-icons.tsx";
import { mayOf } from "../board/desk.ts";
import { COMMON, operatorText } from "../briefing.ts";
import { GridKind } from "../contract.ts";
import { Ask } from "../dialogs/ask.tsx";
import { Refusal, useCalls } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { OWN_WORDS_MAX } from "../shapes.ts";
import styles from "./prompt.module.css";

const OWN = ["ownWords"] as const;

/** What a person wrote and didn't save yet. */
export interface Words {
	readonly text: string;
	/** What was saved as they began. */
	readonly seen: string;
}
interface Writes {
	/** `undefined`: nothing. */
	readonly words: Words | undefined;
	readonly onWords: (words: Words | undefined) => void;
}

/** The three parts of it, in the order agents read them. */
export function PromptSection(writes: Writes) {
	const { grid, workspace } = useKurowire();
	// Read here alone: the grid itself has no use for it.
	const hold = useThing(GridKind, workspace, grid as never, OWN);
	return (
		<>
			<p className={shared.muted}>
				The system prompt is what an agent has before it at every step. It is made of three texts, in this order.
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
					{hold.kind === "ready" ? <Own {...writes} saved={hold.held.data.ownWords} /> : null}
				</Part>
			</ol>
		</>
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
function Own({ saved, words, onWords }: Writes & { readonly saved: string }) {
	const { mayEdit } = useKurowire();
	const { error, run } = useCalls();
	/** What was saved last from here, and what stood there before. */
	const [last, setLast] = useState<{ readonly text: string; readonly before: string }>();
	const [isAsking, setAsking] = useState(false);
	const isChanged = words !== undefined;
	const text = words?.text ?? saved;
	const write = (next: string) => onWords(next === saved ? undefined : { text: next, seen: words?.seen ?? saved });
	const save = async (next: string) => {
		setAsking(false);
		if (await run((edit, ctx) => edit.setOwnWords({ text: next }, ctx), { stay: true })) {
			onWords(undefined);
			setLast({ text: next, before: saved });
		}
	};
	const isOver = isChanged && words.seen !== saved;
	/** Whether what is saved is still what one saved here. */
	const isMine = !isChanged && last?.text === saved;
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
			<Refusal error={error} />
			{mayEdit ? (
				<div className={styles.foot}>
					<Button
						data-kurowire-save-words=""
						iconStart={<Does.Save />}
						disabled={!isChanged}
						hierarchy="secondary"
						onClick={() => (isOver ? setAsking(true) : void save(text.trim()))}
					>
						Save
					</Button>
					<output>
						{isChanged ? "Not saved yet" : null}
						{isMine ? "Saved. Agents read it from their next step." : null}
					</output>
					{isMine ? (
						<Button
							data-kurowire-undo-words=""
							iconStart={<Does.Undo />}
							hierarchy="secondary"
							onClick={() => void save(last.before)}
						>
							Undo
						</Button>
					) : null}
					<small>
						{text.length} of {OWN_WORDS_MAX}
					</small>
				</div>
			) : null}
			{isAsking ? (
				<Ask
					name="over-words"
					onClose={() => setAsking(false)}
					onYes={() => void save(text.trim())}
					title="Save over what somebody else wrote?"
					icon={<Does.Save />}
					yes="Save yours"
				>
					<p>While you wrote, the text for every agent here was changed. Now it is:</p>
					<blockquote>{saved || "Nothing"}</blockquote>
					<p>Yours takes its place.</p>
				</Ask>
			) : null}
		</>
	);
}
