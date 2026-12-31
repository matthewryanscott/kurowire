// A word put together from several keys, as Japanese and Chinese are: the Enter that takes it, the Escape that drops it and the
// arrows that choose among what is offered are the word's, not the field's.

import type { KeyboardEvent } from "react";

/** Such a key's number. Safari can be through with the word before it tells of the key, which has it all the same. */
const OF_A_WORD = 229;

/** Whether a key belongs to a word that is being put together. */
export const isOfWord = ({ nativeEvent }: KeyboardEvent): boolean =>
	nativeEvent.isComposing || nativeEvent.keyCode === OF_A_WORD;
