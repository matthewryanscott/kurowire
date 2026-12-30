// What one began to write in a sheet is still there as one opens it again. A finger closes one sooner than one means to, and
// to ask each time would be in the way. It is kept until it is sent, or the page is loaded anew.

import { createContext, type ReactNode, useContext, useState } from "react";
import { useKurowire } from "../kurowire.ts";
import { usePhone } from "../phone/form.ts";

/** What each form of each grid has, by the names of its fields. */
const written = new Map<string, Map<string, unknown>>();
const KeptContext = createContext<Map<string, unknown> | undefined>(undefined);

/** Keeps what is written in `children`, which is form `of`. A desk's windows go only as one says so: nothing is kept there. */
export function Keeps({ of, children }: { readonly of: string; readonly children: ReactNode }) {
	const { grid } = useKurowire();
	const isPhone = usePhone();
	const key = `${grid} ${of}`;
	const [kept] = useState(() => {
		const its = written.get(key) ?? new Map<string, unknown>();
		written.set(key, its);
		return its;
	});
	return <KeptContext.Provider value={isPhone ? kept : undefined}>{children}</KeptContext.Provider>;
}

/** As `useState`, for a field called `name`. */
export function useKept<T>(name: string, start: () => T): readonly [value: T, set: (next: T) => void] {
	const kept = useContext(KeptContext);
	// Whatever is there by this name was set below, by the same field.
	const [value, setValue] = useState(() => (kept?.has(name) ? (kept.get(name) as T) : start()));
	const set = (next: T) => {
		kept?.set(name, next);
		setValue(next);
	};
	return [value, set];
}

/** Forgets all of the form: it was sent. */
export function useForget(): () => void {
	const kept = useContext(KeptContext);
	return () => kept?.clear();
}
