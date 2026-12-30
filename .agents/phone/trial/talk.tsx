// A conversation as Pi draws it, from Elanor's own parts: what was said, what was done in a line, an answer as text.

import { Message, Prose } from "@earendil-works/elanor-react";
import { memo, type ReactNode } from "react";
import styles from "./phone.module.css";
import { ChevronRightIcon } from "./pi.ts";
import type { Row } from "./world.ts";

const PIECE = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/u;
/** A line's words: bold, slanted, code. */
const words = (text: string): ReactNode =>
	text.split(PIECE).map((piece, at) => {
		const key = `${at}`;
		if (piece.startsWith("**")) {
			return <strong key={key}>{piece.slice(2, -2)}</strong>;
		}
		if (piece.startsWith("`")) {
			return (
				<code className={styles.code} key={key}>
					{piece.slice(1, -1)}
				</code>
			);
		}
		return piece.startsWith("*") ? <em key={key}>{piece.slice(1, -1)}</em> : piece;
	});

const TASK = /^- \[(?<done>[ x])\] (?<text>.*)$/u;
const BULLET = /^- (?<text>.*)$/u;
const NUMBER = /^\d+\. (?<text>.*)$/u;
const HEADING = /^(?<level>#{1,3}) (?<text>.*)$/u;

/** A small Markdown: enough for what stands in the trial and what one writes in it. `onTick`: a box is pressed, by its line. */
export const Words = memo(function WordsView({
	text,
	onTick,
}: {
	readonly text: string;
	readonly onTick?: (line: number) => void;
}) {
	const lines = text.split("\n");
	const blocks: ReactNode[] = [];
	for (let at = 0; at < lines.length; ) {
		const line = lines[at] ?? "";
		const key = `${at}`;
		if (line.startsWith("```")) {
			const end = lines.findIndex((each, n) => n > at && each.startsWith("```"));
			const last = end === -1 ? lines.length : end;
			blocks.push(
				<pre className={styles.pre} key={key}>
					<code>{lines.slice(at + 1, last).join("\n")}</code>
				</pre>,
			);
			at = last + 1;
			continue;
		}
		const heading = HEADING.exec(line)?.groups;
		if (heading) {
			const Tag = `h${heading.level?.length ?? 1}` as "h1";
			blocks.push(<Tag key={key}>{words(heading.text ?? "")}</Tag>);
			at += 1;
			continue;
		}
		const lists = [
			[TASK, "ul"],
			[BULLET, "ul"],
			[NUMBER, "ol"],
		] as const;
		const kind = lists.find(([of]) => of.test(line));
		if (kind) {
			const [of, Tag] = kind;
			const from = at;
			while (at < lines.length && of.test(lines[at] ?? "")) {
				at += 1;
			}
			blocks.push(
				<Tag className={of === TASK ? styles.ticks : undefined} key={key}>
					{lines.slice(from, at).map((each, n) => {
						const { done, text: said = "" } = of.exec(each)?.groups ?? {};
						const place = from + n;
						return (
							<li key={place}>
								{done === undefined ? (
									words(said)
								) : (
									<label className={styles.tick}>
										<input
											checked={done === "x"}
											onChange={() => onTick?.(place)}
											readOnly={onTick === undefined}
											type="checkbox"
										/>
										<span>{words(said)}</span>
									</label>
								)}
							</li>
						);
					})}
				</Tag>,
			);
			continue;
		}
		if (line.startsWith("> ")) {
			blocks.push(<blockquote key={key}>{words(line.slice(2))}</blockquote>);
			at += 1;
			continue;
		}
		if (line.trim() !== "") {
			blocks.push(<p key={key}>{words(line)}</p>);
		}
		at += 1;
	}
	return <Prose className={styles.prose}>{blocks}</Prose>;
});

/** One of what was said or done. */
export const Said = memo(function SaidView({
	row,
	onSteps,
}: {
	readonly row: Row;
	readonly onSteps?: (() => void) | undefined;
}) {
	const { by, text, from, at } = row;
	if (by === "steps") {
		return (
			<button className={styles.did} onClick={onSteps} tabIndex={onSteps === undefined ? -1 : 0} type="button">
				<span>{text}</span>
				<ChevronRightIcon />
			</button>
		);
	}
	if (by === "agent") {
		return (
			<article className={styles.answer}>
				<Words text={text} />
			</article>
		);
	}
	return (
		<Message.Root align={by === "you" ? "end" : "start"} {...(at === undefined ? {} : { time: at })}>
			<Message.Bubble>
				{by === "task" ? <Message.Sender color={from === "Mira" ? 5 : 1}>{from}</Message.Sender> : null}
				<Message.Text className={styles.said}>{text}</Message.Text>
				{at === undefined ? null : (
					<Message.Info>
						<Message.Time />
					</Message.Info>
				)}
			</Message.Bubble>
		</Message.Root>
	);
});
