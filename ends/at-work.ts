// Tells what an agent at work says and does, from its own process: from afar what it is at, from near its last rows as well.
// So a page needs none of its conversation, nor every word of it as it is written. It is worked out only while a page looks,
// and told once a second at most.

import { conversationId } from "@earendil-works/pi-roam/v1/harness";
import type { LiveState } from "@earendil-works/pi-roam/v1/web";
import { admitBySessionAccess, type ConversationView } from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Glimpse, glimpseOf } from "../glimpses.ts";
import type { PluginHost } from "../root.ts";
import { SECOND } from "../time.ts";
import { AtWork } from "./contract.ts";
import { soFarOf } from "./shape.ts";

type Observer = Parameters<OpenHarness["durable"]["observeConversation"]>[1];
type Call = Parameters<Observer["advance"]>;

const told = ({ using, ...glimpse }: Glimpse) => ({ ...glimpse, using: [...using] });

const isOver = (view: ConversationView): boolean => (view.docs["pi.live"] as LiveState | undefined)?.run === undefined;

/** Hands on to `to` what it is told, once a second at most: the newest then. The end of a run it hands on at once. */
class Calm implements Observer {
	readonly #to: Observer;
	/** What wasn't handed on yet. */
	#last: Call | undefined;
	#saidAt = Number.NEGATIVE_INFINITY;
	#timer: ReturnType<typeof setTimeout> | undefined;

	constructor(to: Observer) {
		this.#to = to;
	}

	advance(...[call, context]: Call): void {
		this.#last = [call, context];
		const wait = this.#saidAt + SECOND - performance.now();
		if (call.kind === "failed" || isOver(call.value) || wait <= 0) {
			this.#say();
		} else {
			this.#timer ??= setTimeout(() => this.#say(), wait);
		}
	}
	end(...how: Parameters<Observer["end"]>): void {
		this.#say();
		this.#to.end(...how);
	}
	stop(): void {
		clearTimeout(this.#timer);
		this.#timer = undefined;
		this.#last = undefined;
	}
	#say(): void {
		const last = this.#last;
		this.stop();
		if (last === undefined) {
			return;
		}
		this.#saidAt = performance.now();
		const [call, context] = last;
		// What came in between was left out, so it is told whole; what goes to the page of it is what changed.
		this.#to.advance(call.kind === "failed" ? call : { ...call, ops: [["r", call.value as never]] }, context);
	}
}

export function serveAtWork(host: PluginHost): void {
	host.serve(
		AtWork,
		({ conversation }, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			self.retryOn(harness);
			const view = self.follow(harness, async (open: OpenHarness, observer, ctx) => {
				const id = conversationId(conversation);
				if ((await open.durable.conversation(id, ctx)) === undefined) {
					return { value: null, detach: () => undefined };
				}
				const calm = new Calm(observer);
				const { value, detach } = await open.durable.observeConversation(id, calm, ctx);
				return {
					value,
					detach: () => {
						detach();
						calm.stop();
					},
				};
			});
			return {
				glimpse: () => self.derive([view], ([now]) => (now === null ? null : told(glimpseOf(now)))),
				soFar: () => self.derive([view], ([now]) => (now === null ? null : soFarOf(now))),
			};
		},
		{ admit: admitBySessionAccess(AtWork) },
	);
}
