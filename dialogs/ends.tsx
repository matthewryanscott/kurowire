// What ends when agents are stopped, removed or archived with their sector, a line for each: said by name, and only what
// there is of it.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useEffect, useState } from "react";
import { waitsOn } from "../board/answers.ts";
import { type Data, type Edit, useKurowire } from "../kurowire.ts";
import type { Agent, TaskLine } from "../shapes.ts";
import { stakeOf } from "../stake.ts";
import { useStatuses } from "../stores/statuses.ts";
import { firstOf, listed, plainWords } from "../words.ts";
import type { Context } from "./frame.tsx";

const ONE = {
	runEnds: "is at work. Its run ends, in the middle of what it does.",
	runGoesOn: "is at work and goes on, in its own session.",
	stays: "What it changed so far stays, and so does the conversation. There is no undo: to have it go on, write to it.",
	away: "Its session goes to Archive with the whole conversation. What it changed stays.",
	kept: "Its session stays in Pi, with the whole conversation.",
	archived: "its session goes to Archive, where you can restore it.",
};
const MANY: typeof ONE = {
	runEnds: "are at work. Their runs end, in the middle of what they do.",
	runGoesOn: "are at work and go on, in their own sessions.",
	stays: "What they changed so far stays, and so do the conversations. There is no undo: to have them go on, write to them.",
	away: "Their sessions go to Archive with the whole conversations. What they changed stays.",
	kept: "Their sessions stay in Pi, with the whole conversations.",
	archived: "their sessions go to Archive, where you can restore them.",
};
/** What is said of `agents`, one or several. */
export const wordsFor = (agents: readonly Agent[]) => (agents.length === 1 ? ONE : MANY);
export const namesOf = (agents: readonly Agent[]): string => listed(agents.map(({ name }) => name));

/** When whoever gave `task` hears of its end, where that isn't at once. */
export function whenTold({ settings, tasks }: Data, { id, batch }: Pick<TaskLine, "id" | "batch">): string {
	if (settings.frozen) {
		return " once you unfreeze the grid";
	}
	const others = tasks.some((each) => each.batch === batch && each.id !== id && each.state === "open");
	return batch !== null && others ? " once the others given with it are back" : "";
}

/** The most tasks that are named. */
const NAMED = 4;

/** What becomes of the tasks `had` by agents that won't answer them, and of those such agents `gave`. */
function Tasks({ had, gave }: { readonly had: readonly TaskLine[]; readonly gave: readonly TaskLine[] }) {
	const { data } = useKurowire();
	const nameOf = (id: string) => data.agents.find((agent) => agent.id === id)?.name ?? "an agent no longer here";
	const lines = [
		...had.map(({ id, title, from, batch }) => ({
			id,
			words: `“${plainWords(title)}” ends without an answer, and ${nameOf(from)} is told${whenTold(data, { id, batch })}.`,
		})),
		...gave.map(({ id, title, to }) => ({
			id,
			words: `${nameOf(to)} goes on with “${plainWords(title)}”, but the answer reaches nobody.`,
		})),
	];
	return (
		<>
			{lines.slice(0, NAMED).map(({ id, words }) => (
				<li key={id}>{words}</li>
			))}
			{lines.length > NAMED ? <li>The same goes for {lines.length - NAMED} more of their tasks.</li> : null}
		</>
	);
}

/**
 * What the server says to `ask` of `agents`, or of other cards, asked again as `more` changes; `undefined` until it has said so. `ask` stays
 * the same one.
 */
export function useAsked<T, Id extends string = string>(
	agents: readonly { readonly id: Id }[],
	ask: (edit: Edit, ids: Id[], ctx: Context) => Promise<readonly T[]>,
	more = "",
): readonly T[] | undefined {
	const { acts } = useKurowire();
	const [told, setTold] = useState<{ readonly of: string; readonly said: readonly T[] }>({ of: "", said: [] });
	const asked = agents.map(({ id }) => id).join(" ");
	// biome-ignore lint/correctness/useExhaustiveDependencies: `more` is when it is asked again.
	useEffect(() => {
		if (asked === "") {
			return;
		}
		let isOver = false;
		const look = async () => {
			let said: readonly T[] = [];
			// Refused, that was said, and nothing more is known.
			await acts.run(async (edit, ctx) => {
				said = await ask(edit, asked.split(" ") as Id[], ctx);
			});
			if (!isOver) {
				setTold({ of: asked, said });
			}
		};
		void look();
		return () => {
			isOver = true;
		};
	}, [acts, ask, asked, more]);
	if (asked === "") {
		return NOTHING;
	}
	return told.of === asked ? told.said : undefined;
}
const NOTHING: readonly never[] = [];
const endedByStop = (edit: Edit, ids: SessionId[], ctx: Context) => edit.endedByStop({ ids }, ctx);
const foldersAfter = (edit: Edit, ids: SessionId[], ctx: Context) => edit.foldersAfter({ ids }, ctx);

