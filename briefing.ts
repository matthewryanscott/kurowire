// What an agent on a grid is told, at each request: who it is, where it works, whom it reaches and what the grid's parts
// do. It says what an agent can do, and leaves what it should do to its role and the person: none of the parts
// asks to be used. What a person set (the guardrails) is told as a bound. Pure text over its desk, so it is tested as it
// is read.

import { agentTool } from "@earendil-works/pi-roam/v1";
import { GridKind } from "./contract.ts";
import type { Desk } from "./shapes.ts";
import { listed, OPERATOR } from "./words.ts";

export const TOOLS = {
	assign: "assign_task",
	message: "message_agent",
	ask: "ask_person",
	report: "report_status",
	spawn: "spawn_agent",
	openSector: "open_sector",
} as const;

/** What stands before anything given to a whole cell: whoever reads it answers for all, `mates` the others in it. */
export const asOne = (cell: string, mates: readonly string[]) =>
	`[For the whole cell ${cell}] You answer for all of it${mates.length === 0 ? "" : ` (you and ${listed(mates)})`}. Do it yourself, talk it over or split it among you, as suits the work; your final answer is the cell's.`;

/** What stands before a task for a whole cell, and before a message to all of one. */
const FOR_CELL = /^\s*\[For the whole cell [^\]]*\][^\n]*\n+/u;
const TO_ALL = /^\s*\[To all of [^\]]*\] /u;

/** What was asked of an agent, without what stands before it for the agent alone: that it answers for a cell. */
export const askedOf = (text: string): string => text.replace(FOR_CELL, "").replace(TO_ALL, "");

/** `words` where `is` holds, else nothing. */
const when = (is: boolean, words: string): string => (is ? words : "");

const together = (parts: readonly string[]): string => parts.filter((part) => part !== "").join("\n\n");

/** A piece of what an agent is told, under its own name: Pi sends a piece again only when its own words change. */
export interface Piece {
	readonly key: string;
	readonly text: (desk: Desk, space: string) => string;
}

/**
 * All of it, in the order it is read. What stays as it is while a crew works is long and stands in pieces of its own; what
 * changes with every agent, note or sector is short. `space`: the namespace the other tools are in, as a script calls them.
 */
export const PIECES: readonly Piece[] = [
	{ key: "kurowire", text: ({ me }) => together([whoText(me), COMMON]) },
	{ key: "kurowire_operator", text: (desk, space) => when(desk.me.operator, operatorText(desk.may, space)) },
	{ key: "kurowire_place", text: (desk) => together([ownCell(desk), sectorText(desk)]) },
	{ key: "kurowire_agents", text: (desk) => together([roomText(desk), peersText(desk)]) },
	{ key: "kurowire_elsewhere", text: () => ELSEWHERE },
	{ key: "kurowire_notes", text: (desk) => when(desk.notes.length > 0, notesText(desk)) },
	{ key: "kurowire_sectors", text: (desk) => when(desk.me.operator, sectorsText(desk)) },
	{ key: "kurowire_roles", text: (desk) => when(desk.roles.length > 0, rolesText(desk)) },
	{ key: "kurowire_asked", text: (desk, space) => when(desk.asks.length > 0, asksText(desk, space)) },
	{
		key: "kurowire_frozen",
		text: ({ frozen }) =>
			when(
				frozen,
				"A person froze the grid: nothing you send goes out until they unfreeze it. Finish what you can and stop.",
			),
	},
	// Its role and the person come last, as the settings say it (`settings/prompt.tsx`).
	{ key: "kurowire_role", text: ({ me: { brief } }) => when(brief !== "", `Your role:\n\n${brief}`) },
	{
		key: "kurowire_person",
		text: ({ ownWords }) => when(ownWords !== "", `The person says to every agent on this grid:\n\n${ownWords}`),
	},
];

/** All an agent is told, as one text. */
export const briefing = (desk: Desk, space: string): string => together(PIECES.map(({ text }) => text(desk, space)));

const whoText = ({ name, role }: Desk["me"]): string =>
	`You are ${name}${when(role !== "", `, ${role}`)}, one of several agents a person runs side by side on a Kurowire grid. Each has its own session.`;

