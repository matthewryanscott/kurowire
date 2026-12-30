// What whoever shows a conversation puts right above the box one writes in, alive or still: a phone has the way to the next
// agent there.

import { createContext, type ReactNode, useContext } from "react";

const Above = createContext<ReactNode>(null);
export const AboveBoxProvider = Above.Provider;
export const AboveBox = (): ReactNode => useContext(Above);

/** Leaves it out of `children` unless `isThere`: a conversation that is only passed by says nothing there. */
export const AboveBoxOnly = ({ isThere, children }: { readonly isThere: boolean; readonly children: ReactNode }) => {
	const above = useContext(Above);
	return <Above.Provider value={isThere ? above : null}>{children}</Above.Provider>;
};