type After = Readonly<Awaited<ReturnType<Edit["foldersAfter"]>>>;
/** Who of `agents` works in another folder once they are off the grid; `undefined` until the server has said so. */
export const useFoldersAfter = (agents: readonly Agent[]) => useAsked<After[number], SessionId>(agents, foldersAfter);

/** What ends as `agents`, all at work, are stopped. */
export function StopEnds({ agents }: { readonly agents: readonly Agent[] }) {
	const { data } = useKurowire();
	const open = data.tasks.filter(({ state }) => state === "open");
	// Nobody has to wait for that: an agent that hangs may be the one that is to be stopped.
	const ended = useAsked(agents, endedByStop, open.map(({ id }) => id).join(" "));
	/** Whom `agent` waits for: with that answer it goes on with what only waited for it. */
	const awaited = ({ id }: Agent) => {
		const on = new Set(waitsOn(open, id).map(({ to }) => to));
		return data.agents.filter((agent) => on.has(agent.id));
	};
	const words = wordsFor(agents);
	return (
		<ul>
			<li>
				{namesOf(agents)} {words.runEnds}
			</li>
			{ended === undefined ? <li>Looking which tasks end…</li> : null}
			<Tasks gave={[]} had={open.filter(({ id }) => ended?.includes(id))} />
			{agents
				.filter((agent) => awaited(agent).length > 0)
				.map((agent) => (
					<li key={agent.id}>
						{agent.name} waits for {namesOf(awaited(agent))} too. What comes back from there sets it to work
						again.
					</li>
				))}
			<li>Messages still waiting to be read are withdrawn. Yours go back to where you wrote them.</li>
			<li>{words.stays}</li>
		</ul>
	);
}

/** Where `agents` work once they are off the grid, where that is another folder; `after`: as `useFoldersAfter` knows it. */
export function Folders({ agents, after }: { readonly agents: readonly Agent[]; readonly after: After | undefined }) {
	const { data } = useKurowire();
	if (after === undefined) {
		return <li>Looking where {agents.length === 1 ? "it works" : "they work"} then…</li>;
	}
	const by = Map.groupBy(
		agents.filter(({ id }) => after.some((one) => one.id === id)),
		({ id }) => {
			const folder = after.find((one) => one.id === id)?.folder;
			return data.homes.some((home) => home.id === id && home.folder === folder) ? folder : "the project's folder";
		},
	);
	return [...by].map(([folder, those]) => (
		<li key={folder}>
			From the next step on {namesOf(those)} {those.length === 1 ? "works" : "work"} in {folder}. What{" "}
			{those.length === 1 ? "it" : "they"} changed so far stays where it is.
		</li>
	));
}

/** What ends as `agents` leave the grid; `archive`: their sessions are put away, which ends their runs too. */
export function LeaveEnds({
	agents,
	archive,
	after,
}: {
	readonly agents: readonly Agent[];
	readonly archive: boolean;
	/** Where those work that are kept, as `useFoldersAfter` knows it. */
	readonly after?: After | undefined;
}) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const { working, had, gave, daemons } = stakeOf({ data, statuses }, agents);
	const words = wordsFor(working);
	return (
		<>
			{working.length === 0 ? null : (
				<li>
					{firstOf(working.map(({ name }) => name))} {archive ? words.runEnds : words.runGoesOn}
				</li>
			)}
			{archive ? null : <Folders after={after} agents={agents} />}
			<Tasks gave={gave} had={had} />
			{daemons.map(({ id, name }) => (
				<li key={id}>The daemon “{name}” is deleted.</li>
			))}
		</>
	);
}

/** What becomes of the notes that stand in `sector` once that is closed. */
export function NotesEnd({ sector }: { readonly sector: string }) {
	const { data } = useKurowire();
	return data.pins.some((pin) => pin.sector === sector) ? (
		<li>Its notes go off the grid, and stay in the project.</li>
	) : null;
}
