/**
 * GatewayPresence — a Durable Object that holds one outbound Discord gateway
 * WebSocket with intents 0. Its only job: keep .curtBot showing Online in
 * the member list. Intents 0 means zero events — no messages, no presence
 * reads — just the connection, the handshake, and heartbeats.
 *
 * WebSocket Hibernation: ctx.acceptWebSocket() parks the socket with the
 * Cloudflare edge and evicts the object between events; DO alarms wake it
 * for heartbeats. A cron trigger (every 5 min) pings /ensure as a
 * self-healing backstop. Nothing here needs a process or a keep-alive server.
 *
 * Token: DISCORD_TOKEN — a real Worker secret (wrangler secret put), the
 * only secret this Worker reads. If it is unset, the DO simply never
 * connects; commands keep working without it.
 */
import type { Env } from './interactions';

const GATEWAY_BOT_URL = 'https://discord.com/api/v10/gateway/bot';
const MIN_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 600_000;
const FATAL_CLOSE_CODES = new Set([4004, 4010, 4012, 4013, 4014]);
const FATAL_COOLDOWN_MS = 900_000; // bad token etc. — retry slowly via the cron backstop
const DEFAULT_HEARTBEAT_MS = 41_250;

interface GatewaySession {
	heartbeatIntervalMs: number | null;
	lastSeq: number | null;
	awaitingAck: boolean;
	reconnectBackoffMs: number;
	lastFatalAt: number | null;
}

export function classifyClose(code: number): 'fatal' | 'retry' {
	return FATAL_CLOSE_CODES.has(code) ? 'fatal' : 'retry';
}

export function nextBackoff(prev: number): number {
	return Math.min(prev * 2, MAX_BACKOFF_MS);
}

export function heartbeatPayload(lastSeq: number | null): string {
	return JSON.stringify({ op: 1, d: lastSeq });
}

function jitter(intervalMs: number): number {
	return Math.floor(Math.random() * intervalMs);
}

function freshSession(): GatewaySession {
	return {
		heartbeatIntervalMs: null,
		lastSeq: null,
		awaitingAck: false,
		reconnectBackoffMs: MIN_BACKOFF_MS,
		lastFatalAt: null,
	};
}

