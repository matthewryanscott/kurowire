// How this person sees the grids on this device.

import { useAllCollapsed } from "../collapsed.ts";
import dialogs from "../dialogs/dialogs.module.css";
import { Toggle } from "../dialogs/frame.tsx";
import { useKurowire } from "../kurowire.ts";
import { setNeon, setNeonAll, useNeon, useNeonAll } from "../look.ts";

export function LookSection() {
	const { acts } = useKurowire();
	const collapsed = useAllCollapsed();
	const neon = useNeon();
	const isAll = useNeonAll();
	return (
		<section className={dialogs.settings}>
			<Toggle
				checked={neon}
				hint="A dark grid with uplinks that glow."
				label="Neon theme"
				name="neon"
				onChange={setNeon}
			/>
			<Toggle
				checked={isAll}
				disabled={!neon}
				hint={`Sidebar, inbox and settings too. Only for you, on this device.${neon ? "" : " It needs the neon theme, which is off."}`}
				label="Neon for all of Pi"
				name="neon-all"
				onChange={setNeonAll}
			/>
			<Toggle
				checked={collapsed}
				hint="Cards say how their agents do instead of showing the conversation. Any card still opens by itself (C)."
				label="Collapse every agent"
				name="collapsed"
				onChange={acts.collapseAll}
			/>
		</section>
	);
}
