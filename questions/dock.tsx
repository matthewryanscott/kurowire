// Where one answers: over the field one writes to an agent in, on its card and in its cell; and in Pi's own card of a
// request, which stands in the conversation wherever else that is shown, and in the person's Inbox.

import { IconButton } from "@earendil-works/elanor-react";
import { type SessionId, type Static, sessionOf } from "@earendil-works/pi-roam/v1";
import { ExpandLessIcon, ExpandMoreIcon, type RequestFormProps } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { createContext, useContext, useMemo, useState } from "react";
import { QuestionIcon } from "../icons.tsx";
import { useStill } from "../kurowire.ts";
import { useNow } from "../stores/now.ts";
import { counted } from "../words.ts";
import { MatterForm } from "./form.tsx";
import { useAsked } from "./held.ts";
import { type Asked, type Matter, type QuestionsRequest, waits } from "./kept.ts";
import styles from "./questions.module.css";

const NOBODY: readonly string[] = [];

/** Whether the questions stand over the message field here: they aren't asked twice then. */
export const DockedContext = createContext(false);

/** What agent `id` asks, over the field one writes to it in; read only once it asks something. */
export function QuestionDock({ id }: { readonly id: SessionId }) {
	const { now } = useStill();
	const asks = useNow(now, ({ data }) => data.questions.some(({ session }) => session === id));
	return asks ? <Dock id={id} /> : null;
}

function Dock({ id }: { readonly id: SessionId }) {
	const { now } = useStill();
	const { open, drafts, may } = useAsked(id);
	const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
	/** Who waits for a task of its, by name. */
	const waiting = useNow(now, ({ data }) =>
		data.tasks
			.filter(({ to, state }) => to === id && state === "open")
			.map(({ from }) => data.agents.find((agent) => agent.id === from)?.name ?? "An agent")
			.join("\n"),
	);
	const others = useMemo(() => [...new Set(waiting.split("\n").filter((name) => name !== ""))], [waiting]);
	if (open.length === 0) {
		return null;
	}
	const turn = (which: string) =>
		setTurned((was) =>
			was.has(which) ? new Set([...was].filter((one) => one !== which)) : new Set([...was, which]),
		);
	return (
		<section aria-label="Questions for you" className={styles.dock} data-kurowire-dock="" data-kurowire-solid="">
			{open.map((asked) => {
				// One it can go on without stands there in a line, until it is opened.
				const isOpen = waits(asked.matter) !== turned.has(asked.id);
				return (
					<article className={styles.asked} data-open={isOpen ? "" : undefined} key={asked.id}>
						<Head asked={asked} isOpen={isOpen} onTurn={() => turn(asked.id)} />
						{isOpen ? (
							<MatterForm
								asked={asked}
								kept={drafts.find((draft) => draft.id === asked.id)?.reply}
								may={may}
								others={waits(asked.matter) ? others : NOBODY}
							/>
						) : null}
					</article>
				);
			})}
		</section>
	);
}

function Head({
	asked: { at, left, matter },
	isOpen,
	onTurn,
}: {
	readonly asked: Asked;
	readonly isOpen: boolean;
	readonly onTurn: () => void;
}) {
	const all = matter.questions.length;
	const count = left.length < all ? `${left.length} left of ${all}` : counted(all, "question");
	return (
		<header className={styles.head}>
			<QuestionIcon />
			<strong>{matter.about}</strong>
			<span>{count}</span>
			<TimeAgo at={at} />
			<IconButton
				aria-expanded={isOpen}
				aria-label={isOpen ? `Fold ${matter.about}` : `Open ${matter.about}`}
				onClick={onTurn}
			>
				{isOpen ? <ExpandMoreIcon /> : <ExpandLessIcon />}
			</IconButton>
		</header>
	);
}

/** The same in Pi's card of it. Its question stands over it there where it is one alone. */
export function RequestForm({
	request,
	workspace,
	status,
}: RequestFormProps<Matter, Static<typeof QuestionsRequest.answer>>) {
	const docked = useContext(DockedContext);
	if (docked) {
		return <i data-kurowire-docked="" hidden={true} />;
	}
	return status === "open" ? <OneForm id={request} session={sessionOf(workspace)} /> : null;
}

function OneForm({ id, session }: { readonly id: string; readonly session: SessionId }) {
	const { open, drafts, may } = useAsked(session);
	const asked = open.find((one) => one.id === id);
	return asked === undefined ? null : (
		<MatterForm
			asked={asked}
			isNamed={true}
			kept={drafts.find((draft) => draft.id === id)?.reply}
			may={may}
			others={NOBODY}
		/>
	);
}

/** What Pi says over it: a question that is alone, else what they are about. */
export const RequestName = ({ input: { about, questions } }: { readonly input: Matter }) =>
	questions.length === 1 ? questions[0]?.question : `${about}: ${questions.length} questions`;
