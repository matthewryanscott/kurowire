// Where the caret is in a field one writes in, to put it back there, or into the field that takes its place: one that gets the
// focus has it at its start.

export interface Caret {
	readonly field: Element;
	readonly putBack: () => void;
}

/** Where the caret is in `field`, or the selection, to put it back there; `undefined`: not in it, or none to write in. */
export function caretOf(field: Element): Caret | undefined {
	// The grid holds every card's field: a selection in one of those is no caret of its own.
	if (!(field instanceof HTMLElement && field.isContentEditable)) {
		return undefined;
	}
	const found = selectionAt(field);
	if (found === undefined || !found.ends.every(({ node }) => field.contains(node))) {
		return undefined;
	}
	const { selection, ends } = found;
	const holds = ({ node, at }: End) =>
		field.contains(node) && at <= (node instanceof CharacterData ? node.length : node.childNodes.length);
	return {
		field,
		putBack: () => {
			const [from, to] = ends;
			if (holds(from) && holds(to)) {
				selection.setBaseAndExtent(from.node, from.at, to.node, to.at);
			}
		},
	};
}

/** One end of a selection: in which node, and how far in it. */
interface End {
	readonly node: Node;
	readonly at: number;
}
type Tree = (Document | ShadowRoot) & { readonly getSelection?: () => Selection | null };

/** What is selected in the tree `field` is in. Chromium asks that tree, the others the document, WebKit naming the tree. */
function selectionAt(
	field: Element,
): { readonly selection: Selection; readonly ends: readonly [End, End] } | undefined {
	const tree = field.getRootNode() as Tree;
	const asksTree = "getSelection" in tree;
	const selection = asksTree ? (tree.getSelection?.() ?? null) : document.getSelection();
	if (selection === null) {
		return undefined;
	}
	const range =
		!asksTree && tree instanceof ShadowRoot ? selection.getComposedRanges?.({ shadowRoots: [tree] })[0] : undefined;
	const [from, start, to, end] =
		range === undefined
			? [selection.anchorNode, selection.anchorOffset, selection.focusNode, selection.focusOffset]
			: [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
	return from === null || to === null
		? undefined
		: {
				selection,
				ends: [
					{ node: from, at: start },
					{ node: to, at: end },
				],
			};
}

/** The way from `root` down to `node`, by the place each has among its neighbours. */
const wayTo = (root: Node, node: Node): readonly number[] =>
	node === root || node.parentNode === null
		? []
		: [...wayTo(root, node.parentNode), [...node.parentNode.childNodes].indexOf(node as ChildNode)];
const FIELD = "[data-composer-field] [contenteditable]";

/** Puts the caret of the message field in `from`, if it is in there, at the same place in the one in `to`: both hold the same. */
export function carryCaret(from: HTMLElement | null, to: HTMLElement | null): void {
	const old = from?.querySelector(FIELD);
	const field = to?.querySelector<HTMLElement>(FIELD);
	if (!(old && field && old.contains(document.activeElement))) {
		return;
	}
	const ends = selectionAt(old)?.ends.map(({ node, at }) => ({ way: wayTo(old, node), at }));
	field.focus({ preventScroll: true });
	const selection = document.getSelection();
	const [start, end] = (ends ?? []).map(({ way, at }) => {
		const node = way.reduce<Node | undefined>((within, index) => within?.childNodes[index], field);
		return node === undefined ? undefined : { node, at };
	});
	if (start !== undefined && end !== undefined) {
		selection?.setBaseAndExtent(start.node, start.at, end.node, end.at);
	}
}
