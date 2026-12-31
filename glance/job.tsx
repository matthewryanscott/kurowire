// What an agent was asked to do, behind the tools it does it with.

import {
	BuildIcon,
	CodeIcon,
	DescriptionIcon,
	EditIcon,
	ForumIcon,
	PlugConnectIcon,
	PublicIcon,
	TerminalIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, memo } from "react";
import { NotesIcon, QuestionIcon } from "../icons.tsx";
import { useTask } from "../kurowire.ts";
import { AnswerHere, useAsking } from "../questions/here.tsx";
import type { Agent } from "../shapes.ts";
import type { Using } from "../tool-words.ts";
import { plainWords } from "../words.ts";
import { useGlimpse } from "./ended.ts";
import styles from "./glance.module.css";

const TOOLS: Readonly<Record<Using, readonly [ComponentType, string]>> = {
	run: [TerminalIcon, "Commands"],
	read: [DescriptionIcon, "Reads files"],
	edit: [EditIcon, "Edits files"],
	script: [CodeIcon, "Scripts"],
	crew: [ForumIcon, "Other agents"],
	web: [PublicIcon, "The web"],
	note: [NotesIcon, "Notes"],
	plug: [PlugConnectIcon, "Connected tools"],
	tool: [BuildIcon, "Other tools"],
};

/** What `agent` was asked to do: the task it is at or gets next, or what it was asked last; `""`: nothing yet. */
export function useTold({ id }: Agent): string {
	const { job } = useGlimpse(id);
	const task = useTask(id);
	return task === "" ? job : plainWords(task);
}
/** What `agent` asks where it waits for that, else what it was asked to do. */
export function useJob(agent: Agent): string {
	const told = useTold(agent);
	const asking = useAsking(agent.id);
	return asking?.waits === true ? asking.words : told;
}

/** What it was asked to do, behind the tools it does it with; before anything was asked, what it is there for. */
export const Job = memo(function JobView({ agent, working }: { readonly agent: Agent; readonly working: boolean }) {
	const glimpse = useGlimpse(agent.id);
	const job = useJob(agent);
	const asking = useAsking(agent.id);
	if (asking?.waits === true) {
		return (
			<AnswerHere className={styles.job} id={agent.id}>
				<span className={styles.asks}>
					<QuestionIcon />
				</span>
				{asking.words}
			</AnswerHere>
		);
	}
	return (
		<p className={styles.job} data-kurowire-job="" data-none={job === "" ? "" : undefined}>
			{glimpse.using.length === 0 || job === "" ? null : (
				<span className={styles.tools}>
					{glimpse.using.map((each, at) => {
						const [Icon, title] = TOOLS[each];
						return (
							<span
								className={styles.toolMark}
								data-on={working && at === glimpse.using.length - 1 ? "" : undefined}
								data-using={each}
								key={each}
								title={title}
							>
								<Icon />
							</span>
						);
					})}
				</span>
			)}
			{job || plainWords(agent.brief) || agent.role}
			{asking === undefined ? null : (
				<AnswerHere className={styles.asks} id={agent.id}>
					<QuestionIcon />
					{asking.words}
				</AnswerHere>
			)}
		</p>
	);
});
