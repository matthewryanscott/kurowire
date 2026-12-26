// A task that is taken back: what that means for who has it, for the work so far and for who gave it.

import { useKurowire } from "../kurowire.ts";
import type { Task } from "../shapes.ts";
import { Ask } from "./ask.tsx";
import { useCalls } from "./frame.tsx";

export function TakeBackDialog({ task, onClose }: { readonly task: Task; readonly onClose: () => void }) {
	const { data } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const nameOf = (id: string) => data.agents.find((agent) => agent.id === id)?.name ?? "an agent no longer here";
	const [giver, taker] = [nameOf(task.from), nameOf(task.to)];
	return (
		<Ask
			error={error}
			name="takeBack"
			onClose={onClose}
			onYes={() => void run((edit, ctx) => edit.takeBack({ id: task.id }, ctx), { say: "Task taken back" })}
			pending={pending}
			title={`Take back “${task.title}”?`}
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
				<li>{giver} is told that the task was taken back, and gets no answer to it.</li>
			</ul>
			<p>There is no undo. {giver} can assign it again.</p>
		</Ask>
	);
}
