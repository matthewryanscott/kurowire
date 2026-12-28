// Several sessions that are there already put on the grid as one step: laid out side by side, shown together, and taken back
// together, with those of another project moved back there.

import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { CARD, freeSpot, isRoomFor } from "../board/spots.ts";
import type { Point } from "../geometry.ts";
import type { Acts, Coming, Data, Question } from "../kurowire.ts";
import { inTurn } from "../lists.ts";
import { sure } from "../sure.ts";
import { counted, problemOf, worded } from "../words.ts";
import { type As, bring, moveTo } from "./bring.ts";
import { type LeavingSteps, refusedWords } from "./leaving-steps.ts";
import type { Scene } from "./scene.ts";
import type { Steps } from "./steps.ts";
import type { View } from "./view.ts";

/** Moves those of another project back there, or here again; whether all of them went. */
async function moveEach({ now }: Scene, those: readonly Coming[], way: "back" | "here"): Promise<boolean> {
	const { host, workspace } = now();
	let isDone = true;
	await inTurn(
		those.filter(({ from }) => from !== undefined),
		async ({ session, from }) => {
			const [a, b] = way === "back" ? [workspace, sure(from)] : [sure(from), workspace];
			await host
				.root((ctx) => moveTo(session, a, b, ctx), BACKGROUND_CONTEXT)
				.catch(() => {
					isDone = false;
				});
		},
	);
	return isDone;
}

/** Brings one; why it couldn't be, and then it is where it was. */
async function bringOne(scene: Scene, one: Coming, as: As): Promise<string | undefined> {
	const { host, grid, workspace } = scene.now();
	let hasMoved = false;
	const onMoved = () => {
		hasMoved = true;
	};
	try {
		await host.root((ctx) => bring({ ...one, grid, workspace }, as, ctx, onMoved), BACKGROUND_CONTEXT);
		return undefined;
	} catch (error) {
		const isBack = !hasMoved || (await moveEach(scene, [one], "back"));
		return `${worded(problemOf(error))}${isBack ? "" : ". It was moved, though, and stays there"}`;
	}
}

export const putSessionsOf =
	(scene: Scene, { showThese }: View, { step }: Steps, { asksOff, removing }: LeavingSteps): Acts["putSessions"] =>
	async (coming, { sector, at, role }) => {
		const spots = spotsFor(coming.length, scene.now().data, sector, at);
		const came: Coming[] = [];
		const left: { readonly name: string; readonly why: string }[] = [];
		const ids = () => came.map(({ session }) => session);
		let taken: ReturnType<typeof removing> | undefined;
		/** One after the other: that one is refused keeps none of the others. */
		const bringAll = async (): Promise<boolean> => {
			const as = { operator: false, sector, ...(role && { role: role.name, brief: role.brief }) };
			await inTurn(
				coming.map((one, n) => ({ one, spot: spots[n] })),
				async ({ one, spot }) => {
					const why = await bringOne(scene, one, { ...as, name: one.name, ...spot });
					if (why === undefined) {
						came.push(one);
					} else {
						left.push({ name: one.name, why });
					}
				},
			);
			return came.length > 0;
		};
		const undo = async (): Promise<boolean | string> => {
			taken = removing(ids(), false);
			const isOff = await taken.takeOff();
			return isOff && !(await moveEach(scene, came, "back"))
				? "not all of them moved back to where they were"
				: isOff;
		};
		const redo = async (): Promise<boolean | string> => {
			await moveEach(scene, came, "here");
			return sure(taken).putBack();
		};
		const asksUndo = (): Question | undefined => {
			const question = asksOff(ids(), false, "Redo");
			return question?.kind === "remove" && came.some(({ from }) => from !== undefined)
				? { ...question, goesBack: true }
				: question;
		};
		const done = await step(
			{
				label: `Put ${counted(coming.length, "session")} on`,
				on: ids,
				undo,
				redo,
				asks: { undo: asksUndo, redo: async () => taken?.asksBack?.() },
			},
			() =>
				`${counted(came.length, "session")} on the grid${left.length === 0 ? "" : `, but ${refusedWords(left)}`}`,
			bringAll,
		);
		if (done) {
			showThese(sector, ids());
		}
		return done ? undefined : refusedWords(left);
	};

/**
 * Where `count` cards go side by side, in as many rows as columns: at `at`, or where there is room for all of them, nearest
 * to that.
 */
function spotsFor(count: number, board: Data, sector: string, at: Point | undefined): readonly Point[] {
	const columns = Math.ceil(Math.sqrt(count));
	const rows = Math.ceil(count / columns);
	const [w, h] = [CARD.w + APART, CARD.h + APART];
	const all = { w: columns * w - APART, h: rows * h - APART };
	const from =
		at !== undefined && isRoomFor(board, sector, { ...at, ...all })
			? at
			: freeSpot(board, sector, all, at && { ...at, w: 0, h: 0 });
	return Array.from({ length: count }, (_, n) => ({
		x: from.x + (n % columns) * w,
		y: from.y + Math.floor(n / columns) * h,
	}));
}
/** Room between two of them. */
const APART = 80;