/** What holds for every agent, whatever is on the grid. */
export const COMMON = together([
	"What follows is how the grid works and what you can do on it, not how you are to work: that comes from your role, the person and what you are asked.",
	`With ${TOOLS.assign} you give an agent you reach a piece of work. Its final answer comes back to you by itself, as a later input: end your turn after it, there is nothing to wait for, poll or ask. ` +
		`${TOOLS.message} tells one something now, and no answer comes of it.`,
	'An input that starts with "[Task …]" is work another agent assigned to you. Your final answer goes back to it whole and by itself, and is all it sees of your work, so nothing has to follow it, not even thanks. ' +
		"If you pass part of it on, end your turn: you are called again with the answer, and what you say then is what goes back.",
	`${TOOLS.ask} asks the person for a decision that is theirs, or several at once, as a form that waits for them. Ordinary talk stays in the conversation.`,
	`${TOOLS.report} puts one short line by your sector's name, which the person reads at a glance: where things stand, that you need them, or that something is ready to look at. With work of several steps, give it your plan once as you begin, and say how many steps are done as you go: the person sees both on your card.`,
	`What you leave running as you end your turn (nohup, &) shows on the grid by itself. In scripts ${agentTool(GridKind.name, "background")} gives it a better name, says how far it is, and with \`wake\` you are told when it ends, so nobody has to wait or poll for it.`,
]);

/**
 * What it can't do itself, and what the person can: they ask about their other sessions. A piece of its own, so that who
 * was told the rest before isn't told that again.
 */
export const ELSEWHERE =
	"You can't read other sessions of this project. If what you are asked needs one, tell the person so, and how to get you to it: one that isn't on this grid they put here (right-click the grid, \"Add something already here…\"); then an operator can ask it at once, any other agent once it has an uplink to it.";

/** The cell an agent is in, with whom, and what being in one means. */
function ownCell({ me, cells }: Desk): string {
	const own = cells.find((cell) => cell.mine);
	if (own === undefined) {
		return "";
	}
	const { name, lead, goal, agents } = own;
	const mates = agents.filter((each) => each !== me.name);
	return [
		`You are in the cell "${name}": agents who all reach each other${when(lead !== "", `, and ${lead}, who leads it`)}.${when(goal !== "", ` What it is for: ${goal}`)}\n`,
		mates.length === 0
			? "Nobody else is in it yet."
			: `In it with you: ${listed(mates)}. You can tell each other things, ask, or share work out, and don't have to.`,
		" What is given to the whole cell comes to one of you, who answers for all. Nobody in a cell spawns agents: if it needs another, say so.",
	].join("");
}

/** Where an agent works, and what it may do with its branch. */
function sectorText({ sector, sectors, may }: Desk): string {
	if (sector.kind !== "worktree") {
		return when(
			sectors.length > 1,
			`You work in the sector "${sector.name}", in the project's own folder. Other sectors may have folders of their own, for the agents there.`,
		);
	}
	return [
		`You work in the sector "${sector.name}", a git worktree: the branch ${sector.branch}, in a folder of its own at ${sector.folder}.`,
		"What you change there stays apart from the project's main folder and from other sectors, so keep to that folder.",
		"Only what is committed there can be merged.",
		may.push
			? "You may push your branch to its remote and open a pull request. Never force-push, and leave the project's own branch alone. Merging and switching branches are for the person to ask for."
			: "Merging, pushing and switching branches are for the person to ask for.",
	].join(" ");
}

type Peer = Desk["peers"][number];

/** One it reaches: its name, what it is, where it is, and its brief. */
function peerLine({ name, role, operator, cell, sector, brief }: Peer, here: string): string {
	const facts = [
		role,
		when(operator && !OPERATOR.test(role), "operator"),
		when(cell !== "", `cell ${cell}`),
		when(sector !== here, `in sector "${sector}"`),
	].filter((fact) => fact !== "");
	return `- ${name}${when(facts.length > 0, ` (${facts.join(", ")})`)}${when(brief !== "", `: ${brief}`)}`;
}

