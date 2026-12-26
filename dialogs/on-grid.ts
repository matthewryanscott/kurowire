// Which grid a session is on, as the server knows it: the page itself knows only of the grids it has shown.

import { BACKGROUND_CONTEXT, type SessionId } from "@earendil-works/pi-roam/v1";
import { useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { Whereabouts } from "../contract.ts";

/** What a grid is called and where it is; `""`: the person may not see it. */
interface Found {
	readonly grid: string;
	readonly place: string;
}

/** The most that are asked about at a time. */
const MOST = 500;

/** The grid each of `sessions` is on, `undefined`: none. One nobody told of yet isn't in it. */
export function useOnGrid(sessions: readonly string[]): ReadonlyMap<string, Found | undefined> {
	const host = useHost();
	const [told, setTold] = useState<ReadonlyMap<string, Found | undefined>>(new Map());
	const asked = sessions
		.filter((session) => !told.has(session))
		.slice(0, MOST)
		.join(" ");
	useEffect(() => {
		if (asked === "") {
			return;
		}
		let over = false;
		const ids = asked.split(" ") as SessionId[];
		void host
			.root(async (ctx) => (await ctx.get(Whereabouts, {})).of({ sessions: ids }, ctx), BACKGROUND_CONTEXT)
			// The server is asked again as one is put on: then it says why not.
			.catch(() => [])
			.then((found) => {
				if (!over) {
					const ofEach = ids.map((id) => [id, found.find(({ session }) => session === id)] as const);
					setTold((before) => new Map([...before, ...ofEach]));
				}
			});
		return () => {
			over = true;
		};
	}, [asked, host]);
	return told;
}