export class GatewayPresence {
	constructor(private ctx: DurableObjectState, private env: Env) {}

	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname !== '/ensure') return new Response('Not found', { status: 404 });
		await this.ensure();
		const session = await this.getSession();
		return Response.json({ sockets: this.ctx.getWebSockets().length, session });
	}

	/** Cron backstop: connect if there is no live socket and no recent fatal. */
	async ensure(): Promise<void> {
		const session = await this.getSession();
		// A persisted awaitingAck means the last heartbeat never got its ACK:
		// the socket is dead even if it still counts in getWebSockets() (silent
		// death delivers no close event). Force-close and reconnect.
		if (session.awaitingAck) {
			for (const ws of this.ctx.getWebSockets()) {
				try { ws.close(4000, 'stale: unacked heartbeat'); } catch { /* already closed */ }
			}
		}
		if (this.ctx.getWebSockets().length > 0) return;
		if (session.lastFatalAt !== null && Date.now() - session.lastFatalAt < FATAL_COOLDOWN_MS) {
			return;
		}
		await this.connect();
	}

	private async connect(): Promise<void> {
		const token = this.env.DISCORD_TOKEN;
		if (!token) return;
		let url: string;
		try {
			const res = await fetch(GATEWAY_BOT_URL, { headers: { Authorization: 'Bot ' + token } });
			if (!res.ok) {
				const session = await this.getSession();
				session.lastFatalAt = Date.now();
				await this.ctx.storage.put('session', session);
				return;
			}
			const gw = (await res.json()) as { url?: string };
			if (!gw.url) return;
			url = gw.url;
		} catch {
			await this.scheduleReconnect(await this.getSession());
			return;
		}
		await this.ctx.storage.put('session', freshSession());
		const ws = new WebSocket(url + (url.includes('?') ? '&' : '?') + 'v=10&encoding=json');
		this.ctx.acceptWebSocket(ws);
		// Safety: if HELLO never arrives, the alarm resets the zombie socket.
		await this.ctx.setAlarm(Date.now() + 30_000);
	}

	private async getSession(): Promise<GatewaySession> {
		return (await this.ctx.storage.get<GatewaySession>('session')) ?? freshSession();
	}

	private async scheduleReconnect(session: GatewaySession): Promise<void> {
		const delay = session.reconnectBackoffMs;
		session.reconnectBackoffMs = nextBackoff(delay);
		await this.ctx.storage.put('session', session);
		await this.ctx.setAlarm(Date.now() + delay);
	}

	private async sendHeartbeat(ws: WebSocket, session: GatewaySession): Promise<void> {
		ws.send(heartbeatPayload(session.lastSeq));
		session.awaitingAck = true;
		await this.ctx.storage.put('session', session);
		await this.ctx.setAlarm(Date.now() + (session.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_MS));
	}

	async alarm(): Promise<void> {
		const session = await this.getSession();
		const sockets = this.ctx.getWebSockets();
		const ws = sockets[0];
		if (!ws) {
			await this.ensure();
			return;
		}
		if (session.heartbeatIntervalMs === null) {
			// HELLO never arrived — zombie socket; close triggers the reconnect path.
			try { ws.close(4000, 'no hello'); } catch { /* already closed */ }
			return;
		}
		if (session.awaitingAck) {
			// Missed heartbeat ACK — the gateway spec says reconnect.
			try { ws.close(4000, 'missed ack'); } catch { /* already closed */ }
			return;
		}
		try {
			await this.sendHeartbeat(ws, session);
		} catch {
			// Socket died without a close event — close it so the reconnect
			// path (webSocketClose / cron ensure) takes over.
			try { ws.close(4000, 'send failed'); } catch { /* already closed */ }
		}
	}

	async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
		if (typeof message !== 'string') return;
		let payload: { op?: number; s?: number | null; d?: Record<string, unknown> };
		try {
			payload = JSON.parse(message) as typeof payload;
		} catch {
			return;
		}
		const session = await this.getSession();
		if (typeof payload.s === 'number') session.lastSeq = payload.s;
		const op = payload.op;
		if (op === 10) {
			const hello = payload.d as { heartbeat_interval?: number } | undefined;
			session.heartbeatIntervalMs = hello?.heartbeat_interval ?? DEFAULT_HEARTBEAT_MS;
			session.awaitingAck = false;
			session.reconnectBackoffMs = MIN_BACKOFF_MS;
			session.lastFatalAt = null;
			await this.ctx.storage.put('session', session);
			if (this.env.DISCORD_TOKEN) {
				ws.send(JSON.stringify({
					op: 2,
					d: {
						token: this.env.DISCORD_TOKEN,
						intents: 0,
						properties: { os: 'linux', browser: 'curtbot', device: 'curtbot' },
					},
				}));
			}
			await this.ctx.setAlarm(Date.now() + jitter(session.heartbeatIntervalMs));
		} else if (op === 11) {
			session.awaitingAck = false;
			await this.ctx.storage.put('session', session);
		} else if (op === 1) {
			await this.sendHeartbeat(ws, session);
		} else if (op === 7 || op === 9) {
			// Server-requested reconnect / invalid session — fresh identify.
			try { ws.close(4000, 'server requested reconnect'); } catch { /* already closed */ }
		} else if (op === 0) {
			// READY and friends — presence is set by the connection itself;
			// persist the sequence number.
			await this.ctx.storage.put('session', session);
		}
	}

	async webSocketClose(ws: WebSocket, code: number, _reason: string, _wasClean: boolean): Promise<void> {
		const session = await this.getSession();
		if (classifyClose(code) === 'fatal') {
			session.lastFatalAt = Date.now();
			await this.ctx.storage.put('session', session);
			return; // the cron backstop retries after the cooldown
		}
		await this.scheduleReconnect(session);
	}

	async webSocketError(_ws: WebSocket, _error: unknown): Promise<void> {
		await this.scheduleReconnect(await this.getSession());
	}
}

