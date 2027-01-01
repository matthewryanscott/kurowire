// What an agent knows of its grid: itself, whom it reaches, the sectors, the cells and the notes it sees.

import type { KindName, ThingId } from "@earendil-works/pi-roam/v1";
import {
	agentOf,
	type Board,
	cellOf,
	groupWith,
	joined,
	linkedAs,
	membersOf,
	pinJoined,
	reachOf,
	sectorOf,
} from "../board.ts";
import type { Agent, Desk, GlobalNote, NoteScope, Pin } from "../shapes.ts";
import { sure } from "../sure.ts";
import { VIEW_KIND } from "../view-card.ts";

/** The most letters of a note's name that are kept, and of a brief that others are told. */
const TITLE_MAX = 200;
const BRIEF_SHOWN = 240;

/** What Pi lets somebody open, by its id: of what kind each is, and what it is called now. */
export type Known = Readonly<
	Record<string, { readonly kind: KindName; readonly name: string; readonly ticks?: readonly string[] }>
>;

const knownAs = (known: Known | undefined, thing: string) => {
	const answer = known !== undefined && Object.hasOwn(known, thing) ? known[thing] : undefined;
	return answer?.kind === VIEW_KIND && !answer.ticks?.includes("read") ? undefined : answer;
};

/** The global notes `things` somebody may open: one that was deleted, or is hidden where they are, is none to them. */
export const globalsOf = (things: readonly ThingId[], known: Known): GlobalNote[] =>
	things.flatMap((thing) => {
		const as = knownAs(known, thing);
		return as === undefined ? [] : [{ thing, kind: as.kind, name: as.name }];
	});

/** The notes of a grid as they are now: which of them are global (`globals`), and what each is called. */
export const pinsOf = (pins: readonly Pin[], globals: readonly ThingId[], known?: Known): Pin[] =>
	pins.map((pin) => {
		// Global when it was taken off, and no longer when it was put back.
		const own: NoteScope = pin.scope === "global" ? "grid" : pin.scope;
		const scope = globals.includes(pin.thing) ? "global" : own;
		const fallback = known !== undefined && pin.kind === VIEW_KIND ? "View unavailable" : pin.name;
		const name = (knownAs(known, pin.thing)?.name || fallback).slice(0, TITLE_MAX);
		return scope === pin.scope && name === pin.name ? pin : { ...pin, scope, name };
	});

/** Who sees `pin`, as `pinsOf` has it: in a group whoever that says, but for a global one. */
export const scopeIn = (board: Pick<Board, "groups">, { id, scope }: Pick<Pin, "id" | "scope">): NoteScope =>
	scope === "global" ? scope : (groupWith(board, id)?.scope ?? scope);

/** Who is linked to note `pin`, by name, but `but`: agents, and cells as one. */
const readersOf = (board: Board, note: string, but: string): string[] => {
	const pin = linkedAs(board, note);
	return board.links.flatMap(({ a, b }) => {
		if (a !== pin && b !== pin) {
			return [];
		}
		const other = a === pin ? b : a;
		if (other === but) {
			return [];
		}
		const name = agentOf(board, other)?.name ?? cellOf(board, other)?.name;
		return name === undefined ? [] : [name];
	});
};

/**
 * What agent `id` knows of the grid; `null`: it isn't on it. `globals`: the notes the agents of every grid see;
 * `known`: what the agent may open, all of it when left out.
 */
