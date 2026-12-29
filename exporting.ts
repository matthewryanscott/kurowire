// Notes as files: what each is called on a disk, a group being a folder. Pure.

import type { ThingId } from "@earendil-works/pi-roam/v1";
import { freeName } from "./board/names.ts";
import type { Group, Pin } from "./shapes.ts";

const DOCUMENT = "pi.markdown-documents.document";
/** What no file on any system is called, and how many letters are kept: some systems count bytes, up to 255. */
const NOT_IN_NAMES = /[\\/:*?"<>|\p{Cc}]+/gu;
const ENDS = /^[\s.]+|[\s.]+$/gu;
const NAME_MOST = 80;
/** Names Windows keeps for itself. */
const KEPT = /^(?:con|prn|aux|nul|com\d|lpt\d)$/iu;

/** `name` as a file or a folder can have it. */
export function fileName(name: string): string {
	const plain = [...name.replace(NOT_IN_NAMES, " ").replace(/\s+/gu, " ").replace(ENDS, "")]
		.slice(0, NAME_MOST)
		.join("");
	return plain.trim() === "" || KEPT.test(plain) ? `Note ${plain}`.trim() : plain.trim();
}

export interface NoteFile {
	readonly thing: ThingId;
	/** The folder of its group; `""`: none. */
	readonly folder: string;
	readonly name: string;
}

/** The files that notes and groups `ids` become, no two by one name in a folder; and what isn't Markdown and is left out. */
export function filesOf(
	{ pins, groups }: { readonly pins: readonly Pin[]; readonly groups: readonly Group[] },
	ids: readonly string[],
): { readonly files: readonly NoteFile[]; readonly left: readonly Pin[] } {
	const chosen = groups.filter(({ id }) => ids.includes(id));
	const inGroups = new Set(chosen.flatMap(({ notes }) => notes));
	const files: NoteFile[] = [];
	const left: Pin[] = [];
	const add = (those: readonly Pin[], folder: string) => {
		const taken: string[] = [];
		for (const pin of those) {
			if (pin.kind !== DOCUMENT) {
				left.push(pin);
				continue;
			}
			const name = freeName(taken, fileName(pin.name));
			taken.push(name);
			files.push({ thing: pin.thing, folder, name: `${name}.md` });
		}
	};
	add(
		pins.filter(({ id }) => ids.includes(id) && !inGroups.has(id)),
		"",
	);
	const folders: string[] = [];
	for (const group of chosen) {
		const folder = freeName(folders, fileName(group.name));
		folders.push(folder);
		add(
			group.notes.flatMap((id) => pins.find((pin) => pin.id === id) ?? []),
			folder,
		);
	}
	return { files, left };
}

/** `name` in folder `at`, as the machine writes it that has the folder. */
export const inFolder = (at: string, name: string): string => {
	const by = at.includes("/") ? "/" : "\\";
	return name === "" ? at : `${at.endsWith(by) ? at.slice(0, -1) : at}${by}${name}`;
};
