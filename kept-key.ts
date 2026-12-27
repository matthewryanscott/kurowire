// The names under which this browser keeps what it remembers of Kurowire. Apart from `kept.ts`, which needs a browser.

const NAME = "pasevin.kurowire.";

/** The key `what` is kept under. */
export const keyOf = (what: string): string => NAME + what;