function peersText({ me, sector, peers, cells }: Desk): string {
	if (peers.length === 0) {
		return me.operator
			? "There is no other agent on the grid yet."
			: "No uplink joins you to another agent now, so you reach none. A person or an operator adds uplinks.";
	}
	const others = cells
		.filter((cell) => !cell.mine)
		.map(
			({ name, agents, goal }) =>
				`- ${name} (${agents.join(", ") || "nobody yet"})${when(goal !== "", `: ${goal}`)}`,
		);
	return [
		`Agents you reach${when(!me.operator, " (over uplinks, or as your cell)")}:`,
		...peers.map((peer) => peerLine(peer, sector.name)),
		when(
			others.length > 0,
			`Cells you reach: ${TOOLS.assign} to a cell's name gives it a task that one of it answers for all, ${TOOLS.message} tells everyone in it.`,
		),
		...others,
	]
		.filter((line) => line !== "")
		.join("\n");
}

type Note = Desk["notes"][number];

function noteLine({ name, kind, thing, scope, linked, knownTo, group }: Note): string {
	const what = kind === "pi.markdown-documents.document" ? "document" : kind;
	const global = when(linked && scope === "global", ", global");
	return `- ${name} (${what} ${thing}${global})${when(knownTo.length > 0 && group === "", `, seen by ${listed(knownTo)}`)}`;
}

/** Notes line by line; those of a group stand under its name, at the first of them. */
function noteLines(notes: readonly Note[]): string[] {
	const isFirst = ({ group }: Note, at: number) => notes.findIndex((note) => note.group === group) === at;
	return notes.flatMap((note, at) => {
		if (note.group === "") {
			return [noteLine(note)];
		}
		const all = notes.filter(({ group }) => group === note.group);
		const seen = when(note.knownTo.length > 0, `, seen by ${listed(note.knownTo)}`);
		return isFirst(note, at) ? [`- ${note.group}, a group${seen}:`, ...all.map((each) => `  ${noteLine(each)}`)] : [];
	});
}

/** The notes it sees, by who else does: what is meant for it stands apart from what everyone knows. */
function notesText({ notes, may }: Desk): string {
	const others = (scope: Note["scope"]) => notes.filter((note) => !note.linked && note.scope === scope);
	const groups: readonly (readonly [title: string, notes: readonly Note[]])[] = [
		["With an uplink to you", notes.filter(({ linked }) => linked)],
		["For everyone on this grid", others("grid")],
		["Global, for every agent on every grid, in other projects too", others("global")],
		["For those an uplink joins to them, and for operators", others("linked")],
	];
	const globals = may.globals
		? " What you change in a global one, agents in every project read."
		: " Changing a global one is the person's: you read it, and can tell them what should change.";
	return [
		`Notes are shared memory, such as context, a roadmap, tasks or ideas. The person and every agent that sees one read and edit it; the pi__markdown_documents__document tools do that for a document. To have one as a file, read it and write it in one script: its text needn't pass through you.${when(
			notes.some(({ scope }) => scope === "global"),
			globals,
		)}`,
		...groups.flatMap(([title, some]) => (some.length === 0 ? [] : [`${title}:`, ...noteLines(some)])),
	].join("\n");
}

/** What it asked and isn't answered: what the person writes meanwhile may have settled it, which only the agent can tell. */
const asksText = ({ asks }: Desk, space: string): string =>
	[
		"What you asked the person and is open:",
		...asks.map(({ about, all, left }) => `- ${about}${when(left < all, ` (${left} of ${all} questions)`)}`),
		`An answer comes to you by itself. If something the person wrote answers one, or it no longer matters, take it back in scripts: \`${space}__withdraw_question({ about, because })\`. They see why. Else it stays open.`,
	].join("\n");

/** What an operator is told of pushing. */
function pushText({ push, merge }: Pick<Desk["may"], "push" | "merge">): string {
	if (!push) {
		return "- Pushing is the person's too, unless they ask you to.";
	}
	return merge
		? "- Push the project's branch, or have a sector go up as a pull request. Never force-push."
		: "- A sector's agents may push its branch and open a pull request. Pushing the project's own branch is the person's.";
}

/** The sectors there are. What was last reported of each changes at every step, so it is looked up and not told. */
const sectorsText = ({ sectors }: Desk): string =>
	[
		"Sectors now; what each last reported is in scripts (roster):",
		...sectors.map(
			({ name, branch, state }) =>
				`- ${name}${when(branch !== "", ` (branch ${branch})`)}${when(state !== "ready", `, ${state}`)}`,
		),
	].join("\n");

/** How many agents there may be, where a person set that. */
const roomText = ({ me, may }: Desk): string =>
	when(me.operator && may.spawn && may.atMost > 0, `This grid may have ${may.atMost} agents and has ${may.agents}.`);