export function deskOf(board: Board, id: string, globals: readonly ThingId[] = [], known?: Known): Desk | null {
	const me = agentOf(board, id);
	if (me === undefined) {
		return null;
	}
	const sector = sectorOf(board, me.sector) ?? sure(board.sectors[0]);
	const notes = notesFor(board, me, globals, known);
	const sectorName = (of: string) => sectorOf(board, of)?.name ?? "";
	return {
		me: {
			id: me.id,
			name: me.name,
			role: me.role,
			brief: me.brief,
			operator: me.operator,
			cell: cellOf(board, me.cell)?.name ?? "",
			reported:
				board.sectors.find(({ report }) => report?.by === me.name && report.over !== true)?.report?.at ??
				(me.plan === undefined || me.plan.over === true ? null : me.plan.at),
		},
		sector: { id: sector.id, name: sector.name, kind: sector.kind, branch: sector.branch, folder: sector.workdir },
		peers: reachOf(board, id).map((peer) => ({
			id: peer.id,
			name: peer.name,
			role: peer.role,
			brief: peer.brief.slice(0, BRIEF_SHOWN),
			operator: peer.operator,
			sector: sectorName(peer.sector),
			cell: cellOf(board, peer.cell)?.name ?? "",
			linked: joined(board, id, peer.id),
		})),
		sectors: board.sectors.map((each) => ({
			id: each.id,
			name: each.name,
			kind: each.kind,
			branch: each.branch,
			state: each.state,
			// Who said it, and that it was said: what goes on there now isn't known here.
			report: each.report === null ? "" : `${each.report.by} last said ${each.report.state}: ${each.report.text}`,
		})),
		notes,
		groups: board.groups
			.filter((group) => notes.some(({ id: note }) => group.notes.includes(note)))
			.map(({ id: of, name, scope, tint, sector: at }) => ({
				...{ id: of, name, scope, sector: sectorName(at) },
				...(tint === undefined ? {} : { tint }),
			})),
		cells: cellsFor(board, me),
		// Put there where they are known (`server/state.ts`).
		roles: [],
		// Put there where it is known (`server/state.ts`).
		ownWords: "",
		// The same.
		asks: [],
		may: {
			...mayOf(board.settings),
			atMost: board.settings.maxAgents,
			agents: board.agents.length,
		},
		frozen: board.settings.frozen,
	};
}

/** What a person lets agents do by themselves. */
export const mayOf = (settings: Board["settings"]): Pick<Desk["may"], "spawn" | "merge" | "push" | "globals"> => ({
	spawn: settings.operatorsSpawn,
	merge: settings.operatorsMerge,
	push: settings.agentsPush,
	globals: settings.agentsEditGlobals,
});

/** The notes `me` sees on this grid, and the global ones that aren't on it. */
function notesFor(board: Board, me: Agent, globals: readonly ThingId[], known: Known | undefined): Desk["notes"] {
	const here = pinsOf(board.pins, globals, known)
		.filter((pin) => pin.kind !== VIEW_KIND && (known === undefined || knownAs(known, pin.thing) !== undefined))
		.map((pin) => ({ ...pin, scope: scopeIn(board, pin) }))
		.map((pin) => ({ pin, linked: pinJoined(board, pin.id, me.id) }))
		.filter(({ pin, linked }) => me.operator || linked || pin.scope !== "linked")
		.map(({ pin: { id, thing, name, kind, scope, tint }, linked }) => ({
			id,
			thing,
			name,
			kind: kind as string,
			scope,
			linked,
			knownTo: me.operator && scope === "linked" ? readersOf(board, id, me.id) : [],
			group: groupWith(board, id)?.name ?? "",
			...(tint === undefined ? {} : { tint }),
		}));
	const elsewhere = globalsOf(globals, known ?? {})
		.filter(({ thing, kind }) => kind !== VIEW_KIND && !board.pins.some((pin) => pin.thing === thing))
		.map(({ thing, name, kind }) => ({
			id: "",
			thing,
			name,
			kind: kind as string,
			scope: "global" as const,
			linked: false,
			knownTo: [],
			group: "",
		}));
	return [...here, ...elsewhere];
}

/** Its own cell and those it reaches; for an operator, every one. */
function cellsFor(board: Board, me: Agent): Desk["cells"] {
	return board.cells.flatMap(({ id, name, goal, spawner }) => {
		const members = membersOf(board, id);
		if (!me.operator && me.cell !== id && !members.some((agent) => joined(board, me.id, agent.id))) {
			return [];
		}
		return [
			{
				id,
				name,
				goal,
				agents: members.map((agent) => agent.name),
				mine: me.cell === id,
				lead: agentOf(board, spawner ?? "")?.name ?? "",
			},
		];
	});
}
