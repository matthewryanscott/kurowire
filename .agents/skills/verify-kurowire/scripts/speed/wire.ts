// What goes over the wire between a grid's page and its Pi: how much, how often, and which objects of Pi's the page holds.
import type { Watching } from "./page.ts";

/** Chord's messages as they are written: what each is stands in its first byte, then the id of what it is about. */
const KINDS = 32;
const HOLD = 1;
const RELEASE = 2;
/** What an object is as it is held first, and what became of it: how many objects it is about, then the first one's id. */
const TELLS: ReadonlySet<number> = new Set([5, 6]);
/** Set in the first byte where another number comes before all that. */
const ORIGIN = 128;

function varint(bytes: Uint8Array, at: number): readonly [value: number, next: number] {
	let [value, scale, next] = [0, 1, at];
	for (; next < bytes.length; next++) {
		const byte = bytes[next] ?? 0;
		value += (byte % 128) * scale;
		scale *= 128;
		if (byte < 128) {
			return [value, next + 1];
		}
	}
	return [value, next];
}

/** What went over it in some time. */
export interface Went {
	readonly ms: number;
	/** Messages to the page and from it, and their bytes before anything packs them. */
	readonly to: number;
	readonly toBytes: number;
	readonly from: number;
	readonly fromBytes: number;
	/** What came to the page by the object it is of, in bytes, the most first. */
	readonly of: Readonly<Record<string, number>>;
}

/** Follows the page's connections from when it is made. */
export class Wire {
	#to = 0;
	#toBytes = 0;
	#from = 0;
	#fromBytes = 0;
	#began = performance.now();
	#of = new Map<string, number>();
	/** What the page holds now, by the id it gave it: which of Pi's or Kurowire's objects. */
	readonly #held = new Map<string, string>();

	static async on({ cdp }: Watching): Promise<Wire> {
		const wire = new Wire();
		await cdp.send("Network.enable", { maxTotalBufferSize: 0, maxResourceBufferSize: 0 });
		cdp.on("Network.webSocketFrameReceived", ({ requestId, response }) => {
			wire.#to += 1;
			wire.#toBytes += sizeOf(response);
			wire.#told(requestId, response);
		});
		cdp.on("Network.webSocketFrameSent", ({ requestId, response }) => {
			wire.#from += 1;
			wire.#fromBytes += sizeOf(response);
			wire.#read(requestId, response);
		});
		return wire;
	}

	/** Notes whose bytes these are: where it is about several objects, the first one's. */
	#told(link: string, frame: Frame): void {
		const [first = 0, ...rest] = frame.opcode === BINARY ? Buffer.from(frame.payloadData, "base64") : [];
		if (!TELLS.has(first % KINDS)) {
			return;
		}
		const bytes = Uint8Array.from(rest);
		const [, start] = first >= ORIGIN ? varint(bytes, 0) : [0, 0];
		const [, afterMany] = varint(bytes, start);
		const [id] = varint(bytes, afterMany);
		const name = this.#held.get(`${link} ${id}`) ?? "?";
		this.#of.set(name, (this.#of.get(name) ?? 0) + sizeOf(frame));
	}

	#read(link: string, { payloadData, opcode }: Frame): void {
		if (opcode !== BINARY) {
			return;
		}
		const bytes = Buffer.from(payloadData, "base64");
		const kind = (bytes[0] ?? 0) % KINDS;
		const [id, afterId] = varint(bytes, 1);
		if (kind === RELEASE) {
			this.#held.delete(`${link} ${id}`);
		} else if (kind === HOLD) {
			const [length, from] = varint(bytes, afterId);
			this.#held.set(`${link} ${id}`, bytes.toString("utf8", from, from + length));
		}
	}

	/** Begins to count anew. */
	begin(): void {
		[this.#to, this.#toBytes, this.#from, this.#fromBytes] = [0, 0, 0, 0];
		this.#of = new Map();
		this.#began = performance.now();
	}
	went(): Went {
		return {
			ms: performance.now() - this.#began,
			to: this.#to,
			toBytes: this.#toBytes,
			from: this.#from,
			fromBytes: this.#fromBytes,
			of: Object.fromEntries([...this.#of].toSorted(([, a], [, b]) => b - a)),
		};
	}
	/** How many objects of each kind the page holds now. */
	held(): Readonly<Record<string, number>> {
		const all = new Map<string, number>();
		for (const name of this.#held.values()) {
			all.set(name, (all.get(name) ?? 0) + 1);
		}
		return Object.fromEntries([...all].toSorted(([, a], [, b]) => b - a));
	}
}

const BINARY = 2;
interface Frame {
	readonly payloadData: string;
	readonly opcode: number;
}
const sizeOf = ({ payloadData, opcode }: Frame): number =>
	opcode === BINARY ? Math.floor((payloadData.length * 3) / 4) : Buffer.byteLength(payloadData);