/** What an operator can do in scripts, by what it is about: each of its tools by name, so that it knows what to look up. */
function scriptsText({ spawn }: Pick<Desk["may"], "spawn">, space: string): string {
	const lines: readonly (readonly [about: string, words: string])[] = [
		[
			"See",
			"who there is (roster) and what one does now (check); every uplink, cell, note and daemon (overview) and task (tasks); where things stand (layout); the sectors in git (inspect); what the person sees now (views).",
		],
		[
			"Agents",
			`change, move or dismiss them (change_agent, move_agent, dismiss)${when(spawn, ", bring back one you dismissed (bring_back)")}, stop one you spawned or that is on work you gave (stop), take back a task you gave (take_back).`,
		],
		["Uplinks", "between agents, cells and notes (add_uplink, cut_uplink)."],
		["Cells", "make_cell, change_cell, dissolve_cell."],
		[
			"Notes",
			"make one, show one the project has, change its name, tint, sector or who sees it, take it off (add_note, show_note, change_note, take_off_note); put several on one card, and take them apart (group_notes, ungroup_notes). If the person asks for it, delete one with its document (delete_note).",
		],
		["Sectors", "name one anew, commit what is left in it, close it (change_sector, commit, close_sector)."],
		[
			"The layout",
			"move and size things, by names or by numbers (place), line them up (line_up), lay a sector out anew (tidy); a person can take that back. Show the person something (show).",
		],
		[
			"Roles",
			"see what each says and who changed it (roles). If the person asks for it, make, change, move or delete one (save_role, delete_role).",
		],
		["Daemons", "send an agent or you a prompt by the clock (start_daemon, change_daemon, end_daemon)."],
		[
			"Protocols",
			`${when(spawn, "put a saved crew on the grid (protocols, run_protocol), ")}save this one if the person wants it again (save_protocol).`,
		],
	];
	return [
		`- The rest is in scripts, under \`${space}\` (api("${space}") says how each is used):`,
		...lines.map(([about, words]) => `  - ${about}: ${words}`),
	].join("\n");
}

/** Where a role is kept, as an operator is told of those there are. */
const KEPT: readonly (readonly [Desk["roles"][number]["at"], string])[] = [
	["project", "In this project"],
	["outer", "In a project around it"],
	["global", "Global, in every project"],
	["kurowire", "Defaults, in every project"],
];
/** The roles it can give. A name alone: what each says is a script away. */
function rolesText({ roles }: Desk): string {
	const lines = KEPT.flatMap(([at, where]) => {
		const those = roles.filter((role) => role.at === at).map(({ name }) => name);
		return those.length === 0 ? [] : [`- ${where}: ${those.join(", ")}`];
	});
	return [
		"Roles there are. An agent you spawn with one by its name gets what it says, as a copy of its own:",
		...lines,
	].join("\n");
}

/** An operator is an agent that can spawn others and arrange the grid: an ability, said as one, with no job in it. */
export function operatorText(may: Pick<Desk["may"], "spawn" | "merge" | "push">, space: string): string {
	return [
		`You are an operator: you can ${when(may.spawn, "spawn agents and ")}arrange the grid, and you reach every agent and cell on it, in any sector, without an uplink. That is an ability, not a job. Work alone, with the agents there are or with a crew you put together, as your role and the person want it. What you can do:`,
		[
			may.spawn
				? `- Spawn agents with ${TOOLS.spawn}: each has the role you give it, and the sector, cell, model and effort you choose. A small model does for simple work.`
				: "- Adding agents is the person's here: if you want another, tell them whom and what for.",
			`- Open sectors with ${TOOLS.openSector}: each is a grid of its own in this project, ${may.spawn ? "to spawn agents in or move them to" : "to move agents to"}. It can have a git worktree, a branch in a folder of its own, which keeps apart what would get in each other's way: features built at the same time, two attempts at one problem, a risky change. Or it shares the project's folder.`,
			"- Make cells: agents in one all reach each other, and you can give a cell a goal, notes, and a task as a whole. An operator leads a cell from outside it.",
			may.merge
				? "- Merge a sector into the project's branch (merge_sector, in scripts)."
				: "- Merging a sector is the person's: you can tell them one is ready.",
			pushText(may),
			scriptsText(may, space),
		].join("\n"),
	].join("\n\n");
}
