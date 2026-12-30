// The grid: the sectors at its side, the shown sector's cards on an endless stage, the controls floating over it. What it
// is made of is in `grid/`: what is there (`scene.ts`), what the pointer and the keys do with it, and what is drawn.

import { Tooltip } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type ThingViewProps, useHost } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Activity } from "./activity.tsx";
import type { GridKind } from "./contract.ts";
import controls from "./controls/controls.module.css";
import { Dock } from "./controls/dock.tsx";
import { SectorBar } from "./controls/sector-bar.tsx";
import { TopControls } from "./controls/top.tsx";
import { ZoomControls } from "./controls/zoom.tsx";
import { Dialogs } from "./dialogs.tsx";
import { handsOf, write } from "./grid/acts.ts";
import { useArranged } from "./grid/arranged.ts";
import { useLeftAlone } from "./grid/awake.ts";
import { useAwaitedCaret } from "./grid/caret.ts";
import { CodeColors } from "./grid/code-colors.tsx";
import { useContexts } from "./grid/contexts.ts";
import { intentHandlers, useKeptFocus } from "./grid/focus.ts";
import { useGit } from "./grid/git.ts";
import { useGuided } from "./grid/guided.ts";
import { useGridKeys } from "./grid/keys.ts";
import { LargeCard } from "./grid/large.tsx";
import { useLibrary } from "./grid/library.ts";
import { useScene } from "./grid/scene.ts";
import { useCrews, useShown } from "./grid/shown.ts";
import { useEdges, useFollowing, useSectorView } from "./grid/stage.ts";
import { Stage } from "./grid/stage.tsx";
import { useAsked, useChosen, useGridState } from "./grid/state.ts";
import { Toasts } from "./grid/toasts.tsx";
import { Watches } from "./grid/watch.tsx";
import { useFollowed, useLostField, useWritten } from "./grid/written.ts";
import styles from "./kurowire.module.css";
import { type Data, KurowireContext, StillContext } from "./kurowire.ts";
import { usePresses } from "./press.ts";
import { Rail } from "./rail.tsx";
import { useRoles } from "./roles/held.ts";
import { useRunBook } from "./runs/book.ts";
import { CORE } from "./shapes.ts";
import { Welcome } from "./welcome.tsx";
export const GRID_READ = [
	"agents",
	"pins",
	"groups",
	"cells",
	"sectors",
	"links",
	"daemons",
	"settings",
	"tasks",
	"traffic",
	"questions",
	"runs",
	"arranged",
	"homes",
] as const;

export function GridScreen({ workspace, thing: grid, held }: ThingViewProps<typeof GridKind, typeof GRID_READ>) {
	const data: Data = held.data;
	// Looked at only as something is pressed or asked: Pi takes what isn't read here for left over.
	void data.homes;
	void data.questions;
	const { edit, read } = held.can;
	const mayEdit = edit !== undefined;
	const host = useHost();
	const { set, marks, dialog, focused, kept, hinting, picked, selected, tool, ...state } = useGridState(grid);
	const sector = data.sectors.some(({ id }) => id === state.sector) ? state.sector : CORE;
	const { crews, away, hinted } = useCrews(data, hinting);
	const scene = useScene({ data, edit, host, grid, workspace, sector, selected, picked, crews, tool }, set);
	const { written, off } = useWritten(data, scene);
	/** What is drawn whatever becomes of it: one writes in it. */
	const holds = written ?? kept;
	const { cards, cellViews, groupViews, drawn, aside } = useShown(data, sector, { away, kept: holds, off });
	// Before the paint: a card is never drawn where the grid no longer has it.
	useLayoutEffect(() => scene.boxes.base(drawn, aside), [scene, drawn, aside]);

	const git = useGit(read, scene, data);
	const book = useRunBook(read, data.runs);
	const [hands] = useState(() => handsOf(scene, git.look));
	const { acts, isBusy, showNext, steps, view } = hands;
	const { kurowire, still } = useContexts(
		{ workspace, grid, data, mayEdit },
		{ sector, selected, crews, hinted, away, kept: holds },
		scene,
		{ acts, git: git.states, book },
	);
	const roles = useRoles(workspace);
	const library = useLibrary(roles);
	const [send] = useState(() => (ids: readonly SessionId[], text: string) => write(scene, ids, text));

	const agentIds = useMemo(() => data.agents.map(({ id }) => id), [data.agents]);
	const [activity, setActivity] = useState(false);
	const onActivity = () => setActivity(!activity);
	const any = drawn.length > 0;
	const root = useRef<HTMLDivElement>(null);
	const may = mayEdit && dialog === undefined;
	useAsked(grid, data, scene, view);
	useChosen(grid, selected, scene);
	useEdges(root, scene);
	useSectorView(grid, sector, any, { scene, open: view.open, isBusy });
	usePresses();
	useKeptFocus(root, scene);
	useAwaitedCaret();
	useLeftAlone(scene);
	useFollowed(written, data, scene, { view, focused });
	useLostField();
	useArranged(grid, data, scene, steps);
	useGuided(read, scene, { view, isBusy, sector, focused, kept });
	useGridKeys(scene, hands, { data, may, dialog, focused, picked, selected, sector, tool, drawn, onActivity });
	const follow = useFollowing(scene, drawn.length, acts.fit);

	return (
		<KurowireContext.Provider value={kurowire}>
			<Tooltip.Provider delay={450}>
				<div
					className={styles.kurowire}
					data-kurowire={grid}
					data-kurowire-look=""
					ref={root}
					{...intentHandlers(scene)}
				>
					<Watches ids={agentIds} scene={scene} workspace={workspace} />
					<CodeColors />
					<Rail marks={marks} />
					<div className={styles.middle}>
						<Stage
							cards={cards}
							cells={cellViews}
							groups={groupViews}
							hands={hands}
							marks={marks}
							off={off?.id}
							picked={picked}
							scene={scene}
							still={still}
							tool={tool}
						/>
						<div className={controls.over} data-kurowire-over="">
							<div className={controls.bars}>
								<SectorBar />
								<TopControls activity={activity} onActivity={onActivity} onNext={showNext} />
							</div>
							{any ? null : <Welcome onFollow={follow} protocols={library.protocols} write={send} />}
						</div>
						<Dock
							canLink={selected.size > 1}
							daemons={data.daemons.filter((daemon) => daemon.on).length}
							onLink={() => steps.linkAll([...selected])}
							onTool={set.setTool}
							roles={roles}
							tool={tool}
						/>
						{any ? <ZoomControls onFit={() => view.showAll()} onTidy={() => void hands.layout.tidy()} /> : null}
						<Toasts history={scene.history} onUndo={(step) => void steps.undo(step)} store={scene.toasts} />
						<LargeCard id={focused} off={off} onClose={() => set.setFocused(undefined)} />
					</div>
					{activity ? <Activity onClose={onActivity} /> : null}
					{dialog === undefined ? null : (
						<StillContext.Provider value={still}>
							<Dialogs
								at={focused}
								dialog={dialog}
								library={library}
								onClose={() => set.setDialog(undefined)}
								roles={roles}
								write={send}
							/>
						</StillContext.Provider>
					)}
				</div>
			</Tooltip.Provider>
		</KurowireContext.Provider>
	);
}
