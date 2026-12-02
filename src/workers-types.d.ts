/**
 * Minimal ambient types for the Cloudflare Workers runtime pieces this repo
 * uses (Durable Objects, hibernation WebSocket handlers, cron triggers).
 * Declared locally so the repo stays zero-dependency; swap for
 * @cloudflare/workers-types if the surface ever grows.
 */
declare interface DurableObjectStorage {
	get<T>(key: string): Promise<T | undefined>;
	put(key: string, value: unknown): Promise<void>;
	deleteAll(): Promise<void>;
}

declare interface DurableObjectState {
	storage: DurableObjectStorage;
	acceptWebSocket(ws: WebSocket): void;
	getWebSockets(): WebSocket[];
	setAlarm(time: number | Date): Promise<void>;
	getAlarm(): Promise<number | null>;
}

declare interface DurableObjectId {
	toString(): string;
}

declare interface DurableObjectStub {
	fetch(url: string | Request): Promise<Response>;
}

declare interface DurableObjectNamespace {
	idFromName(name: string): DurableObjectId;
	get(id: DurableObjectId): DurableObjectStub;
}

declare interface ScheduledController {
	readonly cron: string;
	readonly scheduledTime: number;
}

declare interface ExecutionContext {
	waitUntil(promise: Promise<unknown>): void;
	passThroughOnException(): void;
}

