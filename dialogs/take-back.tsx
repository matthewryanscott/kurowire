// A task that is taken back: what that means for who has it, for the work so far and for who gave it.

import { Does } from "../action-icons.tsx";
import { useKurowire } from "../kurowire.ts";
import { useTaskWords } from "../past.ts";
import type { TaskLine } from "../shapes.ts";
import { listed, plainWords } from "../words.ts";
import { Ask } from "./ask.tsx";
import { whenTold } from "./ends.tsx";
import { useCalls } from "./frame.tsx";

/** Why there is nothing to take back any more. */
const OVER: Readonly<Record<Exclude<TaskLine["state"], "open">, (taker: string, result: string) => string>> = {
	done: (taker) => `${taker} answered it meanwhile.`,
	failed: () => "It ended without an answer meanwhile.",
	// Taken back by somebody else, or its agent was stopped.
	cancelled: (_taker, result) => result || "It is over by now.",
};

export function TakeBackDialog({ task, onClose }: { readonly task: TaskLine; readonly onClose: () => void }) {
	const { data } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const nameOf = (id: string) => data.agents.find((agent) => agent.id === id)?.name ?? "an agent no longer here";
	const [giver, taker] = [nameOf(task.from), nameOf(task.to)];
	const { state } = data.tasks.find(({ id }) => id === task.id) ?? task;
	const words = useTaskWords(state === "open" ? undefined : { id: task.id, state });
	const helped = data.tasks.filter((each) => each.state === "open" && each.from === task.to);
	return (
		<Ask
			error={error}
			name="takeBack"
			onClose={onClose}
			onYes={() => void run((edit, ctx) => edit.takeBack({ id: task.id }, ctx), { say: "Task taken back" })}
			over={state === "open" ? undefined : OVER[state](taker, words?.result ?? "")}
			pending={pending}
			title={`Take back “${plainWords(task.title)}”?`}
			icon={<Does.Undo />}
			yes="Take back"
		>
			<p>
				<b>{giver}</b> gave this task to <b>{taker}</b>. If you take it back:
			</p>
			<ul>
				<li>If {taker} hasn't started on it, it never will.</li>
				<li>
					If it has, it is told at its next step that nobody waits for the answer any more. It isn't stopped: a
					command it runs now ends first, and its other work goes on.
				</li>
				<li>What {taker} changed so far stays as it is.</li>
				{helped.length === 0 ? null : (
					<li>
						What {taker} gave to others goes on:{" "}
						{listed(helped.map(({ to, title }) => `“${title}” by ${nameOf(to)}`))}.
					</li>
				)}
				<li>
					{giver} is told{whenTold(data, task)} that the task was taken back, and gets no answer to it.
				</li>
			</ul>
			<p>There is no undo. {giver} can assign it again.</p>
		</Ask>
	);
}
